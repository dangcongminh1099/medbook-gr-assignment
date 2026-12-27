# Architecture Blueprint — `002-booking-reservation-expiration`

> **Vai trò:** Software Architect · **Ngày:** 2026-12-26
> **Đầu vào:** [spec.md](../../../specs/002-booking-reservation-expiration/spec.md) · [plan.md](../../../specs/002-booking-reservation-expiration/plan.md) · [research.md](../../../specs/002-booking-reservation-expiration/research.md) · [constitution.md](../../../.specify/memory/constitution.md) (`v1.2.0`)
> **Mục tiêu:** Đóng gói toàn bộ phương án kiến trúc, sơ đồ thành phần & luồng xử lý, đánh giá công nghệ, ma trận trade-off và quản trị rủi ro vào một tài liệu duy nhất trước khi bóc tách `/speckit-tasks`.

---

## 1. Bối cảnh & Ràng buộc kiến trúc (Architectural Drivers)

| Driver | Ràng buộc bắt buộc | Nguồn |
| --- | --- | --- |
| **Bảo toàn hợp đồng cũ** | Giữ nguyên request/response 24 endpoint hiện có & toàn bộ 154 test API + 34 E2E phải xanh | `constitution.md` Nguyên tắc I |
| **Zero New Runtime Deps** | Chỉ dùng `express` (`^4.19.2`) và `pg` (`^8.12.0`); không Redis, không BullMQ, không ORM | `constitution.md` Nguyên tắc II & IV |
| **Phân lớp nghiêm ngặt** | `Route → Service → Repository`; service **không** gọi service khác; ownership check tại service | `constitution.md` Nguyên tắc III |
| **An toàn đồng thời** | Transaction + `FOR UPDATE` + Partial Unique Index làm phòng thủ cuối | `constitution.md` Nguyên tắc V |
| **SLA Hết hạn & Múi giờ** | Hết hạn tức thời về nghiệp vụ (0ms) + tự dọn trong `<= 60s`; lịch khám tính theo `UTC+7` (`> 30p`) | `spec.md` FR-004, FR-007, SC-002 |
| **Ranh giới với `001-waitlist`** | Không chặn `pending offer`; nếu đặt thành công trước thì offer tự `superseded` | `spec.md` FR-014 (`ERR-02`) |

---

## 2. Sơ đồ kiến trúc (Architecture Diagrams)

### 2.1 Sơ đồ Thành phần & Phân lớp (Layered Component Diagram)

```mermaid
flowchart TB
    subgraph Client["Trình duyệt (Vanilla ES Modules)"]
        UI_P["patient.js (Tìm bác sĩ, giữ chỗ)"]
        UI_R["reservation.js (Thẻ giữ chỗ, đếm ngược, bước 2)"]
        UI_S["staff.js (Lịch làm việc, trạng thái Đang giữ)"]
    end

    subgraph API["Express Routes (HTTP & Auth)"]
        R_RSV["reservations.routes.js (5 endpoint mới)"]
        R_APP["appointments.routes.js (Legacy + Hook)"]
        R_DOC["doctors.routes.js (Slots & Doctors)"]
        R_OFF["offers.routes.js (Waitlist Offers)"]
    end

    subgraph SVC["Services (Business Logic & Transactions)"]
        S_RSV["reservationService.js"]
        S_APP["appointmentService.js (Guard reservation)"]
        S_SLT["slotService.js (Transaction + Lock)"]
        S_OFF["offerService.js (Guard reservation)"]
        SWEEP["In-process Sweeper (setInterval 30s)"]
    end

    subgraph REPO["Repositories (Parameterized SQL)"]
        RP_RSV["reservationRepository.js"]
        RP_SLT["slotRepository.js"]
        RP_DOC["doctorRepository.js"]
        RP_APP["appointmentRepository.js"]
    end

    subgraph DB["PostgreSQL 16"]
        T_SLT[("slots (available | booked)")]
        T_RSV[("reservations + 2 Partial Unique Indexes")]
        T_APP[("appointments")]
        T_OFF[("appointment_offers")]
    end

    UI_P --> R_RSV
    UI_R --> R_RSV
    UI_S --> R_RSV
    UI_S --> R_DOC

    R_RSV --> S_RSV
    R_APP --> S_APP
    R_DOC --> S_SLT
    R_DOC --> RP_DOC
    R_OFF --> S_OFF

    SWEEP --> S_RSV

    S_RSV --> RP_RSV
    S_RSV --> RP_SLT
    S_RSV --> RP_APP
    S_APP --> RP_RSV
    S_APP --> RP_SLT
    S_APP --> RP_APP
    S_SLT --> RP_SLT
    S_SLT --> RP_RSV
    S_SLT --> RP_APP
    S_OFF --> RP_RSV
    S_OFF --> RP_SLT

    RP_RSV --> T_RSV
    RP_SLT --> T_SLT
    RP_DOC --> T_SLT
    RP_APP --> T_APP
```

### 2.2 Sơ đồ Tuần tự: Giữ chỗ, Xác nhận, Tranh chấp & Hết hạn

```mermaid
sequenceDiagram
    autonumber
    actor P1 as Bệnh nhân A
    actor P2 as Bệnh nhân B
    participant API as Express + reservationService
    participant DB as PostgreSQL (slots + reservations)
    participant SW as Sweeper (setInterval 30s)

    P1->>API: POST /api/reservations {slotId}
    API->>DB: BEGIN + SELECT slots FOR UPDATE
    API->>DB: Lazy-expire reservations quá hạn của slot/patient
    API->>DB: INSERT reservations (active, expires_at = LEAST(now+5m, start-30m))
    DB-->>API: OK (hoặc 23505 nếu đụng unique index)
    API-->>P1: 201 Created {id, expiresAt, secondsLeft}

    par Tranh chấp đồng thời
        P2->>API: POST /api/reservations {slotId}
        API->>DB: SELECT slots FOR UPDATE + Check active reservation
        API-->>P2: 409 "Khung giờ đang được người khác giữ..."
    and Xác nhận đặt lịch (trước hạn)
        P1->>API: POST /api/reservations/:id/confirm {type}
        API->>DB: BEGIN + Lock slots -> reservations -> Check expires_at > now()
        API->>DB: INSERT appointments + UPDATE slots='booked' + UPDATE reservations='converted'
        API-->>P1: 201 Created {appointment}
    end

    Note over SW,DB: Nếu P1 không xác nhận trước expires_at
    SW->>DB: UPDATE reservations SET status='expired' WHERE status='active' AND expires_at <= now()
```

### 2.3 Thứ tự khóa dòng (Deadlock-Free Lock Hierarchy)

```mermaid
flowchart LR
    L1["1. slots (FOR UPDATE)"] --> L2["2. reservations (FOR UPDATE)"]
    L2 --> L3["3. appointments (FOR UPDATE / INSERT)"]
```
*Mọi luồng mới (`reservationService`, `slotService.updateSlot`, `appointmentService.bookAppointment`, `offerService.acceptOffer`) tuân thủ cùng chiều `slots → reservations → appointments` để triệt tiêu deadlock.*

---

## 3. Đánh giá công nghệ (Technology Evaluation)

| Thành phần | Công nghệ chọn | Đánh giá phù hợp với dự án |
| --- | --- | --- |
| **Runtime & Web** | Node.js 20 + Express 4 (`express.json()`, static `public/`) | Nhẹ, giữ nguyên cấu trúc CommonJS, không bước build, chạy 1 lệnh Docker |
| **Database & Concurrency** | PostgreSQL 16 + `pg` SQL thuần (`FOR UPDATE` + Partial Unique Index) | Mạnh ở mức ACID & ràng buộc duy nhất theo điều kiện (`WHERE status = 'active'`), thay thế hoàn toàn nhu cầu lock phân tán ngoài (Redis) ở quy mô phòng khám |
| **Background Sweeper** | Node built-in `setInterval` (`30000` ms) + Conditional `UPDATE` | Đủ đáp ứng SLA `<= 60s` (`SC-002`), tận dụng mẫu có sẵn từ `server.js:59`, không thêm dependency |
| **Timezone Handling** | PostgreSQL `AT TIME ZONE` (`APP_TIMEZONE = Asia/Ho_Chi_Minh`) + `timestamptz` | Giải quyết dứt điểm độ lệch 7 tiếng (`HT-GAP-23`) ngay tại tầng truy vấn mà không cần thư viện `moment`/`luxon` |
| **Frontend UI** | Vanilla HTML + CSS + ES Modules (`setInterval` đếm ngược + polling nhẹ) | Nhất quán với `waitlist.js`, chống XSS qua `escapeHtml`, không thêm framework |

---

## 4. Tổng hợp Phương án & Ma trận Trade-off

| Trục thiết kế | Phương án được chọn (Tối ưu) | Phương án bị loại | Lý do & Trade-off chấp nhận |
| --- | --- | --- | --- |
| **1. Data Model** | Bảng `reservations` riêng + 2 partial unique index; giữ `slots.status` (`available`/`booked`) | (B) Thêm `'reserved'` vào `slots.status`<br>(C) Gộp vào `appointment_offers` | **Được:** Không sửa constraint bảng `slots`, không bao giờ stale `'reserved'` khi hết hạn trước lúc sweeper chạy.<br>**Đổi:** Query đọc slot trống thêm `NOT EXISTS (...)` nhẹ. |
| **2. Cơ chế hết hạn** | **Hybrid:** Lazy Check (`expires_at > now()`) + Sweeper `setInterval` (`30s`) | (A) Chỉ Lazy Check<br>(C) `pg_cron` / Redis TTL | **Được:** Hết hạn tức thời 0ms ở API + tự dọn trong `<= 30s` không cần user + 0 dependency mới.<br>**Đổi:** Tốn 1 query `UPDATE` nhẹ mỗi 30 giây. |
| **3. Hợp đồng `POST /api/appointments`** | Giữ nguyên 1 bước cho test cũ + thêm guard chặn `reservation` hiệu lực; UI dùng `/api/reservations*` | Sửa `POST /api/appointments` bắt buộc `reservationId` | **Được:** Bảo toàn 100% Nguyên tắc I và toàn bộ 154 API + 34 E2E test hiện có.<br>**Đổi:** Tồn tại song song 2 đường tạo lịch ở API (nhưng giao diện chỉ dùng luồng 2 bước). |
| **4. Tương tác `pending offer`** | Không chặn `pending offer` ở giữ chỗ lẫn đặt cũ; đặt thành công trước thì offer thành `superseded` | Khóa slot khi có `pending offer` | **Được:** Khớp quyết định nghiệp vụ `ERR-02`, không làm phức tạp `offerService` đang chạy ổn định.<br>**Đổi:** Người trong danh sách chờ có thể mất slot nếu người ngoài giữ và xác nhận nhanh hơn. |

---

## 5. Quản trị Rủi ro (Risk Register & Mitigation)

| ID | Rủi ro | Mức | Biện pháp giảm thiểu trong thiết kế |
| --- | --- | :---: | --- |
| **R-01** | **Tranh chấp tại đúng ranh giới `expiresAt`** (Confirm vs. Sweeper / New Hold) | **High** | Khóa `slots` (`FOR UPDATE`) trước; trong `create` luôn lazy-expire bản ghi quá hạn trước khi `insert`; trong `confirm` check `expires_at > now()`; sweeper dùng `WHERE status = 'active' AND expires_at <= now()`. |
| **R-02** | **Khe hở sửa slot không transaction (`HT-GAP-10`)** làm mất nhất quán khi staff chặn/sửa slot đang giữ | **High** | Bọc `slotService.updateSlot` trong transaction + `FOR UPDATE` trên `slots`; từ chối `409` nếu có `reservation` hiệu lực (`FR-012`). |
| **R-03** | **Lệch múi giờ 7 tiếng (`HT-GAP-23`)** khi cắt hạn hoặc chặn slot `<= 30 phút` | **High** | Dùng chuẩn `APP_TIMEZONE` (`Asia/Ho_Chi_Minh`) với `AT TIME ZONE` trong PostgreSQL khi cộng `date + start_time`; viết test riêng cho khung giờ sát ngưỡng 30 phút. |
| **R-04** | **Chạy nhiều replica cùng lúc (`HT-GAP-25`)** khiến nhiều sweeper chạy đè nhau | **Medium** | Sweeper chỉ chạy `UPDATE ... WHERE status = 'active' AND expires_at <= now()` (atomic, không có side-effect gọi Offer Engine theo Clarify 4) ⇒ chạy song song nhiều instance vẫn an toàn tuyệt đối. |
| **R-05** | **Seed ghi đè dữ liệu (`HT-GAP-01/02`)** khi container khởi động lại | **Medium** | `seed()` không chạm bảng `reservations`; `resetData()` chỉ chạy khi test (`--reset`), `cascade` từ `slots`/`patients` tự dọn sạch `reservations`. |
| **R-06** | **Vỡ hợp đồng cũ (`Nguyên tắc I`)** do chặn nhầm endpoint hoặc đổi thông báo lỗi cũ | **Medium** | Chạy đủ `tests/api.test.js`, `tests/regression/`, `tests/waitlist.test.js`, `npm run test:trace` sau mỗi thay đổi; giữ nguyên `POST /api/appointments` khi không có `reservation`. |
| **R-07** | **Lộ thông báo PostgreSQL (`HT-GAP-06`)** khi vi phạm unique index `23505` | **Low** | Bắt mã lỗi `23505` ở tầng service và chuyển thành `httpError(409, ...)` tiếng Việt ngắn gọn. |

---

## 6. Mô hình dữ liệu & Vòng đời (`data-model.md`)

```mermaid
erDiagram
    PATIENTS ||--o{ RESERVATIONS : "sở hữu (tối đa 1 active)"
    SLOTS ||--o{ RESERVATIONS : "được giữ (tối đa 1 active)"
    APPOINTMENTS ||--o| RESERVATIONS : "chuyển đổi từ (appointment_id)"
```

- **Bảng `reservations`:** `id`, `slot_id` (FK → `slots`), `patient_id` (FK → `patients`), `status` (`active` | `converted` | `cancelled` | `expired`), `created_at` (`timestamptz`), `expires_at` (`timestamptz`), `appointment_id` (nullable FK → `appointments`).
- **3 Index bắt buộc:**
  - `one_active_reservation_per_slot` (`UNIQUE` trên `slot_id WHERE status = 'active'`)
  - `one_active_reservation_per_patient` (`UNIQUE` trên `patient_id WHERE status = 'active'`)
  - `idx_reservations_active_expires` (trên `expires_at WHERE status = 'active'`)

```mermaid
stateDiagram-v2
    [*] --> active : POST /api/reservations
    active --> converted : POST /api/reservations/:id/confirm (trước expires_at)
    active --> cancelled : DELETE /api/reservations/:id
    active --> expired : Sweeper / Lazy-expire (quá expires_at)
    converted --> [*]
    cancelled --> [*]
    expired --> [*]
```

---

## 7. Hợp đồng API & Cấu trúc mã nguồn (`contracts/reservations-api.md` & `plan.md`)

### 7.1 Bảng Endpoint mới & Guard trên Endpoint cũ

| Method & Path | Role | Mã phản hồi chính | Ghi chú |
| --- | :---: | --- | --- |
| `POST /api/reservations` | `patient` | `201` (mới) · `200` (idempotent cùng slot) · `409` / `422` / `404` | Cắt hạn theo `APP_TIMEZONE` (`> 30p`) |
| `GET /api/my-reservation` | `patient` | `200` (`Reservation \| null`) | Kèm `secondsLeft` từ server |
| `POST /api/reservations/:id/confirm` | `patient` | `201` (tạo lịch) · `200` (idempotent) · `400` / `403` / `410` | Bắt buộc `type: in_person \| online` |
| `DELETE /api/reservations/:id` | `patient` | `200` · `403` · `409` · `404` | Giải phóng slot tức thời |
| `GET /api/reservations` | `staff` | `200` (lọc `?date=`) | Danh sách đang giữ hiệu lực |
| `POST /api/appointments` *(cũ)* | `patient` | Trả `409` (`"Khung giờ đang được giữ chỗ, vui lòng xác nhận qua giữ chỗ hiện có"`) cho mọi trường hợp có `reservation` hiệu lực (`status = 'active' AND expires_at > now()`, kể cả chủ giữ chỗ) | Giữ nguyên hành vi cũ khi không có `reservation` hiệu lực (kể cả `superseded` với `pending offer`) |
| `PUT /api/slots/:id` *(cũ)* | `staff` | Bọc transaction + `FOR UPDATE`; `409` (`"Khung giờ đang được bệnh nhân giữ chỗ, vui lòng liên hệ bệnh nhân hủy giữ chỗ trước hoặc chờ giữ chỗ hết hạn"`) | Lấp `HT-GAP-10` & đáp ứng `FR-012` |
| `POST /api/offers/:id/accept` & `triggerForSlot` *(cũ)* | `patient` / nội bộ | `acceptOffer` → `superseded` (`409`); `triggerForSlot` → bỏ qua nếu có `reservation` hiệu lực (`expires_at > now()`) | Bảo vệ `FR-002`, tránh gửi offer chết (`REV-01`, `REV-02`) |

### 7.2 Bản đồ thay đổi mã nguồn (`medbook/`)

- **Mới:** `src/routes/reservations.routes.js`, `src/services/reservationService.js`, `src/repositories/reservationRepository.js`, `public/js/views/reservation.js`, `tests/reservation.test.js`.
- **Cập nhật:** `server.js` (gắn route + sweeper), `src/db/migrate.js` (bảng `reservations` + 3 index), `src/repositories/slotRepository.js` & `doctorRepository.js` (trừ slot đang giữ), `src/services/appointmentService.js`, `offerService.js`, `slotService.js`, `public/index.html`, `public/js/main.js`, `patient.js`, `staff.js`.

---

## 8. Cấu hình & Kiểm chứng nhanh (`quickstart.md`)

- **Biến môi trường:** `RESERVATION_TTL_SECONDS` (`300`), `RESERVATION_MIN_LEAD_MINUTES` (`30`), `RESERVATION_SWEEP_INTERVAL_MS` (`30000`), `APP_TIMEZONE` (`Asia/Ho_Chi_Minh`).
- **Cổng kiểm tra sau khi implement:** `npm run lint` → `npm run test:trace` → `npm test` (`api.test.js`, `regression/`, `waitlist.test.js`, `reservation.test.js`) → `npm run test:e2e`.

---

## 9. Kết luận & Trạng thái sẵn sàng

- **Kiến trúc tối ưu:** Bảng `reservations` độc lập + Hybrid Expiration (Lazy Check + `setInterval` 30s) + Bảo toàn `POST /api/appointments` + Lock hierarchy `slots → reservations → appointments` + `APP_TIMEZONE`.
- **Tuân thủ Constitution v1.2.0:** Đạt **8/8 nguyên tắc**, **0 vi phạm**.
- **Bước tiếp theo:** Chạy `/speckit-tasks` để bóc tách danh sách task triển khai theo thứ tự phụ thuộc.

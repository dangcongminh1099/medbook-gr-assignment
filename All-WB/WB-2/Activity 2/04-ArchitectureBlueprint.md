# Architecture Blueprint — Dynamic Appointment Rescheduling & Waiting List Management

> **Dự án:** MedBook  
> **Giai đoạn:** Activity 2 — Bước 4: Component and Responsibility Design  
> **Vai trò thực hiện:** Software Architect  
> **Quyết định kiến trúc nền tảng:** **Phương án B (Modular Service with In-Process Scheduled Background Worker)** đã được Human phê duyệt tại ADR (Bước 3).  
> **Đầu vào:** Task-specific Context, Impact Analysis Matrix (Bước 1), Architecture Decision (Bước 3), Requirement Package (Activity 1).  

---

## 1. Structural View (Góc nhìn Cấu trúc & Phân rã Trách nhiệm)

Phương án B tuân thủ nghiêm ngặt **Kiến trúc phân lớp (Route $\rightarrow$ Service $\rightarrow$ Repository)** và phân tách rõ ràng ranh giới nghiệp vụ giữa Module Lịch hẹn (`Appointment`) và Module Hàng chờ (`Waiting List`).

```
[ HTTP Requests: Web App ]
       │
       ▼
┌────────────────────────────────────────────────────────────────────────┐
│ ROUTES LAYER                                                           │
│  • appointments.routes.js (Reuse/Extend)                               │
│  • waitingList.routes.js (New)                                         │
│  • proposals.routes.js (New)                                           │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│ SERVICES LAYER (Chứa Luật nghiệp vụ & Quản lý Database Transaction)    │
│  • appointmentService.js (Extend luồng cancel)                         │
│  • waitingListService.js (New - Core Matching, Accept/Reject logic)    │
│  • timeoutWorker.js (New - In-Process Scheduled Timer tick 30s)        │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│ REPOSITORIES LAYER (SQL thuần tham số hóa $1, $2 - Không chứa nghiệp vụ)│
│  • appointmentRepository.js (Reuse)                                    │
│  • slotRepository.js (Extend: hỗ trợ 'reserved' & Row-Lock)            │
│  • waitingListRepository.js (New)                                      │
│  • slotOfferRepository.js (New)                                        │
│  • auditLogRepository.js (New)                                         │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│ DATABASE LAYER (PostgreSQL 16)                                         │
│  • slots (Extend: status in ('available', 'reserved', 'booked'))       │
│  • appointments (Reuse: partial unique index)                          │
│  • waiting_list (New)                                                  │
│  • slot_offers (New)                                                   │
│  • waiting_list_audit_logs (New)                                       │
└────────────────────────────────────────────────────────────────────────┘
```

### Bảng phân định thành phần trong Structural View

| Component / File | Phân loại | Trách nhiệm chính (Single Responsibility) | Thành phần liên quan | Requirement / Rule hỗ trợ |
| :--- | :---: | :--- | :--- | :--- |
| **`demoAuth.js` / `requireRole.js`** | **Reuse** | Xác thực demo qua header `x-demo-user-id`, kiểm tra role `patient` / `staff`. | Toàn bộ Routes | BR-12, Constraints |
| **`waitingList.routes.js`** | **New** | Tiếp nhận HTTP request cho hàng chờ (`POST /api/waiting-list`, `GET /my`, `DELETE /:id`, Staff APIs). | `waitingListService` | US-01, US-04, US-05, US-06 |
| **`proposals.routes.js`** | **New** | Tiếp nhận tương tác đề xuất (`GET /my`, `POST /:id/accept`, `POST /:id/reject`). | `waitingListService` | US-02, US-03 |
| **`appointmentService.js`** | **Extend** | Xử lý hủy lịch cũ; sau khi commit hủy lịch $\rightarrow$ gọi hook kích hoạt sang `waitingListService`. | `waitingListService`, `appointmentRepo` | BR-08, US-10 |
| **`waitingListService.js`** | **New** | **Trọng tâm nghiệp vụ:** Đăng ký chờ; Thuật toán matching (High > Med > Normal > FIFO); Khóa tạm slot; Xử lý Accept/Reject; Manual Override. | `waitingListRepo`, `slotOfferRepo`, `slotRepo` | US-01, 02, 03, 06, 07, 10, BR-WL-01..08 |
| **`timeoutWorker.js`** | **New** | Tiến trình chạy ngầm trong Node.js (`setInterval` 30s): Quét các offer quá hạn 15p $\rightarrow$ chuyển `expired` $\rightarrow$ gọi chuyển tiếp người sau. | `slotOfferRepo`, `waitingListService` | US-11, BR-WL-04, BR-WL-05 |
| **`slotRepository.js`** | **Extend** | Bổ sung câu lệnh cập nhật slot sang `reserved` kèm `SELECT ... FOR UPDATE` (chỉ giữ lock trong Transaction vài ms lúc đổi trạng thái, không giữ DB lock trong thời gian dài), giải phóng slot về `available`. | PostgreSQL Pool | Nguyên tắc V, BR-07 |
| **`waitingListRepository.js`** | **New** | SQL thuần tham số hóa cho bảng `waiting_list`: Insert, tìm top 1 ứng viên hợp lệ, cập nhật trạng thái `offered`, `fulfilled`, `inactive`. | PostgreSQL Pool | Nguyên tắc III, IV |
| **`slotOfferRepository.js`** | **New** | SQL thuần thao tác bảng `slot_offers`: Tạo offer, cập nhật status (`accepted`, `rejected`, `expired`), quét offer quá hạn bằng `FOR UPDATE SKIP LOCKED`. | PostgreSQL Pool | Nguyên tắc IV, V |

---

## 2. Interaction View (Góc nhìn Tương tác cho Critical Business Flow)

**Critical Flow được chọn:** *Khi một slot khám trở nên khả dụng $\rightarrow$ Hệ thống tự động chọn bệnh nhân phù hợp $\rightarrow$ Khóa tạm slot và gửi đề xuất 15 phút $\rightarrow$ Xử lý phản hồi (Đồng ý, Từ chối hoặc Timeout).*

```
[Patient A/Staff]   [AppointmentService]   [WaitingListService]   [TimeoutWorker]   [Patient B]       [Database (PostgreSQL)]
       │                      │                      │                    │               │                      │
       ├─ POST /cancel ──────►│                      │                    │               │                      │
       │                      ├─ 1. Cancel Appt & set Slot 'available' ─────────────────────────────────────────►│
       │                      ├─ 2. Trigger matchAvailableSlot(slotId) ──►│               │                      │
       │◄── 200 OK ───────────┤                      │                    │               │                      │
       │                      │                      ├─ 3. Check Cut-off time (>= 30p)    │                      │
       │                      │                      ├─ 4. Query Top Candidate (High > FIFO) ───────────────────►│
       │                      │                      ├─ 5. Begin Transaction: Lock Slot & Offer ───────────────►│
       │                      │                      │     Slot -> 'reserved', Create slot_offer (expires_in 15m)│
       │                      │                      │                    │               │                      │
       │                      │                      │                    │   [Polling/UI]│                      │
       │                      │                      │                    │   GET /proposals/my                  │
       │                      │                      │                    │◄──────────────┤                      │
       │                      │                      │                    │── 200 Offer (countdown 15m) ────────►│
       │                      │                      │                    │               │                      │
       │                      │                      │                    │ [Kịch bản 1: Bấm ĐỒNG Ý trong 15p]   │
       │                      │                      │                    │  POST /proposals/:id/accept          │
       │                      │                      │◄───────────────────────────────────┤                      │
       │                      │                      ├─ 6a. Transaction: Lock Offer & Slot ─────────────────────►│
       │                      │                      │      Slot -> 'booked', Create Appointment, Offer -> 'accepted'
       │                      │                      │── 200 Success ────────────────────►│                      │
       │                      │                      │                    │               │                      │
       │                      │                      │                    │ [Kịch bản 2: QUÁ HẠN 15 PHÚT]        │
       │                      │                      │                    ├─ Tick 30s ────┼─────────────────────►│
       │                      │                      │                    │  Query expired offers (FOR UPDATE)   │
       │                      │                      │◄── Trigger timeout ┤               │                      │
       │                      │                      ├─ 6b. Offer -> 'expired', trigger Next Candidate ─────────►│
```

### Bảng đặc tả chi tiết từng tương tác (Interaction Steps)

| Bước | Actor / Component | Hành động | API / Phương thức | Input / Output | Thay đổi trạng thái (State Change) |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | **Patient A / Staff** | Hủy lịch khám hiện tại. | `POST /api/appointments/:id/cancel` | **In:** `appointmentId`<br>**Out:** `{ success: true }` | `appointments.status` $\rightarrow$ `'cancelled'`, `slots.status` $\rightarrow$ `'available'`. |
| **2** | **`appointmentService`** | Kích hoạt hook điều phối sang hàng chờ sau khi hủy lịch. | Gọi nội bộ: `waitingListService.processAvailableSlot(slotId)` | **In:** `slotId` | Không đổi state. |
| **3** | **`waitingListService`** | Kiểm tra thời gian Cut-off (BR-WL-01, BR-WL-02). | Tính toán: `slot.date + slot.start_time - NOW()` | Nếu $< 30$ phút $\rightarrow$ dừng tự động, đánh dấu cảnh báo cho Staff. | Không kích hoạt offer tự động. |
| **4** | **`waitingListService`** | Tìm ứng viên phù hợp nhất theo thuật toán xếp hạng (BR-WL-03, BR-WL-06). | `waitingListRepo.findBestCandidate(slotId)` | Lọc: Đúng bác sĩ/chuyên khoa, loại trừ người trùng giờ, xếp theo `priority DESC, created_at ASC`. | Lấy ra `candidate` top 1 (Patient B). |
| **5** | **`waitingListService`** | Tạo đề xuất và tạm khóa slot trong Database Transaction. | `BEGIN; ... COMMIT;` với `SELECT ... FOR UPDATE` | **In:** `slotId`, `candidate.id`<br>**Out:** `proposalId` | `slots.status` $\rightarrow$ `'reserved'`;<br>Tạo mới `slot_offers` (status: `'pending'`, `expires_at = NOW() + 15m`). |
| **6** | **Patient B** | Kiểm tra và xem đề xuất nhận slot sớm trên Web. | `GET /api/proposals/my` | **Out:** Thông tin bác sĩ, slot khám, thời gian hết hạn `expires_at`. | Frontend hiển thị Pop-up + Đồng hồ đếm ngược 15 phút (US-02). |
| **7a** | **Patient B** *(Happy Path)* | Nhấn nút "Đồng ý nhận lịch khám" trong thời hạn 15 phút. | `POST /api/proposals/:id/accept` | **In:** `proposalId`, `patient_id` | **Giao dịch DB Atomic (`SELECT ... FOR UPDATE`):**<br>• Kiểm tra bắt buộc `status = 'pending' AND expires_at > NOW()` (nếu quá hạn trả HTTP `409 Conflict`, không phụ thuộc chu kỳ Sweeper 30s)<br>• `slots.status` $\rightarrow$ `'booked'`<br>• Tạo `appointment` mới (status: `'booked'`)<br>• `slot_offers.status` $\rightarrow$ `'accepted'`<br>• `waiting_list.status` $\rightarrow$ `'fulfilled'`. |
| **7b** | **Patient B** *(Alternative Flow)* | Nhấn nút "Từ chối" đề xuất. | `POST /api/proposals/:id/reject` | **In:** `proposalId` | `slot_offers.status` $\rightarrow$ `'rejected'`;<br>Hệ thống gọi đệ quy `processAvailableSlot(slotId)` để mời ứng viên top 2. |
| **7c** | **`timeoutWorker`** *(Timeout Flow)* | Đếm giờ định kỳ mỗi 30s phát hiện đề xuất quá hạn 15p. | Quét DB: `SELECT ... FROM slot_offers WHERE status='pending' AND expires_at < NOW() FOR UPDATE SKIP LOCKED` | **In:** Offer quá hạn | `slot_offers.status` $\rightarrow$ `'expired'`;<br>Tăng `timeout_count` của Patient B (nếu $\ge 2$ chuyển `inactive`);<br>Gọi tìm ứng viên tiếp theo cho slot. |
| **7d** | **Staff** *(Exception Flow)* | Staff gán đè ca cấp cứu (Manual Override) đúng lúc Patient B bấm đồng ý. | `POST /api/waiting-list/manual-override` | Giao dịch của Staff commit trước $\rightarrow$ Request của Patient B nhận HTTP 409 Conflict. | Slot gán cho ca cấp cứu; Patient B nhận thông báo lỗi lịch sự, giữ nguyên hàng chờ. |

---

## 3. Data & State View (Góc nhìn Dữ liệu & Chuyển đổi Trạng thái)

### 3.1. Thiết kế Dữ liệu mở rộng (Schema DDL)

Tuân thủ nghiêm ngặt **Nguyên tắc I và IV** (chỉ mở rộng an toàn, dùng SQL thuần có ràng buộc chặt chẽ):

```sql
-- 1. Mở rộng bảng slots cũ để hỗ trợ trạng thái tạm khóa (reserved)
ALTER TABLE slots DROP CONSTRAINT IF EXISTS slots_status_check;
ALTER TABLE slots ADD CONSTRAINT slots_status_check 
  CHECK (status IN ('available', 'booked', 'reserved'));

-- 2. Bảng mới: waiting_list (Quản lý bệnh nhân chờ khám)
CREATE TABLE IF NOT EXISTS waiting_list (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patients(id),
  doctor_id INTEGER REFERENCES doctors(id), -- Nullable: nếu chọn bất kỳ bác sĩ nào
  specialization_id INTEGER NOT NULL REFERENCES specializations(id),
  preferred_date DATE NOT NULL,
  priority VARCHAR(20) NOT NULL DEFAULT 'Normal' CHECK (priority IN ('High', 'Medium', 'Normal')),
  status VARCHAR(20) NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'offered', 'fulfilled', 'cancelled', 'inactive')),
  timeout_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index tối ưu thuật toán matching (High -> Medium -> Normal -> FIFO created_at)
CREATE INDEX IF NOT EXISTS idx_waiting_list_matching 
  ON waiting_list (specialization_id, preferred_date, status, priority, created_at)
  WHERE status = 'waiting';

-- 3. Bảng mới: slot_offers (Quản lý đề xuất và đếm ngược 15 phút)
CREATE TABLE IF NOT EXISTS slot_offers (
  id SERIAL PRIMARY KEY,
  slot_id INTEGER NOT NULL REFERENCES slots(id),
  waiting_list_id INTEGER NOT NULL REFERENCES waiting_list(id),
  patient_id INTEGER NOT NULL REFERENCES patients(id),
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'expired', 'overridden')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index cho tiến trình Background Worker quét Timeout cực nhanh
CREATE INDEX IF NOT EXISTS idx_slot_offers_timeout 
  ON slot_offers (status, expires_at) 
  WHERE status = 'pending';

-- Đảm bảo tại một thời điểm mỗi slot chỉ có tối đa 1 đề xuất đang pending
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_offer_per_slot 
  ON slot_offers (slot_id) 
  WHERE status = 'pending';

-- 4. Bảng mới: waiting_list_audit_logs (Ghi vết kiểm toán chống tiêu cực)
CREATE TABLE IF NOT EXISTS waiting_list_audit_logs (
  id SERIAL PRIMARY KEY,
  waiting_list_id INTEGER REFERENCES waiting_list(id),
  action VARCHAR(50) NOT NULL, -- 'PRIORITY_CHANGED', 'MANUAL_OVERRIDE'
  performed_by_user_id INTEGER NOT NULL REFERENCES users(id),
  old_value VARCHAR(100),
  new_value VARCHAR(100),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 3.2. Sơ đồ Chuyển đổi Trạng thái (State Transitions)

#### A. Vòng đời Trạng thái của Khung giờ khám (`slots.status`)
```
 ┌─────────────┐   Hủy lịch / Khởi tạo   ┌─────────────┐
 │             ├────────────────────────►│             │
 │   booked    │                         │  available  │◄──────────────────────────┐
 │             │◄────────────────────────┤             │                           │
 └──────┬──────┘   Bệnh nhân vãng lai    └──────┬──────┘                           │
        │          đặt lịch trực tiếp           │ Kích hoạt đề xuất hàng chờ       │ Hết hàng chờ
        │                                       ▼                                  │ hoặc hết hạn
        │                                ┌─────────────┐                           │ không ai nhận
        └────────────────────────────────┤  reserved   ├───────────────────────────┘
              Bệnh nhân bấm ĐỒNG Ý       │ (Tạm khóa)  │
              trong thời hạn 15 phút     └─────────────┘
```

#### B. Vòng đời Trạng thái của Đề xuất (`slot_offers.status`)
* `pending`: Đề xuất mới tạo, đồng hồ đếm ngược 15 phút bắt đầu chạy.
* `accepted`: Bệnh nhân nhấn "Đồng ý" $\rightarrow$ tạo lịch khám chính thức.
* `rejected`: Bệnh nhân nhấn "Từ chối" $\rightarrow$ chuyển tiếp cho người sau.
* `expired`: Hết 15 phút không phản hồi $\rightarrow$ Worker quét và chuyển tiếp.
* `overridden`: Bị nhân viên y tế can thiệp gán thủ công cho ca cấp cứu.

#### C. Vòng đời Trạng thái của Hàng chờ (`waiting_list.status`)
* `waiting`: Đang trong danh sách chờ.
* `offered`: Đang nhận đề xuất 15 phút.
* `fulfilled`: Đã chấp nhận lịch thành công (Kết thúc chu trình).
* `cancelled`: Bệnh nhân tự hủy yêu cầu chờ của mình (US-04).
* `inactive`: Bị quá hạn phản hồi liên tiếp 2 lần (BR-WL-05).

---

## 4. Human Checkpoint (Nghiệm thu Bước 4)

| Tiêu chí kiểm tra | Đánh giá của Software Architect | Human xác nhận |
| :--- | :--- | :---: |
| **1. Ranh giới Component & Trách nhiệm rõ ràng?** | Phân lớp Route $\rightarrow$ Service $\rightarrow$ Repository nghiêm ngặt. Service không phụ thuộc chéo. | [x] Đạt |
| **2. Tôn trọng triệt để nguyên tắc Reuse $\rightarrow$ Extend $\rightarrow$ New?** | Tái sử dụng tối đa auth/doctor/appointment; chỉ extend nhẹ cột `slots.status`; tạo mới module `waiting_list` độc lập. | [x] Đạt |
| **3. Luồng Interaction chi tiết & kiểm thử được?** | Đủ 7 bước cho Main Flow và cả 3 Alternative/Exception/Timeout Flow. | [x] Đạt |
| **4. Mô hình Dữ liệu & State Transition an toàn?** | Ràng buộc DB chặt chẽ với Index tối ưu, Unique Index chống race condition, có Audit Log minh bạch. | [x] Đạt |
| **5. Sẵn sàng sang Bước 5 (Architecture Review)?** | Bản vẽ Blueprint đã hoàn chỉnh 100%, sẵn sàng cho vòng rà soát bảo mật, concurrency và ma trận truy vết ở Bước 5. | [x] Đồng ý chuyển bước |


---

## Bổ sung: UI Component Design (`medbook/public/`)

| Màn hình / Vai trò | Thành phần UI | Cơ chế nhập liệu & Nguồn dữ liệu API |
| :--- | :--- | :--- |
| **Patient (`#patientView`)** | Form đăng ký danh sách chờ | Dropdown `<select>` Chuyên khoa (`GET /api/specializations`), Dropdown Bác sĩ lọc theo chuyên khoa (`GET /api/doctors`), Date picker (`min = today`), Checkbox `Bất kỳ bác sĩ`. |
| **Patient (`#patientView`)** | Banner đề xuất slot (15 phút) & Lịch chờ của tôi | Load từ `GET /api/offers/my` và `GET /api/waiting-list/my`; nút **Đồng ý / Từ chối / Hủy chờ**. |
| **Staff (`#staffView`)** | Quản lý hàng chờ & Manual Override | Danh sách chờ (`GET /api/waiting-list`) kèm `<select>` đổi Priority; Form Manual Override dùng `<select>` chọn Slot (Bác sĩ - Ngày - Giờ) và `<select>` chọn Bệnh nhân (Tên - SĐT), không nhập ID. |

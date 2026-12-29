# Work Log — 002 Booking Reservation & Expiration

> Nhật ký thứ tự thực hiện, viết ngắn để chuyển thẳng lên slide.
> Mỗi bước: **Đầu vào → Việc làm → Đầu ra → Điểm chính**. Cập nhật khi xong mỗi bước.

## Tổng quan tiến độ

| # | Bước | Đầu ra | Trạng thái |
| ---: | --- | --- | :---: |
| 0 | Rà soát & đồng bộ môi trường Spec-Kit (`boi-canh-chung/` v0.2, `constitution.md` v1.2.0, `.gemini/`) | `constitution.md` v1.2.0, `boi-canh-chung/` v0.2 | ✅ Xong |
| 1 | Làm rõ yêu cầu ban đầu, chạy `/speckit-specify` tạo `spec.md` & `/speckit-clarify` chốt toàn bộ câu hỏi | `01-feature-brief.md`, `01-clarification-questions.md`, `specs/002-.../spec.md` | ✅ Xong |
| 1.5 | BA Review `spec.md` do AI sinh (kiểm tra US, AC, BR, lỗ hổng & tuân thủ Hiến pháp) | `02-ai-errors-log.md` | ✅ Xong |
| 2 | Phân tích Business context (chốt qua `01-clarification-questions.md` & `02-ai-errors-log.md`) | `spec.md` (Clarifications & `ERR-01..08`) | ✅ Xong |
| 3 | Thiết kế, đóng gói Architecture Context, `/speckit-checklist` (15/15), BA/SA Review & UI/UX Frontend Review | `plan.md`, `04-architecture-blueprint.md`, `documentation-review.md`, `03-requirement-review-notes.md`, `04-front-end-review.md` | ✅ Xong |
| 4 | Bóc tách tasks (`/speckit-tasks`: 43 tasks) & kiểm tra chéo `/speckit-analyze` (Gate 1 ĐẠT: 0 Critical/High) | `specs/002-.../tasks.md` | ✅ Xong |
| 5 | Triển khai & kiểm chứng (`/speckit-implement`: `medbookv2` chạy tại `:4301`, **174/174 API test PASS**, `54/54 AC` & `16/16 BR` PASS) | `src/`, `public/`, `tests/reservation.test.js`, `medbookv2` | ✅ API/Docker xong (chờ `lint` & `e2e`) |

```mermaid
flowchart LR
    P["0. Đồng bộ Spec-Kit & Constitution"] --> A["Yêu cầu thô của khách hàng (3 dòng)"]
    A --> B["1. Specify & Clarify"]
    B --> R["1.5 BA Review (02-ai-errors-log)"]
    R --> C["2. Business Context"]
    C --> D["3. Architecture Context"]
    D --> E["Các bước tiếp theo"]
```

---

## Bước 0 — Rà soát môi trường Spec-Kit & Constitution ✅

**Ngày:** 2026-12-25 · **Đối tượng:** `.specify/memory/constitution.md`, `.gemini/config/skills/`

- **Đồng bộ workspace cho Gemini / Antigravity:**
  - Xóa thư mục `.specify/` rỗng ở thư mục gốc (`medbook-gr-assignment/.specify`) để tránh nhận nhầm gốc dự án.
  - Giữ nguyên `medbook/.specify/` (Spec-Kit `0.16.2`) và chuyển 10 skills `speckit-*` sang **`.agents/skills/`** (do Antigravity chỉ quét skill dự án tại `.agents/skills/*/SKILL.md`, không quét `.gemini/config/skills/` trong workspace) để gõ `/` gợi ý đầy đủ `/speckit-*`.
- **Cập nhật `context/boi-canh-chung/` lên v0.2:**
  - Scan toàn bộ source code hiện hành (đã có `001-waitlist-management`) và cập nhật 10 tài liệu `README`, `01` → `09`: **8 bảng**, **24 endpoint** (16 gốc + 8 waitlist/offers), `offerService` + sweeper `setInterval`, bộ kiểm thử hồi quy (`107` API + `34` E2E + `33` waitlist), CI 4 job, bổ sung `HT-GAP-25`, `HT-GAP-26`.
  - Chạy `node scripts/check-traceability.js` xác nhận **ĐẠT** (`54/54 HT-AC`, `16/16 HT-BR`).
- **Cập nhật `constitution.md` lên v1.2.0:**
  - Nâng từ v1.1.0 → v1.2.0 (MINOR) để phản ánh đúng hiện trạng: **Nguyên tắc I** mở rộng lên **24 endpoint** và toàn bộ lưới test (`api.test.js`, `regression`, `waitlist.test.js`, `e2e`); **Gate 2** bổ sung `npm run test:trace` và `npm run test:e2e`; **Ràng buộc kỹ thuật** ghi nhận `@playwright/test` là devDependency cho E2E.
  - **Lưu ý cho tính năng 002:** Nguyên tắc I yêu cầu giữ nguyên 24 endpoint hiện có & toàn bộ test xanh ⇒ ở bước Business/Architecture context phải giữ tương thích `POST /api/appointments` (FR-RSV-22) bằng cách mở endpoint mới cho luồng giữ chỗ 2 bước.
- **Build & chạy baseline hiện tại trên Docker (`finalmedbookv1`):**
  - Build Docker image `finalmedbookv1:latest` (207 MB) và khởi chạy stack `docker compose -p finalmedbookv1 up -d` tại `http://localhost:4300`.
  - Tạo `docker-compose.override.yml` đổi port DB sang `15432:5432` (tránh dải port `55339–55438` bị Windows khóa), giữ nguyên `docker-compose.yml` gốc cho CI; kiểm tra `GET /health` trả `{"ok":true,"service":"medbook"}`.

---

## Bước 1 — Phân tích yêu cầu chức năng chi tiết ✅

**Ngày:** 2026-12-25 – 2026-12-26 · **Đầu ra:** [01-feature-brief.md](./01-feature-brief.md), [01-clarification-questions.md](./01-clarification-questions.md), [01-functional-requirements.md](./01-functional-requirements.md), [spec.md](../../../specs/002-booking-reservation-expiration/spec.md), [requirements.md](../../../specs/002-booking-reservation-expiration/checklists/requirements.md)

**Đầu vào**
- Yêu cầu thô của khách hàng, nguyên văn: *"Booking Reservation and Expiration — Cho phép giữ chỗ tạm thời khi đặt lịch. Tự động hủy giữ chỗ và giải phóng khung giờ khi hết hạn. Xử lý các yêu cầu đặt lịch đồng thời."*
- Bộ tài liệu hiện trạng `context/boi-canh-chung/` (quy tắc nghiệp vụ, dữ liệu, khoảng trống, phi chức năng).
- Mẫu tham khảo `context/yeu-cau-chuc-nang-moi.md` (đánh giá: chưa đủ chuẩn, nên không theo khuôn).

**Việc làm**
1. Đối chiếu yêu cầu với hiện trạng và **tái hiện vấn đề trên app đang chạy (`http://localhost:4300`)** qua 3 kịch bản (2 người cùng mở slot trống bị đặt mất ngay 1 bước; bấm "Giữ chỗ" rồi bỏ quên khiến lịch `booked` giam slot vô thời hạn; 2 request đồng thời cùng slot) ⇒ xác nhận nút "Giữ chỗ" hiện tại **thực chất là đặt lịch luôn** (HT-BR-06), và hệ thống mới chỉ có `appointment_offers` + sweeper `setInterval` cho `001-waitlist-management`.
2. Xác định lại bài toán: tách đặt lịch thành **2 bước — Giữ chỗ (có hạn) → Xác nhận đặt lịch**.
3. Lập **bản chi tiết tham chiếu** (`01-functional-requirements.md`): mô hình hóa vòng đời giữ chỗ, viết 43 yêu cầu chức năng (MoSCoW), 16 tiêu chí Given/When/Then, 7 bất biến dữ liệu và kịch bản đồng thời.
4. Chuẩn hóa **đầu vào tổng quan** (`01-feature-brief.md`, ~40 dòng) theo đúng cấu trúc tinh gọn để đưa vào quy trình Spec-Kit, tránh định sẵn chi tiết kỹ thuật trước khi phân tích Business/Architecture.
5. Phân tích tài liệu thô `01-feature-brief.md` kết hợp `boi-canh-chung/` v0.2 & `constitution.md` v1.2.0 để xuất **`01-clarification-questions.md`**: bóc tách **5 điểm mơ hồ**, **8 điểm thiếu**, **9 trường hợp hiếm gặp (edge cases)** và **12 câu hỏi Clarify** gắn `[CẦN XÁC NHẬN]` (đủ *lý do, người trả lời, phương án đề xuất*).
6. Đặt tên file / thư mục theo quy ước Spec-Kit (`features/002-…`) để nối tiếp `specs/001-waitlist-management`.
7. Chạy **`/speckit-specify`** tạo đặc tả chính thức `specs/002-booking-reservation-expiration/spec.md` (4 User Story P1–P2, 15 `FR-001→015`, 5 `SC-001→005`, giữ nguyên hợp đồng 24 endpoint hiện có) + checklist `checklists/requirements.md`, và **chốt 3 quyết định then chốt (Q1–Q3)**:
   - **Q1 — Thời hạn giữ chỗ (TTL) & Gia hạn:** *Tình huống:* Đặt lịch hiện tại chỉ 1 bước ("Giữ chỗ" là ăn luôn `booked`), nên cần tách 2 bước: Giữ tạm → Xác nhận để tránh lịch rác và tránh mất slot lúc đang thao tác. *Quyết định:* Mặc định **5 phút** (cấu hình được), **không cho gia hạn** (để luồng gọn, tránh lạm dụng giữ nối vô hạn).
   - **Q2 — Quyền Staff khi chặn / sửa slot đang được giữ:** *Tình huống:* Nhân viên có nút "Chặn giờ" / sửa giờ (`PUT /api/slots/:id`) dùng chung tài nguyên `slots` với bệnh nhân đang giữ tạm. Nếu không chốt luật, staff chặn ngang sẽ làm bệnh nhân xác nhận bị lỗi hoặc đặt vào giờ bác sĩ đã nghỉ. *Quyết định:* **Từ chối** thao tác chặn/sửa khi slot đang có người giữ; hiển thị thông báo yêu cầu liên hệ bệnh nhân hủy trước hoặc chờ hết hạn (`FR-012`).
   - **Q3 — Tương tác với `pending offer` (Waitlist) & Trùng giờ:** *Tình huống:* Khi danh sách chờ gửi đề xuất 15 phút (`appointment_offers` đang `pending`), `slots.status` vẫn là `available` — nếu người ngoài bấm giữ chỗ sẽ đè mất suất của người chờ; đồng thời luồng đặt cũ chưa chặn 1 người đặt 2 lịch trùng giờ (`HT-GAP-03`). *Quyết định:* **Khóa** không cho người ngoài giữ đè lên slot đang có `pending offer`, và **chặn** giữ chỗ trùng ngày+giờ với lịch hẹn đang hoạt động của chính bệnh nhân (`FR-014`).
8. Chạy **`/speckit-clarify`** rà soát `spec.md` và chốt thêm **5 tình huống còn mở** (ghi vào mục `## Clarifications` của `spec.md`):
   - **Clarify 1 — Cooldown giữ lại cùng slot:** *Tình huống:* Bệnh nhân tự hủy hoặc để hết hạn rồi giữ lại ngay đúng slot đó. *Quyết định:* **Không áp dụng cooldown** ở bản đầu — hủy/hết hạn xong giữ lại được ngay nếu slot vẫn trống (`FR-006`).
   - **Clarify 2 — Thông tin cần nhập ở Bước 2 (Xác nhận):** *Tình huống:* Bảng `patients` chỉ có tên + SĐT, `appointments` chỉ có `type` (`in_person`/`online`). Nếu thu thêm lý do khám sẽ phải sửa schema. *Quyết định:* **Không thêm trường mới** — Bước 2 hiển thị tóm tắt thông tin bệnh nhân (tên, SĐT), chi tiết khung giờ, đồng hồ đếm ngược, cho chọn lại hình thức khám (`trực tiếp`/`online`) rồi bấm Xác nhận (`FR-005`).
   - **Clarify 3 — Chiều ngược lại giữa Giữ chỗ & Danh sách chờ:** *Tình huống:* Bệnh nhân A đang giữ chỗ chủ động một khung giờ (vd. 09:00), đồng thời nằm trong danh sách chờ khi có slot khác trống (vd. 14:00). *Quyết định:* **Tách độc lập hai luồng** (chỉ chặn nếu 2 khung giờ trùng ngày+giờ khám); không sửa logic chọn ứng viên của tính năng `001-waitlist-management` (`FR-014`).
   - **Clarify 4 — Hết hạn / tự hủy giữ chỗ có kích hoạt Offer Engine không:** *Tình huống:* Bệnh nhân đang ở Bước 2 (chưa chốt thành lịch hẹn) rồi bỏ dở hoặc hủy giữ chỗ. *Quyết định:* **Không kích hoạt Offer Engine** — vì slot vốn đang trống chưa thành lịch hẹn, nên chỉ trả về trạng thái trống bình thường; Offer Engine chỉ chạy khi hủy lịch hẹn chính thức hoặc staff mở lại slot đã đặt (`FR-006`).
   - **Clarify 5 — Múi giờ & Ngưỡng tối thiểu trước giờ khám (`HT-GAP-23`):** *Tình huống:* PostgreSQL/Docker chạy `UTC`, còn ngày/giờ slot do nhân viên nhập theo giờ Việt Nam (`UTC+7`) không kèm múi giờ. *Quyết định:* Quy ước chuẩn múi giờ bệnh viện **`UTC+7` (`Asia/Ho_Chi_Minh`)**, cấu hình được, và áp dụng ngưỡng tối thiểu **30 phút** trước giờ bắt đầu khám (`FR-004`).
9. **Đối chiếu lại `01-clarification-questions.md` sau Clarify:**
   - **5/5 điểm mơ hồ (`AMB-01` → `AMB-05`)** và **9/10 câu hỏi (`CLQ-01` → `CLQ-08`, `CLQ-10`)** đã được chốt rõ trong `spec.md`; riêng **`CLQ-09`** (cách lưu bảng dữ liệu & kiến trúc sweeper hết hạn) thuộc tầng kỹ thuật sẽ chốt ở bước **`/speckit-plan`**.
   - **Lưu ý rà soát nhanh trước khi Plan:** trong `spec.md`, mục `US-4 Scenario 2` (còn nhắc *"nhân viên giải phóng kèm lý do"* lệch với `FR-012` *"từ chối chặn/sửa"*) và 5 gạch đầu dòng mục `Edge Cases` (vẫn để dạng câu hỏi nháp) nên chỉnh lại câu chữ cho khớp 100%.

**Đầu ra — con số chính (dùng cho slide)**

| Hạng mục | Số lượng |
| --- | ---: |
| User Story / Yêu cầu / Tiêu chí thành công trong `spec.md` | 4 US / 15 FR / 5 SC (đã chốt Q1–Q3 + 5 Clarify, đạt 100% checklist) |
| Điểm mơ hồ / Điểm thiếu / Edge cases (`01-clarification-questions.md`) | 5 / 8 / 9 |
| Câu hỏi Clarify `[CẦN XÁC NHẬN]` (6 Business + 6 Architecture) | 12 |
| Yêu cầu chức năng tham chiếu (FR-RSV-01 → 43, 7 nhóm MoSCoW) | 43 |
| Kịch bản đồng thời có kết quả bắt buộc | 5 nhóm (FR-RSV-35 → 39) |
| Tiêu chí chấp nhận Given / When / Then | 16 |
| Bất biến dữ liệu kiểm được bằng truy vấn | 7 |
| Tham số cấu hình / Thông báo lỗi chuẩn hóa | 10 / 12 |

**Điểm chính**
- 3 dòng yêu cầu ⇒ 43 yêu cầu chức năng có thể kiểm thử.
- Phát hiện quan trọng: tính năng **thay đổi luồng đặt lịch hiện có**, không chỉ thêm mới.
- "Đồng thời" được cụ thể hóa thành từng cặp tranh chấp (giữ ↔ giữ, xác nhận ↔ hết hạn, staff chặn ↔ giữ chỗ…).
- Truy vết tới các lỗ hổng hiện trạng mà tính năng chạm vào: múi giờ (HT-GAP-23), seed ghi đè (HT-GAP-01/02), sửa slot không giao dịch (HT-GAP-10).
- Câu hỏi cần khách hàng trả lời sớm đã được **chốt toàn bộ**: TTL 5 phút không gia hạn, cấm staff sửa slot đang giữ, khóa giữ đè lên `pending offer`, không cooldown, không thêm trường mới ở Bước 2, không kích hoạt Offer Engine khi hết hạn giữ chỗ, chuẩn múi giờ `UTC+7` + ngưỡng 30 phút.
- Sẵn sàng chuyển sang **Bước 2 (Business Context)** và **Bước 3 (Architecture Context)** hoặc chạy `/speckit-plan`.

---

## Bước 1.5 — BA Review đặc tả do AI sinh ✅

**Ngày:** 2026-12-26 · **Đầu ra:** [02-ai-errors-log.md](./02-ai-errors-log.md)

**Đầu vào**
- Đặc tả [spec.md](../../../specs/002-booking-reservation-expiration/spec.md) vừa tạo sau `/speckit-specify` và `/speckit-clarify`.
- Đối chiếu với `context/boi-canh-chung/` (v0.2) và `.specify/memory/constitution.md` (v1.2.0).

**Việc làm**
- Rà soát tính nhất quán nội bộ giữa User Story, Acceptance Criteria, Edge Cases, Functional Requirements, Key Entities và Assumptions.
- Kiểm tra độ phủ AC theo Nguyên tắc VIII và bảng nguồn quyết định theo Nguyên tắc VI.

**Kết quả — 8 vấn đề phát hiện (`ERR-01` → `ERR-08`) — Đã xử lý 8/8 ✅**
- **3 High:** `ERR-01` (sót câu cũ ở `Independent Test` US4 trái `FR-012`), `ERR-02` (chốt không chặn `pending offer` ở cả giữ chỗ mới lẫn `POST /api/appointments` cũ — chỉ chặn nếu có `reservation` hiệu lực, nếu đặt thành công trước thì offer tự `superseded`), `ERR-03` (bổ sung AC cho quyền sở hữu 403, giữ tuần tự slot thứ 2, `pending offer` & trùng giờ, idempotent convert).
- **3 Medium:** `ERR-04` (chốt bộ đếm & danh sách giờ trống chỉ trừ `reservation` hiệu lực, không trừ `pending offer`), `ERR-05` (viết lại `Edge Cases` thành quy tắc đã chốt), `ERR-06` (đổi điều kiện biên thành từ chối khi `<= 30 phút`).
- **2 Low:** `ERR-07` (bổ sung bảng nguồn quyết định theo Nguyên tắc VI), `ERR-08` (chỉnh `SC-001` đo được khách quan & `Key Entities`).

---

## Bước 2 & 3 — Business Context & Architecture Blueprint ✅

**Ngày:** 2026-12-26 · **Đầu ra:** [plan.md](../../../specs/002-booking-reservation-expiration/plan.md), [research.md](../../../specs/002-booking-reservation-expiration/research.md), [data-model.md](../../../specs/002-booking-reservation-expiration/data-model.md), [reservations-api.md](../../../specs/002-booking-reservation-expiration/contracts/reservations-api.md), [04-architecture-blueprint.md](./04-architecture-blueprint.md)

**Việc làm**
- Chạy `/speckit-plan` phân tích 5 trục thiết kế, đánh giá trade-off và kiểm tra tuân thủ `constitution.md` v1.2.0 (đạt **8/8 nguyên tắc**, **0 vi phạm**).
- Đóng gói toàn bộ 5 đầu ra của `/speckit-plan` (`plan.md`, `research.md`, `data-model.md`, `contracts/reservations-api.md`, `quickstart.md`) thành một tài liệu kiến trúc thống nhất [04-architecture-blueprint.md](./04-architecture-blueprint.md): gồm 5 sơ đồ Mermaid (Component, Sequence, Lock Hierarchy, ER, State Diagram), đánh giá công nghệ, ma trận trade-off 4 trục, bảng hợp đồng 5 endpoint mới + guard endpoint cũ, bản đồ thay đổi mã nguồn, cấu hình env và 7 rủi ro (`R-01` → `R-07`).
- Chạy `/speckit-checklist` rà soát chéo toàn bộ tài liệu ([documentation-review.md](../../../specs/002-booking-reservation-expiration/checklists/documentation-review.md)): ban đầu đạt `13/15`, chốt dứt khoát **`CHK014`** (`POST /api/appointments` trả `409` cho mọi trường hợp có `reservation` hiệu lực kể cả chủ giữ chỗ + giải trình vào *Complexity Tracking* của `plan.md` + 3 ca test) và **`CHK015`** (chốt nguyên văn thông báo `409` của `PUT /api/slots/:id` khớp `FR-012`) ⇒ đạt **15/15** hoàn chỉnh.
- Thực hiện **BA & SA Review tổng thể** ([03-requirement-review-notes.md](./03-requirement-review-notes.md)) và cập nhật `REV-01` → `REV-03`: bổ sung guard `triggerForSlot`, quy tắc `status = 'active' AND expires_at > now()` cho mọi guard, và thứ tự ưu tiên validate 7 bước ở `POST /api/reservations`.
- Thực hiện **UI/UX & Frontend Review** ([04-front-end-review.md](./04-front-end-review.md)) đối chiếu `spec.md` với `public/index.html`, `patient.js`, `staff.js`, `waitlist.js`: xác nhận đủ nguồn dữ liệu (`patientPhone` lấy từ API `reservations` vì `/api/me` không có `phone`) và ghi nhận **6 điểm UX/FE (`FE-01` → `FE-06`)** cần xử lý khi bóc task (vị trí & auto-scroll thẻ Bước 2, pre-fill `#appointmentType`, giữ trạng thái hết hạn trên client khi hết `00:00`, làm mờ slot sát giờ `<= 30p`, trừ `activeReservation` ở `availableSlotMetric`, lưu ý `tests/e2e/patient.spec.js`).

**Điểm chính (dùng cho slide)**
- **Data model:** Bảng `reservations` riêng + 2 partial unique index (`slot_id`, `patient_id` khi `status = 'active'`), giữ nguyên `slots.status`.
- **Expiration:** Hybrid Lazy Check (`expires_at > now()`) + Sweeper `setInterval` 30s (0 dependency mới).
- **Concurrency & Timezone:** Thứ tự khóa cố định `slots → reservations → appointments`; bọc `slotService.updateSlot` trong transaction (lấp `HT-GAP-10`); chuẩn hóa `APP_TIMEZONE = Asia/Ho_Chi_Minh` (lấp `HT-GAP-23`).

---

## Bước 4 — Bóc tách Tasks theo User Story (`/speckit-tasks`) ✅

**Ngày:** 2026-12-29 · **Đầu ra:** [tasks.md](../../../specs/002-booking-reservation-expiration/tasks.md)

**Việc làm**
- Bóc tách **43 tasks** (`T001` → `T043`) chia thành 7 pha theo đúng thứ tự phụ thuộc: Setup (2) → Foundational (5) → `US1` (13) → `US2` (7) → `US3` (6) → `US4` (7) → Polish & Gate 2 (3).
- Mọi task đều có đường dẫn file cụ thể trong `medbook/`, gắn `[P]` cho task song song và trỏ thẳng về mã AC (`US1.AS1` → `US4.AS3`), `CHK014`, `CHK015`, `REV-01` → `REV-04`, `FE-01` → `FE-06`.
- Có task test riêng cho **từng AC**, bao gồm 3 ca test bảo vệ `POST /api/appointments` (`CHK014`) và **4 kịch bản test đồng thời** ở `US3` (`T028` → `T031`).
- Chạy **`/speckit-analyze`** kiểm tra chéo `spec.md` ↔ `plan.md` ↔ `tasks.md` ↔ `constitution.md` v1.2.0:
  - **Độ phủ:** **100%** (`15/15` FR, `5/5` SC, `0` task mồ côi).
  - **Kết quả Gate 1:** **ĐẠT** (`0` CRITICAL, `0` HIGH, `2` MEDIUM nhỏ `U1`/`I1` về ghi chú `plan.md`, `2` LOW `U2`/`A1`) ⇒ xác nhận `spec.md` không có lỗi CRITICAL/HIGH cần sửa, sẵn sàng sang `/speckit-implement`.
- **BA & SA Sign-off Checklist cuối cùng:** rà soát lại toàn bộ `checklists/` đối chiếu với `spec.md` — `requirements.md` đạt **16/16 (100%)** và `documentation-review.md` đạt **15/15 (100%)**, sẵn sàng bước vào `/speckit-implement`.

---

## Bước 5 — Triển khai (`/speckit-implement`) ⏳

**Ngày:** 2026-12-29 · **Đầu ra:** `src/routes/reservations.routes.js`, `src/services/reservationService.js`, `src/repositories/reservationRepository.js`, `public/js/views/reservation.js`, `tests/reservation.test.js`

**Việc làm**
- Hoàn thành **42/43 tasks** (`T001`–`T041`, `T043`) qua đủ Phase 1 → Phase 7:
  - **Backend:** Bảng `reservations` + 3 partial/expiry index (`migrate.js`), `reservationRepository` + `reservationService` (7-step validate, lazy-expire `expires_at > now()`, `APP_TIMEZONE = Asia/Ho_Chi_Minh`, thứ tự khóa `slots → reservations → appointments`), `reservations.routes.js` (5 endpoint mới), sweeper `setInterval` (`server.js`), guard `CHK014` (`appointmentService.js`), guard `REV-01` & `REV-02` (`offerService.js`), transaction + `CHK015` (`slotService.js`, lấp `HT-GAP-10`).
  - **Frontend:** Thẻ Bước 2 `reservation.js` (đếm ngược, pre-fill `#appointmentType`, trạng thái hết hạn `FE-03`), `patient.js` (auto-scroll `FE-01`, cảnh báo sát giờ), `staff.js` (`availableSlotMetric` trừ `activeReservation` theo `FE-05`, hiển thị tên/SĐT/còn lại).
  - **Tests & Traceability:** Viết đủ **20 test** tích hợp + 4 kịch bản đồng thời trong `tests/reservation.test.js`, cập nhật `tests/e2e/patient.spec.js` (`HT-AC-04.1`) và chạy `check-traceability.js` đạt **54/54 AC**, **16/16 BR**.
  - **Docker instance riêng `medbookv2`:** Đã build & khởi chạy `medbookv2-app-1` (`0.0.0.0:4301->4300`) + `medbookv2-db-1` (`0.0.0.0:15433->5432`) qua [docker-compose.v2.yml](../../../docker-compose.v2.yml); `GET http://localhost:4301/health` trả `{"ok":true,"service":"medbook"}`.
  - **Kết quả chạy test tích hợp thực tế trên `medbook_test` (PostgreSQL 16):** `node scripts/run-tests.js all` đạt **174/174 PASS** (`fail 0`, `skipped 0`: 14 gốc + 107 regression + 33 waitlist + 20 `reservation.test.js`), `check-traceability.js` đạt **54/54 AC, 16/16 BR**.
- **Còn lại (`T042`):** chạy `npm ci && npm run lint && npm run test:e2e` (trên host hoặc CI) để chốt nốt ESLint & Playwright E2E.

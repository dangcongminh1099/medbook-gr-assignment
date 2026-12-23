---

description: "Task list for Quản lý linh hoạt danh sách chờ"
---

# Tasks: Quản lý linh hoạt danh sách chờ

**Input**: Design documents from `/specs/001-waitlist-management/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/waitlist-api.md`, `contracts/offers-api.md`, `quickstart.md`

**Tests**: Yêu cầu rõ trong lệnh gọi — có task test cho từng Acceptance Scenario (AC) của mỗi user
story, cộng các task test đồng thời cho ba unique index phòng thủ mới (`one_active_waitlist_entry`,
`one_pending_offer_per_slot`, `one_pending_offer_per_patient`). Dùng đúng công cụ test hiện có
(`node:test` + `node:assert/strict`), không thêm framework mới — xem `plan.md` Technical Context.

**Organization**: Nhóm theo user story (`spec.md`) để mỗi story kiểm thử độc lập được. Thứ tự xây
dựng trong và giữa các story bám theo yêu cầu: migration + repository → Offer Engine (matching,
tạo offer) → hook sau commit ở hủy lịch/mở lại slot → accept/decline + xử lý conflict → sweeper
timeout → API đọc (`my-offers`/danh sách chờ) → giao diện.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể làm song song (file khác nhau, không phụ thuộc task chưa xong)
- **[Story]**: US1/US2/US3/US4 theo `spec.md`
- Mọi task đều có đường dẫn file tuyệt đối-tương-đối (từ gốc repo) và trỏ về AC/FR/mã quy tắc liên quan

## Path Conventions

Dự án hiện tại là một service Express nguyên khối — không tách `backend/`/`frontend/`. Đường dẫn
dùng đúng cấu trúc đã có: `src/routes/`, `src/services/`, `src/repositories/`, `src/db/`,
`public/js/`, `tests/`.

---

## Phase 1: Setup

**Purpose**: Chuẩn bị cấu hình tối thiểu, không viết logic.

- [X] T001 [P] Thêm biến môi trường `OFFER_TTL_MINUTES` (giá trị mặc định `15`) vào `.env.example`
  và phần `environment` của `docker-compose.yml` và `ci.yml`, theo đúng mẫu `PORT` hiện có (chỉ
  khai báo; việc đọc giá trị này trong code thuộc T020). Nguồn: `spec.md` Clarifications
  2026-10-09 ("15 phút... `OFFER_TTL_MINUTES`"), `research.md` §1 Phương án B.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema và tầng repository mà mọi user story đều cần. **Không story nào được bắt đầu
trước khi xong phase này.**

- [X] T002 Thêm bảng `waitlist_entries` (cột theo `data-model.md` §1) và bảng
  `appointment_offers` (cột theo `data-model.md` §2), cùng 3 unique index từng phần
  (`one_active_waitlist_entry`, `one_pending_offer_per_slot`, `one_pending_offer_per_patient`),
  vào `src/db/migrate.js` bằng `create table if not exists` / `create unique index if not
  exists` — idempotent, không đụng 6 bảng hiện có (Nguyên tắc I, V của constitution).
- [X] T003 [P] Tạo `src/repositories/waitlistRepository.js` với `create(client, {patientId,
  specializationId, doctorId, priority})`, `findActiveDuplicate(client, {patientId,
  specializationId, doctorId})` (đọc trước insert, hỗ trợ `WL-BR-01`), `findById(id)` —
  select tham số hóa, trả camelCase alias đúng quy ước `slotRepository.js`/`appointmentRepository.js`
  hiện có. US4 sẽ bổ sung `listWaiting` ở T038; US1 sẽ bổ sung `markLeft` ở T010.
- [X] T004 [P] Tạo `src/repositories/offerRepository.js` với `create(client, {slotId,
  waitlistEntryId, patientId, ttlMinutes})` (tính `expires_at = now() + ttlMinutes phút`),
  `findForUpdate(client, id)` (`select ... for update`), `updateStatus(client, id, status)` —
  đủ cho US2 dùng ngay. US2 sẽ bổ sung `listByPatientId` ở T024; US3 sẽ bổ sung
  `findAndExpirePending` ở T031; US4 sẽ bổ sung `listForStaff` ở T039.

**Checkpoint**: Schema + repository sẵn sàng — các user story bên dưới có thể bắt đầu.

---

## Phase 3: User Story 1 - Nhân viên thêm bệnh nhân vào danh sách chờ (Priority: P1)

**Goal**: Nhân viên thêm được bệnh nhân vào danh sách chờ (chuyên khoa, bác sĩ cụ thể tùy chọn,
mức ưu tiên y tế); bệnh nhân rời được danh sách chờ của chính mình.

**Independent Test**: `POST /api/waitlist` (staff) rồi kiểm tra bản ghi tồn tại đúng dữ liệu —
không cần slot nào trống, không cần Offer Engine.

### Tests for User Story 1

- [X] T005 [US1] Test AC1 (spec.md US1 Scenario 1, FR-001/002/005): `POST /api/waitlist` (staff)
  với và không có `doctorId` → `201`, `data.status === "waiting"`, đủ field
  `patientId/specializationId/doctorId/priority/createdAt`. File: `tests/waitlist-entries.test.js`
  (tạo file mới).
- [X] T006 [US1] Test AC2 (spec.md US1 Scenario 2, FR-003, `WL-BR-01`): thêm trùng
  chuyên khoa + cùng lựa chọn bác sĩ (hoặc cùng không chọn) khi đã có lượt `waiting` → `409`
  `"Bệnh nhân đã có trong danh sách chờ cho lựa chọn này"`. File: `tests/waitlist-entries.test.js`.
- [X] T007 [US1] Test AC3 (spec.md US1 Scenario 3, FR-004): `DELETE /api/waitlist/:id` (bệnh
  nhân sở hữu) → `200`, `status: "left"`; lượt đăng ký đó không còn được chọn khi slot trống sau
  đó (kiểm bằng cách gọi `offerService.triggerForSlot` thủ công trong test, hoặc để US2 cover lại
  qua tích hợp — ở đây chỉ xác nhận trạng thái đổi đúng). File: `tests/waitlist-entries.test.js`.
- [X] T008 [US1] Test lỗi và quyền: thiếu trường bắt buộc → `400`; `priority` ngoài 3 giá trị →
  `400`; `doctorId` không thuộc `specializationId` (`WL-BR-02`) → `400`; patient gọi `POST
  /api/waitlist` → `403`; patient khác gọi `DELETE /api/waitlist/:id` không phải của mình → `403`;
  id không tồn tại → `404`. File: `tests/waitlist-entries.test.js`.
- [X] T009 [US1] Test đồng thời cho `one_active_waitlist_entry` (`WL-BR-01`): gửi 2 request
  `POST /api/waitlist` cùng `patientId`+`specializationId`+`doctorId` gần như đồng thời (giống kiểu
  `Promise.all` đã dùng cho HT-BR-08 ở `tests/api.test.js:178-189`) → đúng 1 `201`, 1 `409`, không
  lỗi `500`. File: `tests/waitlist-entries.test.js`.

### Implementation for User Story 1

- [X] T010 [US1] Tạo `src/services/waitlistService.js`: `addToWaitlist({patientId,
  specializationId, doctorId, priority})` — validate bắt buộc (`required`), validate `priority`
  ∈ {`urgent`,`high`,`normal`}, validate `doctorId` thuộc `specializationId` (`WL-BR-02`, dùng
  `doctorRepository`/`slotRepository` có sẵn để tra `specialization_id` của doctor), gọi
  `waitlistRepository.findActiveDuplicate` trước insert (`WL-BR-01`) rồi `create`; bắt lỗi
  Postgres `23505` từ unique index và dịch sang cùng thông báo 409 (lớp phòng thủ cuối, không lộ
  SQL). `leaveWaitlist({id, patientId})` — load theo id, kiểm `entry.patient_id === patientId`
  (403 nếu không đúng, theo đúng mô hình kiểm quyền sở hữu ở tầng service của `HT-BR-09`), kiểm
  `status === 'waiting'` (409 nếu không), rồi gọi `waitlistRepository.markLeft` (hàm mới thêm
  trong file này, cùng lúc với service). Nguồn: FR-001…005.
- [X] T011 [US1] Tạo `src/routes/waitlist.routes.js`: `POST /api/waitlist` (`demoAuth`,
  `requireRole("staff")`) → `waitlistService.addToWaitlist`, trả `201`; `DELETE
  /api/waitlist/:id` (`demoAuth`, không `requireRole` — kiểm quyền trong service, giống route
  hủy lịch hiện có) → `waitlistService.leaveWaitlist({id, patientId: req.user.patientId})`, trả
  `200`. Mount trong `server.js`: `app.use("/api", waitlistRoutes)`. Nguồn:
  `contracts/waitlist-api.md`.
- [X] T012 [US1] UI: thêm mục "Thêm vào danh sách chờ" ở màn hình staff (`public/index.html` +
  `public/js/main.js`/`public/js/ui.js`) — form chọn bệnh nhân, chuyên khoa, bác sĩ (tùy chọn),
  mức ưu tiên, gọi `api("/api/waitlist", {method:"POST", body: ...})` (dùng helper `api()` có sẵn
  trong `public/js/api.js`); và nút "Rời danh sách chờ" ở màn hình patient gọi `DELETE
  /api/waitlist/:id`. Nguồn: spec.md US1.

**Checkpoint**: User Story 1 hoạt động và kiểm thử độc lập được (không phụ thuộc Offer Engine).

---

## Phase 4: User Story 2 - Tự động đề xuất slot trống và nhận phản hồi (Priority: P1)

**Goal**: Khi slot trống trở lại (hủy lịch/mở lại slot), hệ thống tự tìm đúng ứng viên và gửi đề
xuất; bệnh nhân xem và đồng ý được đề xuất để đặt lịch.

**Independent Test**: Có sẵn 1 bệnh nhân `waiting` (US1), hủy một lịch hẹn đúng chuyên khoa/bác sĩ
của họ, kiểm tra họ nhận được `pending` offer qua `GET /api/my-offers`, rồi đồng ý và kiểm tra lịch
hẹn mới được tạo.

### Tests for User Story 2

- [X] T013 [US2] Test AC1 (spec.md US2 Scenario 1, FR-006/007/009/010): hủy lịch hẹn của slot có
  đúng 1 ứng viên `waiting` phù hợp (đúng chuyên khoa, đúng bác sĩ nếu có chọn, slot còn ≥ 30 phút
  nữa mới bắt đầu) → `GET /api/my-offers` của ứng viên đó có `pending`, `expiresAt ≈ createdAt +
  15 phút`. File: `tests/offer-matching.test.js` (tạo file mới).
- [X] T014 [US2] Test AC2 (spec.md US2 Scenario 2, FR-011/012): ứng viên gọi `POST
  /api/offers/:id/accept` trong hạn → `201`, lịch hẹn mới `slotId` đúng, `type: "in_person"`;
  slot chuyển `booked` (`GET` slot tương ứng xác nhận); lượt đăng ký chờ của ứng viên chuyển
  `fulfilled` và không còn được xét cho slot khác (U1). File: `tests/offer-matching.test.js`.
- [X] T015 [US2] Test AC3 (spec.md US2 Scenario 3, FR-016): không có ai `waiting` đúng chuyên
  khoa/bác sĩ của slot khi slot trống → không có bản ghi `appointment_offers` nào được tạo
  (`GET /api/offers?slotId=` staff rỗng) và slot vẫn đặt được trực tiếp qua `POST
  /api/appointments` như hành vi hiện có. File: `tests/offer-matching.test.js`.
- [X] T016 [US2] Test AC4 (spec.md US2 Scenario 4, FR-008): ứng viên ưu tiên cao nhất đang có lịch
  hẹn khác trùng đúng ngày/giờ với slot → bị loại, ứng viên phù hợp kế tiếp nhận đề xuất thay.
  File: `tests/offer-matching.test.js`.
- [X] T017 [US2] Test AC5 (spec.md US2 Scenario 5, FR-018, `OF-BR-04`): 2 request `POST
  /api/offers/:id/accept` cùng id, cùng bệnh nhân, gửi đồng thời (`Promise.all`, cùng kiểu
  HT-BR-08) → đúng 1 `201`, 1 `409 "Đề xuất đã hết hạn hoặc không còn hiệu lực"`; slot chỉ có
  đúng 1 lịch hẹn đang hoạt động. File: `tests/offer-matching.test.js`.
- [X] T018 [US2] Test AC6 (spec.md US2 Scenario 6, FR-009, `OF-BR-05`): slot trống trở lại nhưng
  `date`+`startTime` còn dưới 30 phút nữa → không tạo `appointment_offers` nào, slot giữ
  `available`. File: `tests/offer-matching.test.js`.
- [X] T019 [US2] Test đồng thời cho `one_pending_offer_per_slot`/`one_pending_offer_per_patient`
  (`OF-BR-01`/`OF-BR-02`, lớp phòng thủ cuối): gọi `offerService.triggerForSlot(slotId)` hai lần
  đồng thời cho cùng slot (`Promise.all`, ví dụ mô phỏng hook-hủy-lịch và sweeper trùng thời
  điểm) → chỉ đúng 1 bản ghi `pending` được tạo, lần gọi thứ hai không lỗi 500 (bắt `23505`,
  no-op). File: `tests/offer-matching.test.js`.

- [X] T019a [US2] Test quyền sở hữu offer (Nguyên tắc VIII + ràng buộc quyền sở hữu ở tầng service,
  C1): bệnh nhân B gọi `POST /api/offers/:id/accept` trên offer `pending` của bệnh nhân A → `403`
  `"Không đủ quyền"`; offer vẫn `pending`, slot vẫn `available`, không có lịch hẹn nào được tạo.
  File: `tests/offer-matching.test.js`.
- [X] T019b [US2] Test đề xuất không còn hiệu lực (FR-013, `OF-BR-04`, spec Edge Case slot bị đổi,
  C2): (a) offer `pending` nhưng slot bị luồng khác đổi sang không `available` (ví dụ nhân viên
  chặn giờ) trước khi bệnh nhân đồng ý → `409` `"Khung giờ đã được đặt"`, offer chuyển
  `superseded`, không có lịch hẹn mới; (b) offer có `expires_at` đã qua mà sweeper chưa chạy →
  accept trả `409` `"Đề xuất đã hết hạn hoặc không còn hiệu lực"`. File: `tests/offer-matching.test.js`.

### Implementation for User Story 2

- [X] T020 [US2] Trong `src/services/offerService.js` (file mới): đọc `OFFER_TTL_MINUTES` từ
  `process.env` (mặc định `15`) làm hằng số module. Viết `triggerForSlot(slotId)` — mở
  transaction (`getClient`), `slotRepository.findForUpdate` khóa dòng slot, nếu
  `status !== 'available'` → rollback/return; nếu `date+startTime` còn < 30 phút (FR-009,
  `OF-BR-05`) → return; chọn ứng viên: `waitlist_entries.status='waiting'` + đúng
  `specialization_id` của slot + (`doctor_id is null` hoặc đúng `doctor_id` của slot) (FR-007),
  loại trừ bệnh nhân có lịch hẹn trùng giờ (FR-008, dùng
  `appointmentRepository`-style query tham số hóa mới trong `offerRepository`), loại trừ bệnh
  nhân đã `declined`/`expired` đúng `slot_id` này (FR-015, `OF-BR-03`), loại trừ bệnh nhân hiện có
  offer `pending` khác (FR-017, `OF-BR-02`); sắp theo `priority` → `created_at` → `id` (FR-007);
  nếu có ứng viên, `offerRepository.create(...)`, bắt `23505` → no-op (`OF-BR-01`/`02`); commit.
  Nguồn: `data-model.md` §4, FR-006…010.
- [X] T021 [US2] Trong `src/routes/appointments.routes.js`, handler `POST
  /appointments/:id/cancel`: sau `await appointmentService.cancelAppointment(...)` (đã commit),
  thêm `try { await offerService.triggerForSlot(result.slotId); } catch (error) {
  console.error(error); }` — KHÔNG gọi `next(error)` cho lỗi này, để response/status/lỗi của
  endpoint không đổi (Nguyên tắc I). Nguồn: FR-006, `research.md` §2 "Offer Engine được gọi từ
  route handler".
- [X] T022 [US2] Trong `src/routes/doctors.routes.js`, handler `PUT /slots/:id`: đổi
  `res.json({ data: await slotService.updateSlot(...) })` thành gán kết quả vào biến `updated`
  trước, rồi nếu `updated.status === "available"` thêm cùng kiểu `try/catch` gọi
  `offerService.triggerForSlot(updated.id)` (dùng `updated.id` thật, không dùng `req.params.id`,
  để đúng cả khi gặp HT-GAP-07 — id trong body ghi đè id trên path), rồi mới `res.json({ data:
  updated })`. Nguồn: FR-006.
- [X] T023 [US2] Trong `src/services/offerService.js`, thêm `acceptOffer({ offerId, patientId
  })`: transaction riêng — `offerRepository.findForUpdate` khóa dòng offer, kiểm
  `offer.patient_id === patientId` (403 "Không đủ quyền"), kiểm `status === 'pending' &&
  expires_at > now()` (409 "Đề xuất đã hết hạn hoặc không còn hiệu lực" — `OF-BR-04`), khóa dòng
  slot (`slotRepository.findForUpdate`), nếu slot không `available` → `offerRepository.updateStatus(...,
  'superseded')`, commit, throw 409 "Khung giờ đã được đặt" (FR-013); nếu `available` →
  `slotRepository.updateStatus(..., 'booked')`, `appointmentRepository.create(client, {patientId,
  slotId, type: 'in_person'})`, `offerRepository.updateStatus(..., 'accepted')`, và
  `waitlistRepository.markFulfilled(client, offer.waitlist_entry_id)` (đổi `waiting` → `fulfilled`
  bằng câu lệnh cập nhật có điều kiện — FR-002; thêm hàm này vào `waitlistRepository.js` ở task này), commit, trả
  `appointmentRepository.findDetailedById(...)`. **Không gọi `appointmentService.bookAppointment`**
  — gọi trực tiếp repository, theo đúng quyết định ở `research.md` §2 (tránh service gọi service,
  Nguyên tắc III). Nguồn: FR-011…013, FR-018.
- [X] T024 [US2] Tạo `src/routes/offers.routes.js` (file mới): `GET /api/my-offers` (`demoAuth`,
  không cần role riêng) → `offerRepository.listByPatientId(req.user.patientId)` (hàm mới thêm
  trong `offerRepository.js` ở task này), sắp `createdAt` giảm dần; `POST
  /api/offers/:id/accept` (`demoAuth`) → `offerService.acceptOffer({offerId: req.params.id,
  patientId: req.user.patientId})`, trả `201`. Mount trong `server.js`: `app.use("/api",
  offersRoutes)`. Nguồn: `contracts/offers-api.md`.
- [X] T025 [US2] UI: thêm khu vực "Đề xuất của bạn" ở màn hình patient (`public/js/main.js`,
  `public/js/ui.js`) — polling `GET /api/my-offers` định kỳ (ví dụ mỗi 20 giây bằng
  `setInterval`, dùng lại helper `api()` có sẵn), hiển thị đề xuất `pending` kèm nút "Đồng ý" gọi
  `POST /api/offers/:id/accept`; nút "Từ chối" để trống UI, nối logic ở T033 (US3). Nguồn:
  spec.md US2, FR-011.

**Checkpoint**: User Story 1 + 2 cùng hoạt động — lấp slot qua danh sách chờ chạy được đầu-cuối.

---

## Phase 5: User Story 3 - Tự động chuyển sang bệnh nhân kế tiếp khi bị từ chối hoặc hết hạn (Priority: P2)

**Goal**: Từ chối hoặc hết hạn một đề xuất tự động chuyển sang ứng viên kế tiếp, không cần nhân
viên can thiệp; không bao giờ đề xuất lại đúng slot đã từ chối cho đúng người đó.

**Independent Test**: Có 2 bệnh nhân `waiting` cùng phù hợp một slot; người đầu từ chối (hoặc để
hết hạn qua sweeper) → người thứ hai tự nhận được đề xuất mới cho đúng slot đó.

### Tests for User Story 3

- [X] T026 [US3] Test AC1 (spec.md US3 Scenario 1, FR-013/014): bệnh nhân A `decline` đề xuất
  đang `pending` → `200`, `status: "declined"`; ngay sau đó bệnh nhân B (ứng viên phù hợp kế
  tiếp) có `pending` mới cho đúng `slotId` (`GET /api/my-offers` của B). File:
  `tests/offer-decline-expiry.test.js` (tạo file mới).
- [X] T027 [US3] Test AC2 (spec.md US3 Scenario 2, FR-014): tạo offer với `expires_at` trong quá
  khứ (chỉnh trực tiếp qua `offerRepository` trong test, hoặc tạo rồi chờ ngắn + override), gọi
  `offerService.sweepExpiredOffers()` trực tiếp (không chờ `setInterval` thật) → offer A chuyển
  `expired`, bệnh nhân B nhận `pending` mới cho đúng slot. File:
  `tests/offer-decline-expiry.test.js`.
- [X] T028 [US3] Test AC3 (spec.md US3 Scenario 3, FR-016): cả A và B đều `decline`/hết hạn (chỉ
  2 người waiting cho slot đó) → không còn `pending` nào cho slot đó, slot trở lại `available`,
  đặt được trực tiếp qua `POST /api/appointments`. File: `tests/offer-decline-expiry.test.js`.
- [X] T029 [US3] Test AC4 (spec.md US3 Scenario 4, FR-015, `OF-BR-03`): A `decline` slot S; cho
  slot S trống thêm lần nữa sau đó (ví dụ B nhận rồi B cũng hủy lịch) → A **không** nhận lại đề
  xuất cho đúng slot S, dù A vẫn `waiting` và vẫn là ứng viên hợp lệ cho slot khác cùng chuyên
  khoa/bác sĩ. File: `tests/offer-decline-expiry.test.js`.

- [X] T029a [US3] Test quyền sở hữu khi từ chối (C1): bệnh nhân B gọi `POST
  /api/offers/:id/decline` trên offer `pending` của bệnh nhân A → `403`; offer vẫn `pending`, không
  có đề xuất mới nào được tạo cho ứng viên kế tiếp. File: `tests/offer-decline-expiry.test.js`.

### Implementation for User Story 3

- [X] T030 [US3] Trong `src/services/offerService.js`, thêm `declineOffer({ offerId, patientId
  })`: transaction — khóa dòng offer, kiểm quyền sở hữu (403) và `status === 'pending'` (409,
  giống T023), `offerRepository.updateStatus(..., 'declined')`, commit; **sau khi** commit (ngoài
  transaction), gọi `triggerForSlot(offer.slot_id)` để chuyển tiếp ngay (FR-013). Nguồn: FR-013,
  US3 Scenario 1.
- [X] T031 [US3] Trong `src/repositories/offerRepository.js`, thêm `findAndExpirePending()`:
  một câu `update appointment_offers set status = 'expired' where status = 'pending' and
  expires_at <= now() returning slot_id` (cập nhật có điều kiện, không cần transaction riêng —
  cùng idiom `confirmBooked` hiện có). Trong `src/services/offerService.js`, thêm
  `sweepExpiredOffers()`: gọi `findAndExpirePending()`, với mỗi `slot_id` trả về gọi
  `triggerForSlot(slot_id)` tuần tự. Nguồn: FR-014, `data-model.md` §4.
- [X] T032 [US3] Trong `server.js`, hàm `start()`: sau `await migrateAndSeed()`, thêm
  `setInterval(() => { offerService.sweepExpiredOffers().catch(console.error); }, 30000)` — CHỈ
  trong `start()` (không gọi ở module scope), để `tests/*.test.js` (không gọi `start()`) không bị
  ảnh hưởng. Nguồn: `research.md` §2 ("sweeper chỉ chạy khi `server.js` thật sự `start()`").
- [X] T033 [US3] Trong `src/routes/offers.routes.js`, thêm `POST /api/offers/:id/decline`
  (`demoAuth`) → `offerService.declineOffer({offerId: req.params.id, patientId:
  req.user.patientId})`, trả `200`. Nguồn: `contracts/offers-api.md`.
- [X] T034 [US3] UI: nối nút "Từ chối" đã để trống ở T025 — gọi `POST
  /api/offers/:id/decline`; thêm hiển thị trạng thái `declined`/`expired`/`superseded` trong khu
  vực "Đề xuất của bạn" (`public/js/ui.js`). Nguồn: spec.md US3.

**Checkpoint**: User Story 1 + 2 + 3 cùng hoạt động — luồng tự động hoàn chỉnh từ đầu đến cuối,
không cần nhân viên can thiệp ở bước chuyển tiếp.

---

## Phase 6: User Story 4 - Nhân viên theo dõi hoạt động của danh sách chờ (Priority: P3)

**Goal**: Nhân viên xem được ai đang chờ và lịch sử đề xuất, không cần phía bệnh nhân làm gì.

**Independent Test**: Tạo vài lượt đăng ký chờ + một đề xuất đang mở (dữ liệu có sẵn từ US1/US2),
đăng nhập staff, gọi hai endpoint đọc, xác nhận dữ liệu hiển thị đúng — không cần hành động nào từ
bệnh nhân trong lúc xem.

### Tests for User Story 4

- [X] T035 [US4] Test AC1 (spec.md US4 Scenario 1, FR-021): `GET /api/waitlist` (staff) →
  `200`, danh sách đúng bệnh nhân/chuyên khoa/bác sĩ-nếu-có/mức ưu tiên/`createdAt`, sắp theo
  đúng thứ tự xếp hạng (`priority` rồi `createdAt`, giống FR-007). File:
  `tests/waitlist-staff-view.test.js` (tạo file mới).
- [X] T036 [US4] Test AC2 (spec.md US4 Scenario 2, FR-020): sau khi một offer `accepted` (dựng
  lại luồng US2), `GET /api/offers?slotId=` (staff) → thấy đúng bản ghi `accepted` kèm
  `patientName`. File: `tests/waitlist-staff-view.test.js`.
- [X] T037 [US4] Test AC3 (spec.md US4 Scenario 3, FR-020): sau khi toàn bộ danh sách chờ của một
  slot đã `declined`/`expired` hết (dựng lại luồng US3), `GET /api/offers?slotId=` (staff) →
  thấy đủ các bản ghi `declined`/`expired` cho slot đó, không có `pending` nào còn mở. File:
  `tests/waitlist-staff-view.test.js`.

### Implementation for User Story 4

- [X] T038 [US4] Trong `src/repositories/waitlistRepository.js`, thêm `listWaiting({
  specializationId })` — `where status = 'waiting'` (+ lọc `specializationId` nếu có), sắp
  `priority` rồi `created_at`. Trong `src/services/waitlistService.js`, thêm
  `listWaiting({specializationId})` gọi thẳng repository (không thêm luật nghiệp vụ mới). Nguồn:
  FR-021.
- [X] T039 [US4] Trong `src/repositories/offerRepository.js`, thêm `listForStaff({ slotId,
  status })` — join `patients` lấy `patientName`/`patientPhone` (cùng kiểu
  `appointmentRepository.appointmentSelect`), lọc tùy chọn theo `slotId`/`status`, sắp
  `created_at` giảm dần. Nguồn: FR-020.
- [X] T040 [US4] Trong `src/routes/waitlist.routes.js`, thêm `GET /api/waitlist` (`demoAuth`,
  `requireRole("staff")`) → `waitlistService.listWaiting({specializationId:
  req.query.specializationId})`. Trong `src/routes/offers.routes.js`, thêm `GET /api/offers`
  (`demoAuth`, `requireRole("staff")`) → `offerRepository.listForStaff({slotId: req.query.slotId,
  status: req.query.status})`. Nguồn: `contracts/waitlist-api.md`, `contracts/offers-api.md`.
- [X] T041 [US4] UI: thêm màn hình/khu vực "Danh sách chờ & Đề xuất" cho staff
  (`public/index.html`, `public/js/main.js`, `public/js/ui.js`) — bảng `GET /api/waitlist` và
  bảng hoạt động `GET /api/offers`, không cần polling (tải khi mở màn hình, có nút làm mới).
  Nguồn: spec.md US4.

**Checkpoint**: Toàn bộ 4 user story hoạt động độc lập và cùng nhau.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Xác nhận không phá hành vi cũ và tính năng mới khớp `quickstart.md`.

- [X] T042 [P] Chạy `npm run lint`, sửa mọi lỗi phát sinh từ các file mới ở trên (ESLint config
  hiện có, không thêm rule mới).
- [X] T043 Chạy `npm test` (gồm `tests/api.test.js` cũ **không sửa** + 4 file test mới:
  `waitlist-entries.test.js`, `offer-matching.test.js`, `offer-decline-expiry.test.js`,
  `waitlist-staff-view.test.js`) — xác nhận toàn bộ xanh. Nguồn: SC-005, Nguyên tắc I.
- [X] T044 Thực hiện tuần tự 5 kịch bản trong `quickstart.md` (§1 happy path, §2 danh sách chờ
  trống, §3 tất cả từ chối + hết hạn, §4 xung đột lịch, §5 hai người cùng nhận) trên `docker
  compose up` thật — xác nhận khớp SC-001…SC-007.

---

## Phase 8: Convergence (bổ sung sau `/speckit-converge`, Bước 24)

**Purpose**: Phần còn thiếu khi so code với spec/plan/tasks. Phát hiện lúc implement: T012 (phần
bệnh nhân rời danh sách chờ trên giao diện) chưa làm được vì contract hiện chưa có endpoint để
bệnh nhân xem lượt đăng ký của chính mình (`GET /api/waitlist` chỉ staff). Theo Nguyên tắc VII,
sửa tài liệu trước.

- [X] T045 [US1] Tài liệu trước: thêm `GET /api/my-waitlist` (patient, chỉ lượt đăng ký của chính
  mình, `status = 'waiting'`) vào `contracts/waitlist-api.md` và một câu vào FR-004 của `spec.md`
  ("bệnh nhân xem được các lượt đăng ký chờ của mình để rời"). Không thêm business rule mới.
- [X] T046 [US1] Sau T045: `waitlistRepository.listByPatient(patientId)`, `waitlistService.listMine`,
  route `GET /api/my-waitlist` trong `src/routes/waitlist.routes.js`; UI khu vực "Danh sách chờ của
  tôi" kèm nút "Rời danh sách chờ" gọi `DELETE /api/waitlist/:id` (`public/js/views/waitlist.js`,
  `public/index.html`); test AC-1.3 qua endpoint mới (`tests/waitlist.test.js`). Hoàn tất phần còn lại của T012.
- [X] T047 [US2] Test hook không đổi response khi Offer Engine lỗi (Nguyên tắc I, T021/T022): ép
  `offerService.triggerForSlot` ném lỗi, xác nhận `POST /appointments/:id/cancel` vẫn `200` với cùng
  body. File: `tests/waitlist.test.js`.
- [X] T048 Chạy T044 bằng script trên server thật (`node server.js`, Docker không khả dụng trên máy
  này): quickstart §1–§3, §5 + kiểm tra file tĩnh/giao diện đều PASS. Chưa mở trình duyệt thật.

## Phase 9: Xử lý finding audit Day 4

- [X] T049 [US2] Test + code FR-008 lúc accept (US2 Scenario 7, lỗ hổng b4): `offerRepository.hasClashingAppointment`; `acceptOffer` đánh dấu `superseded`, trả `409 "Bạn đã có lịch hẹn trùng giờ"`, rồi chuyển người kế. File: `src/services/offerService.js`, `tests/waitlist.test.js`.
- [X] T050 [US2] Hook `PUT /slots/:id` chỉ chạy khi slot chuyển `booked → available` (FR-006). File: `src/routes/doctors.routes.js`; test trong `tests/waitlist.test.js`.
- [X] T051 [US2] Test hook mở lại slot không đổi response khi Offer Engine lỗi (Nguyên tắc I).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: không phụ thuộc gì — chạy ngay.
- **Foundational (Phase 2)**: phụ thuộc Setup; **chặn** mọi user story.
- **US1 (Phase 3)**: phụ thuộc Foundational. Không phụ thuộc US2/US3/US4.
- **US2 (Phase 4)**: phụ thuộc Foundational. **Phụ thuộc dữ liệu từ US1** để có ứng viên thật khi
  test đầu-cuối (test AC của US2 tự tạo waitlist entry trực tiếp qua repository nếu cần kiểm thử
  tách biệt khỏi US1, nhưng về chức năng, US2 vô dụng nếu không có US1).
- **US3 (Phase 5)**: phụ thuộc US2 đã tồn tại (phải có offer `pending` thì mới có gì để từ chối/hết
  hạn) — đúng như `spec.md` nêu rõ ("Phụ thuộc vào User Story 2 đã tồn tại").
- **US4 (Phase 6)**: phụ thuộc Foundational cho việc đọc `waitlist_entries`; phần xem hoạt động đề
  xuất (AC2/AC3) cần dữ liệu từ US2/US3 để có gì mà xem, nhưng *code* của US4 không gọi vào
  `offerService`/`waitlistService` theo chiều ngược lại — chỉ đọc qua repository của chính nó.
- **Polish (Phase 7)**: phụ thuộc toàn bộ US1–US4.

### Song song giữa các story

Vì US2 cần US1 có dữ liệu thật và US3 cần US2 tồn tại, thứ tự **khuyến nghị làm tuần tự**
US1 → US2 → US3 → US4 cho một người/một agent. Nếu nhiều người làm song song: US1 và US4's phần
UI/đọc có thể làm song song với US2 miễn là thống nhất trước hình dạng response ở
`contracts/*.md` (đã cố định); US3 nên chờ US2 xong phần `offerService.triggerForSlot` (T020) vì
`declineOffer`/sweeper đều gọi lại hàm đó.

### Parallel Opportunities

- T001 (Setup) không phụ thuộc gì, có thể làm cùng lúc với bất kỳ việc đọc tài liệu khác.
- T003 và T004 (Foundational) là hai file khác nhau, không phụ thuộc nhau → `[P]`.
- T042 (lint, Polish) không phụ thuộc T043/T044 về nội dung, chỉ cần code đã tồn tại → `[P]`.
- Các task test trong cùng một story phần lớn ghi vào **cùng một file test** (ví dụ
  `tests/offer-matching.test.js` cho cả T013–T019) nên được làm **tuần tự trong cùng file**, dù
  không có phụ thuộc logic giữa chúng — tránh xung đột khi chỉnh sửa đồng thời.

---

## Parallel Example: Foundational

```bash
# Hai file repository độc lập, không phụ thuộc nhau:
Task: "Tạo src/repositories/waitlistRepository.js (T003)"
Task: "Tạo src/repositories/offerRepository.js (T004)"
```

---

## Implementation Strategy

### MVP đầu tiên (US1 + US2)

1. Hoàn thành Phase 1 (Setup) + Phase 2 (Foundational).
2. Hoàn thành Phase 3 (US1) — có thể demo: nhân viên thêm bệnh nhân vào danh sách chờ.
3. Hoàn thành Phase 4 (US2) — **đây là MVP thật của tính năng**: slot trống tự lấp qua danh sách
   chờ, không cần nhân viên gọi điện. Dừng và xác nhận bằng `quickstart.md` §1 trước khi tiếp.
4. Triển khai/demo nếu cần dừng ở đây — giá trị cốt lõi đã có.

### Giao hàng tăng dần

1. Setup + Foundational → nền sẵn sàng.
2. + US1 → nhân viên quản lý được danh sách chờ (chưa tự động gì).
3. + US2 → **MVP**: tự động lấp slot, nhận đề xuất, đồng ý được. Demo được ở đây.
4. + US3 → luồng "linh hoạt" đầy đủ: từ chối/hết hạn tự chuyển tiếp, không treo slot.
5. + US4 → nhân viên có cái nhìn vận hành, không còn phải hỏi lại qua điện thoại.
6. Polish → xác nhận hồi quy + quickstart đầy đủ.

### Lưu ý khi thực thi

- `[P]` task = file khác nhau, không phụ thuộc — không đồng nghĩa "không quan trọng thứ tự đọc
  hiểu", chỉ là an toàn khi chỉnh đồng thời.
- Có tests requested rõ: viết test trước, xác nhận test **FAIL** (vì chưa có implementation),
  rồi mới làm task implementation tương ứng trong cùng story.
- Commit sau mỗi task hoặc mỗi nhóm nhỏ hợp lý.
- Dừng ở mỗi Checkpoint để xác nhận story đó chạy độc lập được bằng đúng "Independent Test" đã
  nêu, trước khi sang story kế tiếp.

# Tasks: Giữ chỗ tạm thời và tự động hết hạn (`002-booking-reservation-expiration`)

**Input**: Design documents from `/specs/002-booking-reservation-expiration/`
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/reservations-api.md](./contracts/reservations-api.md), [quickstart.md](./quickstart.md)

**Tests**: Bắt buộc có task test cho **từng** Acceptance Criteria (`US1.AS1` → `US4.AS3`), bảo vệ hợp đồng cũ (`CHK014`, `CHK015`) và **test đồng thời** (`US3.AS1` → `US3.AS4`) theo Nguyên tắc VIII của `constitution.md` v1.2.0.

**Organization**: Chia theo từng User Story (`US1` → `US4`) để mỗi story có thể phát triển và kiểm thử độc lập.

---

## Phase 1: Setup (Cấu hình môi trường)

**Purpose**: Chuẩn bị biến môi trường cấu hình theo `quickstart.md` §1 và `research.md` §4.

- [x] T001 [P] Thêm biến cấu hình mặc định (`RESERVATION_TTL_SECONDS=300`, `RESERVATION_MIN_LEAD_MINUTES=30`, `RESERVATION_SWEEP_INTERVAL_MS=30000`, `APP_TIMEZONE=Asia/Ho_Chi_Minh`) vào `.env.example` và `docker-compose.yml`
- [x] T002 [P] Khởi tạo khung test tích hợp `tests/reservation.test.js` dùng lại `tests/helpers/harness.js` (hỗ trợ cấu hình `RESERVATION_TTL_SECONDS` ngắn để kiểm thử hết hạn)

---

## Phase 2: Foundational (Nền tảng DB & Bảo vệ hợp đồng cũ — Bắt buộc trước mọi US)

**Purpose**: Tạo bảng `reservations` + 3 index và đặt các guard nền tảng bảo vệ dữ liệu trước khi các User Story chạy.

**⚠️ CRITICAL**: Không bắt đầu bất kỳ User Story nào trước khi hoàn thành Phase 2.

- [x] T003 Thêm bảng `reservations` (`id`, `slot_id`, `patient_id`, `status`, `created_at`, `expires_at`, `appointment_id`) và 3 index (`one_active_reservation_per_slot`, `one_active_reservation_per_patient`, `idx_reservations_active_expires`) vào `src/db/migrate.js`
- [x] T004 Tạo nền tảng `src/repositories/reservationRepository.js` với truy vấn `reservationSelect`, `findActiveByPatient`, `findActiveBySlot`, `expireStaleForSlotOrPatient(client, slotId, patientId)` dùng điều kiện `status = 'active' AND expires_at > now()` (`REV-02`)
- [x] T005 [P] Cập nhật `src/repositories/slotRepository.js` (`listAvailable`, `listAvailableByDoctor`) và `src/repositories/doctorRepository.js` (`searchDoctors` đếm `availableSlots`) loại trừ slot có `reservation` hiệu lực `status = 'active' AND expires_at > now()` (không trừ `pending offer` theo `ERR-04`)
- [x] T006 [P] Cập nhật `src/services/appointmentService.js` (`bookAppointment`) chặn `409` `"Khung giờ đang được giữ chỗ, vui lòng xác nhận qua giữ chỗ hiện có"` cho mọi trường hợp slot có `reservation` hiệu lực (kể cả chủ giữ chỗ, `CHK014`, `REV-02`)
- [x] T007 [P] Cập nhật `src/services/offerService.js` (`triggerForSlot` bỏ qua nếu slot có `reservation` hiệu lực theo `REV-01`; `acceptOffer` đánh dấu `superseded` + `409` nếu slot có `reservation` hiệu lực của người khác theo `REV-02`)

**Checkpoint**: Migration chạy sạch, các guard nền tảng bảo vệ `FR-002` và hợp đồng 24 endpoint cũ vẫn xanh.

---

## Phase 3: User Story 1 - Bệnh nhân giữ chỗ tạm thời và xác nhận đặt lịch (Priority: P1) 🎯 MVP

**Goal**: Bệnh nhân giữ chỗ slot trống (5 phút, không gia hạn), xem thẻ đếm ngược Bước 2, xác nhận đặt lịch (`in_person`/`online`) hoặc tự hủy ngay lập tức.

**Independent Test**: Bệnh nhân đăng nhập, giữ chỗ slot trống, tải lại trang vẫn thấy giữ chỗ, rồi xác nhận đặt lịch thành công (hoặc tự hủy để slot trống lại ngay).

### Tests for User Story 1 ⚠️ (Viết trước khi hoàn thiện code — 1 test cho mỗi AC)

- [x] T008 [P] [US1] Test `[US1.AS1]` tạo giữ chỗ thành công `201` (trả `expiresAt`, `secondsLeft`, tên/SĐT bệnh nhân) và ẩn slot khỏi `GET /api/doctors/:id/slots` + giảm `availableSlots` trong `tests/reservation.test.js`
- [x] T009 [P] [US1] Test `[US1.AS2]` xác nhận giữ chỗ thành công `201` (`type: in_person | online`) tạo lịch `booked`, đổi `slots.status='booked'`, `reservations.status='converted'` trong `tests/reservation.test.js`
- [x] T010 [P] [US1] Test `[US1.AS3]` tự hủy giữ chỗ `DELETE /api/reservations/:id` (`200`, `cancelled`) giải phóng slot trống lại ngay lập tức trong `tests/reservation.test.js`
- [x] T011 [P] [US1] Test `[US1.AS4]` idempotent khi gửi lại `POST /api/reservations` cho cùng slot đang giữ (`200`, giữ nguyên `id` và `expiresAt`) trong `tests/reservation.test.js`
- [x] T012 [P] [US1] Test `[US1.AS5]` & `[US1.AS6]` gửi `type` sai khi confirm (`400`, giữ chỗ vẫn `active` và giữ nguyên `expiresAt`) và idempotent confirm lần 2 (`200`, không tạo lịch thứ 2) trong `tests/reservation.test.js`
- [x] T013 [P] [US1] Test `[US1.AS7]` giữ slot thứ 2 tuần tự (`409` kèm thông tin slot đang giữ), giữ slot đã đặt/không tồn tại (`409`/`404`), staff gọi giữ chỗ (`403`), và thứ tự validate 7 bước (`REV-03`) trong `tests/reservation.test.js`
- [x] T014 [P] [US1] Test `[US1.AS8]` kiểm tra quyền sở hữu `FR-013` ở tầng service: bệnh nhân B cố hủy hoặc xác nhận giữ chỗ của bệnh nhân A ⇒ `403` `"Không đủ quyền"` trong `tests/reservation.test.js`
- [x] T015 [P] [US1] Test `[CHK014]` bảo vệ `POST /api/appointments` cũ: (a) slot không có reservation → 201 bình thường; (b) slot có reservation người khác → 409; (c) slot có reservation chính người gọi → 409 trong `tests/reservation.test.js`

### Implementation for User Story 1

- [x] T016 [US1] Bổ sung hàm SQL `create`, `findForUpdate`, `markConverted`, `markCancelled` vào `src/repositories/reservationRepository.js` (SQL thuần tham số hóa)
- [x] T017 [US1] Tạo `src/services/reservationService.js` với `createReservation` (thứ tự validate 7 bước `REV-03`, khóa `slots → reservations`), `getMyReservation`, `confirmReservation` (nguyên tử + idempotent + kiểm quyền `403`), `cancelReservation` (kiểm quyền `403`)
- [x] T018 [US1] Tạo `src/routes/reservations.routes.js` cho `POST /api/reservations`, `GET /api/my-reservation`, `POST /api/reservations/:id/confirm`, `DELETE /api/reservations/:id` và gắn vào `server.js`
- [x] T019 [P] [US1] Tạo view `public/js/views/reservation.js` (render thẻ Giữ chỗ Bước 2 với tên/SĐT từ API, đếm ngược `secondsLeft`, pre-fill `#appointmentType` theo `FE-02`, gọi `medbook:reload` khi `409`/`410` theo `REV-04`)
- [x] T020 [US1] Cập nhật `public/index.html`, `public/js/main.js`, `public/js/views/patient.js` (đặt panel Bước 2 nổi bật + tự động cuộn tới theo `FE-01`, nút Bước 1 gọi `POST /api/reservations`)

**Checkpoint**: User Story 1 (MVP) hoạt động độc lập end-to-end và toàn bộ test `T008`–`T015` xanh.

---

## Phase 4: User Story 2 - Tự động hết hạn và giải phóng khung giờ (Priority: P1)

**Goal**: Quá `expires_at` tự động hủy giữ chỗ và giải phóng slot (tức thời 0ms về nghiệp vụ + sweeper `setInterval` 30s), cắt hạn/chặn slot `<= 30 phút` theo `APP_TIMEZONE` (`UTC+7`), bền vững qua restart.

**Independent Test**: Tạo giữ chỗ TTL ngắn (1s), chờ sweeper hoặc gửi request chạm vào sau khi hết hạn, xác nhận slot trống lại và confirm muộn nhận `410`.

### Tests for User Story 2 ⚠️

- [x] T021 [P] [US2] Test `[US2.AS1]` sweeper `sweepExpiredReservations()` tự chuyển giữ chỗ quá hạn thành `expired` và slot xuất hiện lại trong danh sách trống trong `tests/reservation.test.js`
- [x] T022 [P] [US2] Test `[US2.AS2]` lazy expiration: giữ chỗ vừa quá `expires_at` (sweeper chưa chạy) ⇒ `POST /api/reservations/:id/confirm` trả `410` `"Giữ chỗ đã hết hạn"` và không tạo lịch hẹn trong `tests/reservation.test.js`
- [x] T023 [P] [US2] Test `[US2.AS4]` ngưỡng sát giờ khám theo `APP_TIMEZONE` (`UTC+7`): slot còn `<= 30 phút` ⇒ `422`; slot còn `32 phút` (tức `> 30p`, cách ngưỡng `2 phút < 5 phút`) ⇒ cắt `expiresAt` về đúng `startTime - 30 phút` trong `tests/reservation.test.js`
- [x] T024 [P] [US2] Test `[US2.AS5]` bền vững sau khi khởi động lại (`migrateAndSeed()` không reset không ghi đè `reservations`, bản ghi quá hạn được sweep, bản ghi còn hạn giữ nguyên `expiresAt`) trong `tests/reservation.test.js`

### Implementation for User Story 2

- [x] T025 [US2] Cập nhật `src/repositories/reservationRepository.js`: dùng `APP_TIMEZONE` (`Asia/Ho_Chi_Minh`) tính `> 30 phút` & `LEAST(now() + ttl, slotStart - 30m)` trong `create`, và thêm `findAndExpirePending()` (`UPDATE ... WHERE status = 'active' AND expires_at <= now() RETURNING id`)
- [x] T026 [US2] Thêm `sweepExpiredReservations()` vào `src/services/reservationService.js` và gắn `setInterval` (`RESERVATION_SWEEP_INTERVAL_MS`) vào `start()` trong `server.js`
- [x] T027 [US2] Cập nhật `public/js/views/reservation.js` & `public/js/views/patient.js`: khi đồng hồ về `00:00` giữ thông tin `state.expiredReservation` hiển thị trạng thái "Đã hết hạn" + nút **"Giữ chỗ lại"** (`FE-03`), và đánh dấu/làm mờ slot sát giờ `<= 30 phút` (`FE-04`)

**Checkpoint**: User Story 2 hoạt động độc lập, đạt SLA `SC-002` và toàn bộ test `T021`–`T024` xanh.

---

## Phase 5: User Story 3 - Xử lý chính xác các yêu cầu đặt lịch đồng thời (Priority: P1)

**Goal**: Phân xử nhất quán mọi tranh chấp đồng thời (N người giữ 1 slot, 2 tab giữ 2 slot, confirm ↔ expire sát mốc `T`, lazy-expire ↔ người mới giữ, `pending offer` ↔ giữ mới/trùng giờ), tuyệt đối không lỗi `500`.

**Independent Test**: Bắn song song `Promise.all` cho từng cặp tranh chấp và kiểm tra bất biến DB (đúng 1 người thắng, 0 lỗi `5xx`).

### Tests for User Story 3 ⚠️ (Test đồng thời & `FR-014`)

- [x] T028 [P] [US3] Test đồng thời `[US3.AS1]` 10 bệnh nhân khác nhau cùng gửi `POST /api/reservations` vào 1 slot trống ⇒ đúng `1` trả `201`, `9` trả `409`, `0` lỗi `5xx` trong `tests/reservation.test.js`
- [x] T029 [P] [US3] Test đồng thời `[US3.AS2]` 1 bệnh nhân gửi song song `POST /api/reservations` cho 2 slot khác nhau (2 tab) ⇒ đúng `1` trả `201`, `1` trả `409` trong `tests/reservation.test.js`
- [x] T030 [P] [US3] Test đồng thời `[US3.AS3]` confirm (`POST /api/reservations/:id/confirm`) chạy song song với `sweepExpiredReservations()` sát ranh giới `expires_at` ⇒ chỉ 1 kết cục hợp lệ (hoặc `converted` + có lịch, hoặc `expired` + slot trống), không trạng thái lai trong `tests/reservation.test.js`
- [x] T031 [P] [US3] Test đồng thời `[US3.AS4]` giữ chỗ của A vừa quá hạn (sweeper chưa chạy), B gửi `POST /api/reservations` đồng thời với A gửi `confirm` ⇒ B thắng (`201`), A nhận `410` trong `tests/reservation.test.js`
- [x] T032 [P] [US3] Test `[US3.AS5]` & `FR-014`: không chặn giữ chỗ trên slot có `pending offer` (đặt thành công trước thì offer thành `superseded`), chặn giữ chỗ trùng ngày+giờ với lịch hẹn đang hoạt động của chính bệnh nhân (`409`), và `triggerForSlot` bỏ qua slot đang có reservation (`REV-01`) trong `tests/reservation.test.js`

### Implementation for User Story 3

- [x] T033 [US3] Hoàn thiện bắt lỗi unique constraint `23505` trong `src/services/reservationService.js` (`createReservation`) trả đúng `409` tiếng Việt (không lộ thông báo Postgres theo `HT-GAP-06`) và kiểm tra trùng giờ `hasClashingAppointment`

**Checkpoint**: Toàn bộ test đồng thời `T028`–`T032` xanh, bất biến DB luôn đúng.

---

## Phase 6: User Story 4 - Nhân viên theo dõi và điều phối khung giờ đang được giữ (Priority: P2)

**Goal**: Nhân viên xem được slot "Đang được giữ" kèm tên, SĐT, thời gian còn lại trên màn hình lịch làm việc; bị chặn `409` kèm thông báo chuẩn (`CHK015`) khi cố chặn/sửa slot đang giữ; lấp khe hở `HT-GAP-10`.

**Independent Test**: Bệnh nhân giữ 1 slot; staff xem danh sách thấy trạng thái "Đang được giữ" kèm tên/SĐT/thời gian còn lại và bị từ chối `409` khi bấm chặn giờ hoặc sửa giờ.

### Tests for User Story 4 ⚠️

- [x] T034 [P] [US4] Test `[US4.AS1]` `GET /api/reservations` (staff `200`, patient `403`) và `GET /api/slots` trả về `activeReservation` (tên, SĐT, `secondsLeft`) cho slot đang giữ trong `tests/reservation.test.js`
- [x] T035 [P] [US4] Test `[US4.AS2]` & `[CHK015]` `PUT /api/slots/:id` trên slot đang có `reservation` hiệu lực ⇒ `409` đúng nguyên văn `"Khung giờ đang được bệnh nhân giữ chỗ, vui lòng liên hệ bệnh nhân hủy giữ chỗ trước hoặc chờ giữ chỗ hết hạn"`; trên slot có reservation đã hết hạn (`expires_at <= now()`) ⇒ cho phép cập nhật (`REV-02`) trong `tests/reservation.test.js`
- [x] T036 [P] [US4] Test `[US4.AS3]` mở lại slot đang có lịch hẹn hoạt động trong transaction (`PUT /api/slots/:id` trả `409`, không lệch `slots.status` theo `HT-GAP-10`) trong `tests/reservation.test.js`

### Implementation for User Story 4

- [x] T037 [US4] Cập nhật `src/repositories/reservationRepository.js` (`listActiveForStaff({ date })`) và thêm route `GET /api/reservations` (staff-only) trong `src/routes/reservations.routes.js`
- [x] T038 [US4] Cập nhật `src/repositories/slotRepository.js` (`listAllUpcoming` bổ sung `activeReservation` bằng `LEFT JOIN` với `status = 'active' AND expires_at > now()`)
- [x] T039 [US4] Cập nhật `src/services/slotService.js` (`updateSlot`): bọc toàn bộ trong transaction + `slotRepository.findForUpdate` (lấp `HT-GAP-10`), chặn `409` đúng câu thông báo `CHK015` nếu có `reservation` hiệu lực (`REV-02`), giữ nguyên chặn `409` nếu có lịch hẹn hoạt động
- [x] T040 [US4] Cập nhật `public/js/views/staff.js` & `public/js/ui.js`: `availableSlotMetric` lọc `slot.status === "available" && !slot.activeReservation` (`FE-05`), hiển thị chip `"Đang được giữ"` + tên, SĐT, đếm ngược và toast `409` khi bấm "Chặn giờ"

**Checkpoint**: User Story 4 hoàn tất, toàn bộ test `T034`–`T036` xanh.

---

## Phase 7: Polish, E2E & Gate Kiểm thử (Cross-Cutting)

**Purpose**: Đảm bảo tuân thủ toàn bộ 3 Hard Gate trong `constitution.md` v1.2.0 (`lint`, `test:trace`, `test`, `test:e2e`).

- [x] T041 [P] Cập nhật/bổ sung test E2E luồng đặt lịch 2 bước trong `tests/e2e/patient.spec.js` (`FE-06`) và kiểm tra luồng staff trên slot đang giữ trong `tests/e2e/staff.spec.js`
- [ ] T042 Chạy đầy đủ các cổng kiểm chứng theo `quickstart.md` §2 & Constitution Gate 2: `npm run lint` *(chờ `npm ci`)*, `npm run test:trace` (**✅ 54/54 AC, 16/16 BR**), `npm test` (**✅ 174/174 pass** gồm 14 gốc + 107 regression + 33 waitlist + 20 `reservation.test.js`), và `npm run test:e2e` *(chờ `npm ci` + Playwright)*
- [x] T043 [P] Cập nhật `context/features/002-booking-reservation-expiration/00-work-log.md` sau khi hoàn thành bóc tách/triển khai

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** → **Phase 2 (Foundational)** → Các User Story (`US1` → `US2` → `US3` → `US4`) có thể làm tuần tự theo ưu tiên P1 → P2 hoặc song song sau Phase 2 (trừ `US3` dùng lại service từ `US1`/`US2`).
- Trong từng User Story: **Tests trước → Repository → Service → Route → UI**.
- **MVP Scope:** Hoàn thành Phase 1 + Phase 2 + Phase 3 (`US1`) đã có thể demo luồng giữ chỗ 2 bước & bảo vệ hợp đồng cũ.

### Parallel Opportunities

- Phase 2: `T005`, `T006`, `T007` chạm các file service/repository khác nhau ⇒ chạy song song được.
- Trong mỗi Story: toàn bộ các task viết test (`T008`–`T015`, `T021`–`T024`, `T028`–`T032`, `T034`–`T036`) có thể viết song song trước khi code service/route.

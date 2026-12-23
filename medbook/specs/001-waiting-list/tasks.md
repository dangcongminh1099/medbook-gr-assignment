# Tasks: Quản lý linh hoạt danh sách chờ (`001-waiting-list`)

**Input**: `specs/001-waiting-list/spec.md`, `plan.md`, `data-model.md`  
**Compliance**: `medbook/.specify/memory/constitution.md` (Version 1.0.0)

---

## Phase 1: Database & Configuration

- [ ] **T001** Cập nhật `medbook/src/db/migrate.js` để tạo bảng `waiting_list_entries`, `waiting_list_offers` (idempotent `IF NOT EXISTS`) và 2 chỉ mục duy nhất `one_active_waiting_per_patient_day`, `one_pending_offer_per_slot` (`BR-WL-02`, `BR-WL-05`).
- [ ] **T002** [P] Bổ sung cấu hình mặc định `CUTOFF_MINUTES` (mặc định `60`) và `OFFER_TIMEOUT_MINUTES` (mặc định `15`) từ biến môi trường (`.env.example` / config).

---

## Phase 2: Backend — Repository & Service (`Route → Service → Repository`)

- [ ] **T003** Tạo `medbook/src/repositories/waitingListRepository.js` với các câu SQL thuần tham số hóa (`$1, $2, …`): CRUD `waiting_list_entries`, CRUD `waiting_list_offers`, khóa dòng `FOR UPDATE` trên `slots`, và truy vấn chọn ứng viên theo `priority` + `created_at ASC` (loại trừ xung đột giờ khám `BR-WL-10`).
- [ ] **T004** [US1] Hiện thực trong `medbook/src/services/waitingListService.js`: `registerWaitingList` (validate ngày `>= hôm nay`, bắt lỗi `23505` tiếng Việt) và `cancelWaitingList` (kiểm tra quyền sở hữu `entry.patient_id === user.id`).
- [ ] **T005** [US2] Hiện thực `triggerOfferForSlot(slotId)` trong `medbook/src/services/waitingListService.js`: transaction `FOR UPDATE`, kiểm tra `CUTOFF_MINUTES`, chuyển `slots.status = 'offered'`, tạo offer với `expires_at`.
- [ ] **T006** [US3] Hiện thực `respondToOffer(user, offerId, action)` và `processExpiredOffers()` trong `medbook/src/services/waitingListService.js`: kiểm tra quyền sở hữu, `accept` (kiểm tra lại xung đột giờ, tạo lịch hẹn, đóng entry, cập nhật slot `booked`), `reject`/hết hạn (chuyển tiếp tối đa 5 lần, hết thì trả slot về `available`).
- [ ] **T007** [US4] Hiện thực nghiệp vụ Staff trong `medbook/src/services/waitingListService.js`: `listAllWaitingList`, `updatePriority`, `assignEntryToSlot`, `cancelOffer` (kiểm tra role Staff).

---

## Phase 3: Backend — Routes & Tích hợp hệ thống

- [ ] **T008** Tạo `medbook/src/routes/waitingList.routes.js` (chỉ nhận/trả HTTP, dùng `demoAuth` + `requireRole`) cho các endpoint mới của Patient và Staff.
- [ ] **T009** Gắn `waitingList.routes.js` và `setInterval(() => processExpiredOffers(), 30000)` vào `medbook/server.js`.
- [ ] **T010** Tích hợp gọi `triggerOfferForSlot(slotId)` khi hủy lịch trong `medbook/src/services/appointmentService.js` và khi mở slot mới trong `medbook/src/services/slotService.js` (giữ nguyên hợp đồng 16 endpoint cũ).

---

## Phase 4: Frontend UI/UX (`medbook/public/`)

- [ ] **T011** [US5] Cập nhật `medbook/public/js/api.js` thêm các hàm gọi API danh sách chờ (Patient & Staff).
- [ ] **T012** [US5] Tạo `medbook/public/js/views/waitingListView.js` tuân thủ 6 UI/UX Rules: Danh sách theo dõi ở trên (`<table>` trong `overflow-x: auto`, thông báo khi trống), Form thao tác ở dưới (`flex-wrap: wrap`, `<select>` load từ API — Zero Raw IDs), disable nút khi gọi API, thông báo tiếng Việt, tự làm mới dữ liệu.
- [ ] **T013** [US5] Tích hợp tab/khu vực Danh sách chờ vào `medbook/public/index.html` và `medbook/public/js/main.js` (tái sử dụng `.panel`, `.btn`, `.controls`, Dark mode).

---

## Phase 5: Testing & Verification

- [ ] **T014** Chạy `node --test tests/api.test.js` xác nhận **14 test cũ vẫn xanh 100%** (Nguyên tắc I).
- [ ] **T015** Tạo `medbook/tests/waitingList.test.js` kiểm thử toàn bộ Acceptance Criteria (`US1` → `US5`, `BR-WL-01` → `BR-WL-12`), kiểm tra quyền sở hữu ở Service, và kiểm thử đồng thời (`Promise.all`) cho `UNIQUE INDEX` và `FOR UPDATE`.

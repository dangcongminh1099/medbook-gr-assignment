# Tasks: Dynamic Appointment Rescheduling & Waiting List Management

**Feature**: `specs/001-waiting-list/`  
**Input**: `spec.md`, `plan.md`, `data-model.md`, `contracts/waiting-list-api.md`, `.specify/memory/constitution.md`

---

## Batch 1: Database Migration & Repositories (Nền tảng dữ liệu)

- [x] **T001** Mở rộng schema DB trong `medbook/src/db/migrate.js`: thêm trạng thái `'reserved'` cho `slots.status`, tạo bảng `waiting_list` và `slot_offers`, tạo partial unique index `one_pending_offer_per_slot` (đảm bảo idempotent khi chạy lại nhiều lần).
- [x] **T002** Tạo `medbook/src/repositories/waitingListRepository.js`: viết SQL thuần tham số hóa (`$1, $2, ...`) cho đăng ký chờ, kiểm tra trùng lặp, kiểm tra trùng lịch `booked`/`confirmed` (`BR-02`), truy vấn ứng viên theo `Priority (High > Medium > Normal) > FIFO (created_at ASC)` loại trừ người đã `rejected`/`expired` trên `slot_id`, cập nhật `status`, `priority`, `timeout_count`.
- [x] **T003** Tạo `medbook/src/repositories/slotOfferRepository.js`: viết SQL thuần tham số hóa cho tạo offer (`expires_at = NOW() + INTERVAL '15 minutes'`), lấy offer `pending` của bệnh nhân, cập nhật `accepted`/`rejected`/`expired`/`overridden`, tìm offer quá hạn.
- [x] **T004** Cập nhật `medbook/src/repositories/slotRepository.js` (chỉ thêm hàm mới, giữ nguyên hàm cũ): bổ sung hàm khóa dòng `SELECT ... FOR UPDATE` phục vụ chuyển trạng thái `slots.status` an toàn trong transaction.

---

## Batch 2: Services, Routes & Timeout Worker (Nghiệp vụ & API)

- [x] **T005** Tạo `medbook/src/services/waitingListService.js`:
  - Đăng ký chờ (`US-01`, `AC-01-01..05`), xem/hủy chờ của chính mình (`US-04`, kiểm tra quyền sở hữu ở Service).
  - Thuật toán matching & tạo offer (`US-10`, `AC-10-01..06`, cut-off $\ge 30$ phút `BR-WL-01`, cảnh báo `< 30` phút `BR-WL-02`).
  - Bệnh nhân `accept` / `reject` offer (`US-03`, `AC-03-01..05`) trong Transaction + `SELECT ... FOR UPDATE`, chuyển tiếp ứng viên kế tiếp khi `reject`.
  - Staff xem danh sách chờ (`US-05`), cập nhật priority (`US-06`), Manual Override (`US-07`, `BR-WL-07`), xem lịch sử offers (`US-08`), xem lịch bệnh nhân theo bác sĩ (`US-09`).
  - Xử lý timeout 15 phút (`US-11`, `AC-03-03`, `AC-03-04` -> `inactive` sau 2 lần).
  - Thông báo lỗi bằng tiếng Việt ngắn gọn, không lộ SQL.
- [x] **T006** Cập nhật `medbook/src/services/appointmentService.js`: sau khi hủy lịch thành công (`BR-08`), kích hoạt quét hàng chờ (nếu slot cách giờ khám $\ge 30$ phút) mà không vi phạm quy tắc service không gọi service.
- [x] **T007** Tạo `medbook/src/routes/waitingList.routes.js` và đăng ký vào `medbook/src/app.js`: triển khai đầy đủ endpoints trong `contracts/waiting-list-api.md` (`/api/waiting-list/...`, `/api/offers/...`, `/api/slots/:id/override`), gắn `demoAuth` và `requireRole`.
- [x] **T008** Tạo `medbook/src/jobs/timeoutWorker.js` và khởi chạy trong `medbook/server.js`: `setInterval` nội bộ Node.js quét và xử lý `slot_offers` quá hạn.

---

## Batch 3: Frontend UI & Automated Testing (Giao diện & Kiểm thử theo AC)

- [x] **T009** Cập nhật `medbook/public/` (Vanilla JS/HTML/CSS): thêm UI đăng ký danh sách chờ (dùng `<select>` dropdown load từ `GET /api/specializations` và `GET /api/doctors`, tự lọc bác sĩ theo chuyên khoa), mục "Lịch chờ của tôi" + banner đề xuất 15 phút cho Patient; thêm màn hình quản lý hàng chờ và nút Manual Override cho Staff.
- [x] **T010** Tạo `medbook/tests/waiting-list.test.js`: viết test bằng `node --test` ánh xạ 1-1 về từng `AC-*` trong `spec.md` (bao gồm `AC-01-01..05`, `AC-10-01..06`, `AC-03-01..05`, kiểm tra quyền sở hữu ở Service, và **kiểm thử đồng thời / concurrency** khi nhiều request cùng accept 1 slot).
- [ ] **T011** Chạy toàn bộ `npm test` (đảm bảo cả **14 regression tests cũ** + test mới đều xanh, xử lý deadlock nếu có mà không xóa/làm yếu test) và `npm run lint`.

# Implementation Plan: Dynamic Appointment Rescheduling & Waiting List Management

**Feature**: `specs/001-waiting-list/spec.md`  
**Constitution**: `.specify/memory/constitution.md` (v1.0.0)  
**Input**: `All-WB/WB-2/Activity 2` (`01-ImpactAnalysis.md`, `02-ArchitectureAlternatives.md`, `04-ArchitectureBlueprint.md`)

---

## 1. Technical Context & Constitution Check

- **Stack cố định:** Node.js 20, Express 4, PostgreSQL 16, `pg` SQL thuần tham số hóa (`$1, $2, ...`), Vanilla JS (`medbook/public/`).
- **Không thêm runtime dependency:** Chỉ dùng `express` và `pg` (Nguyên tắc II).
- **Không phá hợp đồng cũ:** 16 endpoint hiện có và 14 test trong `medbook/tests/api.test.js` phải luôn xanh (Nguyên tắc I).
- **Phân lớp chặt chẽ:** `Route → Service → Repository` (Nguyên tắc III). Service không gọi service khác; kiểm tra quyền sở hữu ở tầng Service.
- **An toàn đồng thời:** Mọi thay đổi `slots.status` nằm trong Transaction + `SELECT ... FOR UPDATE` (Nguyên tắc V).

---

## 2. File-Level Impact & Project Structure (`medbook/`)

### A. Database & Migration (Extend / New)
- **Extend:** `medbook/src/db/init.js` (hoặc migration script idempotent):
  - Mở rộng constraint bảng `slots`: `status IN ('available', 'booked', 'reserved')`.
  - Tạo bảng `waiting_list` và `slot_offers` (kèm partial unique index cho `slot_offers` đang `pending` trên mỗi `slot_id`).

### B. Backend — Repositories (`medbook/src/repositories/`)
- **New:** `waitingListRepository.js` — SQL thuần tham số hóa cho `waiting_list` (insert, kiểm tra trùng lặp, truy vấn ứng viên theo `Priority > FIFO`, loại trừ người đã `rejected`/`expired` trên `slot_id`, cập nhật `status`, `priority`, `timeout_count`).
- **New:** `slotOfferRepository.js` — SQL thuần tham số hóa cho `slot_offers` (tạo offer 15 phút, lấy offer của bệnh nhân, cập nhật `accepted`/`rejected`/`expired`/`overridden`, tìm offer quá hạn).
- **Reuse/Extend:** `slotRepository.js`, `appointmentRepository.js` — giữ nguyên hàm cũ, bổ sung hàm khóa dòng `SELECT ... FOR UPDATE` nếu cần.

### C. Backend — Services (`medbook/src/services/`)
- **New:** `waitingListService.js` — Nghiệp vụ đăng ký chờ (`BR-02` check `booked`/`confirmed`), hủy chờ, Staff xem/cập nhật priority, thuật toán matching & tạo offer, bệnh nhân Accept/Reject (trong Transaction + row lock), Manual Override (`BR-WL-07`), và xử lý Timeout 15 phút.
- **Extend:** `appointmentService.js` — Sau khi hủy lịch thành công (`BR-08`), gọi hook/hàm kích hoạt quét hàng chờ (nếu slot cách giờ khám $\ge 30$ phút theo `BR-WL-01`). *(Lưu ý: tách helper dùng chung hoặc gọi trực tiếp repository để không vi phạm quy tắc service không gọi service nếu cần).*

### D. Backend — Routes & Background Worker (`medbook/src/routes/`, `medbook/src/jobs/`)
- **New:** `medbook/src/routes/waitingList.routes.js` — Định nghĩa các endpoint `/api/waiting-list/...` và `/api/offers/...`, gắn `demoAuth` và `requireRole`.
- **Extend:** `medbook/src/app.js` (hoặc `server.js`) — Đăng ký `waitingList.routes.js` và khởi chạy `timeoutWorker.js` (`setInterval` nội bộ Node.js quét offer quá hạn).
- **New:** `medbook/src/jobs/timeoutWorker.js` — Worker định kỳ quét `slot_offers` quá hạn (`NOW() > expires_at`).

### E. Frontend (`medbook/public/`) & Tests (`medbook/tests/`)
- **Extend:** `medbook/public/` — Thêm UI đăng ký danh sách chờ, xem "Lịch chờ của tôi" + pop-up/banner đề xuất 15 phút (Patient), và màn hình quản lý hàng chờ + cảnh báo slot sát giờ `< 30` phút + Manual Override (Staff).
- **New:** `medbook/tests/waiting-list.test.js` — Unit/Integration tests ánh xạ 1-1 về các `AC-*` trong `spec.md` (bao gồm concurrency test).

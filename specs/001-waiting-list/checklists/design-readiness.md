# Design & Spec Readiness Checklist: Waiting List Management

**Feature**: `specs/001-waiting-list/`  
**Mục đích**: Rà soát chất lượng Spec & Plan trước khi sinh tasks (`/speckit-tasks`) và lập trình (`/speckit-implement`).

## 1. Tuân thủ Constitution (v1.0.0)
- [x] **CHK-01 (Nguyên tắc I):** Không có thay đổi nào làm biến đổi request/response/mã lỗi của 16 API cũ; 14 test cũ trong `medbook/tests/api.test.js` được giữ nguyên.
- [x] **CHK-02 (Nguyên tắc II):** Không thêm bất kỳ runtime dependency nào ngoài `express` và `pg` trong `medbook/package.json`.
- [x] **CHK-03 (Nguyên tắc III):** Thiết kế tuân thủ `route → service → repository`; service không gọi service khác; kiểm tra quyền sở hữu dữ liệu nằm ở tầng service.
- [x] **CHK-04 (Nguyên tắc IV & V):** Mọi câu SQL dùng tham số (`$1, $2, ...`); mọi thao tác đổi `slots.status` nằm trong Transaction + `SELECT ... FOR UPDATE`; có `one_pending_offer_per_slot` unique index.

## 2. Tính đầy đủ & Nhất quán của Spec & Design
- [x] **CHK-05:** Mọi mục `[CẦN XÁC NHẬN]` trong `spec.md` đã được chốt trong `Clarifications` (độ ưu tiên `any_doctor` và tên endpoint `/api/offers/...`).
- [x] **CHK-06:** Tên endpoint trong `contracts/waiting-list-api.md` (`/api/offers/...`) khớp hoàn toàn với `plan.md` và `spec.md`.
- [x] **CHK-07:** Các điều kiện biên (`AC-01-03` check `booked`/`confirmed`, `AC-10-06` Priority thắng FIFO, `AC-03-02/03` loại trừ `rejected`/`expired` theo `slot_id`, `AC-10-05` cut-off `< 30` phút) đều có thiết kế dữ liệu & API hỗ trợ.
- [x] **CHK-08:** Thông báo lỗi trả về được quy định bằng tiếng Việt ngắn gọn, không lộ SQL hay stack trace.

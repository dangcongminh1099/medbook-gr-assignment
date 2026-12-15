# API Contracts: Waiting List & Offers

> **Nguyên tắc:** Giữ nguyên 100% 16 REST APIs cũ. Chỉ **thêm** các endpoint mới dưới đây. Mọi thông báo lỗi trả về bằng tiếng Việt ngắn gọn, không lộ SQL.

## 1. Patient Endpoints (`role = 'patient'`)

| Method | Endpoint | Mô tả | Mã lỗi chính |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/waiting-list` | Đăng ký vào danh sách chờ (`doctor_id` hoặc `any_doctor`, `specialization_id`, `preferred_date`) | `400` (còn slot trống / thiếu dữ liệu), `409` (trùng lịch `booked`/`confirmed` hoặc trùng đăng ký chờ) |
| `GET` | `/api/waiting-list/my` | Xem danh sách chờ của chính mình | `401` |
| `DELETE` | `/api/waiting-list/:id` | Hủy yêu cầu chờ của chính mình (kiểm tra quyền sở hữu ở Service) | `403` (không phải của mình), `404` |
| `GET` | `/api/offers/my` | Xem các đề xuất slot đang `pending` của chính mình (kèm `expires_at`) | `401` |
| `POST` | `/api/offers/:id/accept` | Đồng ý nhận slot (Transaction + `SELECT ... FOR UPDATE`) | `403`, `409` (hết hạn / đã bị override / không còn `pending`) |
| `POST` | `/api/offers/:id/reject` | Từ chối đề xuất → chuyển tiếp ứng viên kế tiếp | `403`, `409` |

## 2. Staff Endpoints (`role = 'staff'`)

| Method | Endpoint | Mô tả | Mã lỗi chính |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/waiting-list` | Xem danh sách chờ (lọc theo ngày, chuyên khoa, bác sĩ, priority) | `403` |
| `PATCH` | `/api/waiting-list/:id/priority` | Thẩm định & cập nhật mức ưu tiên (`High` / `Medium` / `Normal`) | `400`, `404` |
| `POST` | `/api/slots/:id/override` | Manual Override gán trực tiếp slot cho bệnh nhân cấp cứu (`BR-WL-07`) | `404`, `409` |
| `GET` | `/api/offers` | Xem lịch sử đề xuất slot & trạng thái phản hồi (`US-08`) | `403` |

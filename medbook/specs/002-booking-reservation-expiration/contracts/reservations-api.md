# API Contracts: Giữ chỗ tạm thời và tự động hết hạn (`002-booking-reservation-expiration`)

**Base URL**: `/api` · **Auth**: Header `X-Demo-User-Id` (`demoAuth`) · **Format**: `{ "data": ... }` hoặc `{ "error": "<tiếng Việt>" }`

---

## 1. Endpoint mới (`/api/reservations*`)

### `POST /api/reservations` — **patient** (`201` tạo mới | `200` idempotent)
- **Body:** `{ "slotId": number }`
- **Thứ tự kiểm tra (Validation Precedence):**
  1. Xác thực & vai trò (`401`/`403` qua middleware) + `slotId` hợp lệ (`400`).
  2. Khóa & kiểm tra `slot` tồn tại ⇒ không có `404` `"Không tìm thấy khung giờ"`.
  3. **Idempotent:** chính bệnh nhân đang giữ hiệu lực đúng `slotId` đó (`status = 'active' AND expires_at > now()`) ⇒ trả về `200` với giữ chỗ đang có (không đổi `expiresAt`).
  4. Giới hạn 1 giữ chỗ / bệnh nhân: đang giữ hiệu lực một `slotId` khác ⇒ `409` `"Bạn đang giữ một khung giờ khác"`.
  5. Trạng thái slot: `slot.status !== 'available'` ⇒ `409` `"Khung giờ đã được đặt"`; đang có giữ chỗ hiệu lực của người khác ⇒ `409` `"Khung giờ đang được người khác giữ, vui lòng chọn giờ khác hoặc thử lại sau ít phút"`.
  6. Thời hạn slot: đã qua hoặc còn `<= 30 phút` trước giờ khám (theo `APP_TIMEZONE`) ⇒ `422` `"Khung giờ đã quá thời hạn đặt lịch"`.
  7. Trùng giờ lịch hẹn hoạt động (`booked`/`confirmed`) của chính bệnh nhân ⇒ `409` `"Bạn đã có lịch hẹn trùng giờ"`.
  - Thành công ⇒ `201` `{ data: Reservation }`.

### `GET /api/my-reservation` — **patient** (`200`)
- Trả về giữ chỗ đang hiệu lực (`status = 'active' AND expires_at > now()`) của bệnh nhân hiện tại, hoặc `{ data: null }` nếu không có.

### `POST /api/reservations/:id/confirm` — **patient** (`201` chuyển đổi | `200` idempotent)
- **Body:** `{ "type": "in_person" | "online" }` (bắt buộc đúng 1 trong 2 giá trị; sai ⇒ `400` `"Hình thức khám không hợp lệ"`, giữ nguyên giữ chỗ).
- **Hành vi:**
  - Không tồn tại ⇒ `404` `"Không tìm thấy giữ chỗ"`.
  - Không thuộc `req.user.patientId` ⇒ `403` `"Không đủ quyền"`.
  - Nếu `status === 'converted'` ⇒ trả về `200` với lịch hẹn đã tạo (`appointmentId`).
  - Nếu `status !== 'active'` hoặc `expires_at <= now()` ⇒ chốt `expired` (nếu đang `active`) và trả `410` `"Giữ chỗ đã hết hạn"`.
  - Thành công (trong 1 transaction) ⇒ tạo lịch hẹn `booked`, chuyển slot → `booked`, chuyển giữ chỗ → `converted`, trả `201` `{ data: Appointment }`.

### `DELETE /api/reservations/:id` — **patient** (`200`)
- Không tồn tại ⇒ `404`; khác chủ sở hữu ⇒ `403` `"Không đủ quyền"`; không còn `active` hoặc đã quá hạn ⇒ `409` `"Giữ chỗ không còn hiệu lực"`.
- Thành công ⇒ chuyển `cancelled`, giải phóng khung giờ ngay lập tức, trả `200` `{ data: { id, status: "cancelled" } }`.

### `GET /api/reservations` — **staff** (`200`)
- Danh sách giữ chỗ đang hiệu lực (`status = 'active' AND expires_at > now()`), lọc tùy chọn theo `?date=YYYY-MM-DD`.

---

## 2. Cấu trúc đối tượng `Reservation`

```json
{
  "id": 1,
  "slotId": 3,
  "patientId": 1,
  "patientName": "Nguyễn Minh An",
  "patientPhone": "0901 000 001",
  "doctorId": 1,
  "doctorName": "BS. Phạm Mạnh Hùng",
  "specialization": "Tim mạch",
  "room": "A-201",
  "date": "2026-12-27",
  "startTime": "09:00",
  "endTime": "09:30",
  "status": "active",
  "createdAt": "2026-12-26 16:00",
  "expiresAt": "2026-12-26T09:05:00.000Z",
  "secondsLeft": 300,
  "appointmentId": null
}
```

---

## 3. Ranh giới bảo vệ trên endpoint & luồng hiện có (không phá hợp đồng Nguyên tắc I)

> **Quy tắc chung (`REV-02`):** Mọi guard kiểm tra `reservation` hiệu lực ở bảng dưới PHẢI dùng điều kiện **`status = 'active' AND expires_at > now()`** để không chặn nhầm giữ chỗ vừa hết hạn trước khi sweeper chạy.

| Endpoint / Luồng cũ | Thay đổi bổ sung (chỉ khi có `reservation` hiệu lực) |
| --- | --- |
| `POST /api/appointments` | Trả `409` `{ "error": "Khung giờ đang được giữ chỗ, vui lòng xác nhận qua giữ chỗ hiện có" }` cho **mọi** trường hợp khi slot đang có `reservation` hiệu lực (kể cả khi người gọi chính là chủ giữ chỗ; **không** tự chuyển đổi `reservation → converted`). Khi slot **không** có `reservation` hiệu lực (kể cả quá hạn chưa dọn): giữ nguyên hoàn toàn hành vi cũ (hợp đồng 24 endpoint, Nguyên tắc I; vẫn `superseded` với `pending offer`). |
| `POST /api/offers/:id/accept` | Nếu slot đang có `reservation` hiệu lực của người khác ⇒ đánh dấu offer `superseded` và trả `409` `"Khung giờ đã được đặt"`. |
| `offerService.triggerForSlot` *(nội bộ)* | Sau khi khóa `slots` (`FOR UPDATE`), nếu slot đang có `reservation` hiệu lực (`status = 'active' AND expires_at > now()`) ⇒ bỏ qua (no-op), không tạo `pending offer` (`REV-01`). |
| `PUT /api/slots/:id` | Bọc trong transaction + `FOR UPDATE`; nếu slot đang có `reservation` hiệu lực ⇒ trả `409` `{ "error": "Khung giờ đang được bệnh nhân giữ chỗ, vui lòng liên hệ bệnh nhân hủy giữ chỗ trước hoặc chờ giữ chỗ hết hạn" }`. |
| `GET /api/doctors`, `GET /api/doctors/:id/slots`, `GET /api/slots/available` | Chỉ loại trừ slot đang có `reservation` hiệu lực (không trừ `pending offer`). |
| `GET /api/slots` | Bổ sung trường tùy chọn `activeReservation` (`null` nếu không có). |

# Contract: Đề xuất slot (`appointment_offers`)

**Trạng thái**: Endpoint **mới**, thêm vào — không sửa bất kỳ endpoint nào trong 16 endpoint hiện
có (Nguyên tắc I). Route mới: `src/routes/offers.routes.js`, mount tại `app.use("/api",
offersRoutes)` trong `server.js`.

Quy ước chung giữ nguyên như hệ thống hiện có: thành công `{ "data": … }`, lỗi `{ "error":
"<tiếng Việt>" }`; header `X-Demo-User-Id` bắt buộc. Không có kênh email/SMS — bệnh nhân biết có
đề xuất mới bằng cách tự gọi lại `GET /api/my-offers` (polling trong ứng dụng, theo Clarifications
2026-10-09).

**Hình dạng `offer`** (dùng chung cho mọi route dưới đây):

```json
{
  "id": 10,
  "status": "pending",
  "createdAt": "2026-10-09 10:00",
  "expiresAt": "2026-10-09 10:15",
  "slotId": 7,
  "doctorName": "BS. Hoàng Anh Tuấn",
  "specialization": "Tim mạch",
  "room": "A-204",
  "date": "2026-10-10",
  "startTime": "15:00",
  "endTime": "15:30"
}
```

## `GET /api/my-offers` — **patient**

Danh sách đề xuất của bệnh nhân đang đăng nhập. Đây là endpoint bệnh nhân **polling** để biết có
đề xuất mới hay không (không có push/email/SMS).

**Thành công**: `200`, `{ data: [offer, …] }`, sắp theo `createdAt` giảm dần (mới nhất trước,
cùng quy ước với `GET /api/my-appointments` hiện có). Bao gồm cả đề xuất đã kết thúc
(`accepted`/`declined`/`expired`/`superseded`), không chỉ `pending` — để bệnh nhân thấy được kết
quả gần nhất (FR-019); giao diện phía client tự lọc nếu chỉ muốn hiện đề xuất đang chờ phản hồi.

## `POST /api/offers/:id/accept` — **patient** (chỉ đề xuất của chính mình)

Đồng ý một đề xuất đang `pending`. Nếu slot vẫn `available`, tạo lịch hẹn mới (`type: "in_person"`,
theo quy ước HT-BR-06 áp dụng cho luồng không có input `type`) và đổi slot sang `booked` — tái sử
dụng đúng cơ chế khóa dòng + cập nhật có điều kiện mà `POST /api/appointments` hiện có đang dùng,
không phải một luồng đặt lịch khác.

**Thành công**: `201`, `{ data: appointment }` — **cùng hình dạng** lịch hẹn đã mô tả ở
`context/boi-canh-chung/05-api.md` §2 ("Lịch hẹn"), để giao diện có thể dùng lại nguyên component
hiển thị lịch hẹn hiện có.

**Lỗi**:

| HTTP | Khi nào | Thông báo |
| :---: | --- | --- |
| 404 | Không tìm thấy đề xuất | `Không tìm thấy đề xuất` |
| 403 | Đề xuất không thuộc bệnh nhân đang gọi | `Không đủ quyền` |
| 409 | Đề xuất không còn `pending`, hoặc đã quá `expiresAt` (`OF-BR-04`) | `Đề xuất đã hết hạn hoặc không còn hiệu lực` |
| 409 | Slot không còn `available` tại thời điểm xử lý (một luồng khác đã lấy — FR-013) | `Khung giờ đã được đặt` *(dùng lại đúng thông báo của `HT-BR-05` cho cùng tình huống mất slot, để nhất quán)* |

*Hai yêu cầu "đồng ý" gần như đồng thời cho cùng một đề xuất (FR-018): đúng một request nhận
`201`, request còn lại nhận `409 Đề xuất đã hết hạn hoặc không còn hiệu lực` — nhờ khóa dòng trên
bản ghi `appointment_offers` trong transaction xử lý.*

## `POST /api/offers/:id/decline` — **patient** (chỉ đề xuất của chính mình)

Từ chối một đề xuất đang `pending`. Sau khi ghi nhận từ chối, hệ thống tự động chuyển đề xuất sang
ứng viên phù hợp tiếp theo cho đúng slot đó (FR-013) — không có nội dung nào trong response phản
ánh việc này; bệnh nhân kế tiếp (nếu có) sẽ tự thấy đề xuất mới khi gọi `GET /api/my-offers`.

**Thành công**: `200`, `{ data: { id, status: "declined" } }`.

**Lỗi**: giống `accept` (404/403/409 ở hai dòng đầu); không có lỗi "slot không còn available" vì
từ chối không chạm vào slot.

## `GET /api/offers?slotId=&status=` — **staff**

Xem hoạt động đề xuất (US4 Scenario 2, 3) — phục vụ FR-020/FR-021. `slotId` và `status` đều tùy
chọn (lọc).

**Thành công**: `200`, `{ data: [offer, …] }` kèm thêm `patientName`, `patientPhone` trong mỗi
phần tử (cùng quy ước denormalize đã dùng cho `GET /api/appointments` hiện có), sắp theo
`createdAt` giảm dần.

**Lỗi**: `403` nếu không phải `staff`.

## Bảng tổng hợp

| Method | Đường dẫn | Ai gọi được | Ghi |
| --- | --- | --- | --- |
| GET | `/api/my-offers` | patient | polling, không push |
| POST | `/api/offers/:id/accept` | patient (chỉ của mình) | 201 nếu thành công |
| POST | `/api/offers/:id/decline` | patient (chỉ của mình) | kích hoạt chuyển tiếp ứng viên kế |
| GET | `/api/offers` | staff | lọc theo `slotId`/`status` |

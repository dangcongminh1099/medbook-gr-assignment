# Contract: Danh sách chờ (`waitlist_entries`)

**Trạng thái**: Endpoint **mới**, thêm vào — không sửa bất kỳ endpoint nào trong 16 endpoint hiện
có (Nguyên tắc I). Route mới: `src/routes/waitlist.routes.js`, mount tại `app.use("/api",
waitlistRoutes)` trong `server.js`.

Quy ước chung giữ nguyên như hệ thống hiện có (`context/boi-canh-chung/05-api.md` §1): thành công
`{ "data": … }`, lỗi `{ "error": "<tiếng Việt>" }`; tạo mới `201`, còn lại `200`; header
`X-Demo-User-Id` bắt buộc cho mọi route dưới đây.

## `POST /api/waitlist` — **staff**

Thêm một bệnh nhân vào danh sách chờ.

**Body**:

```json
{ "patientId": 1, "specializationId": 1, "doctorId": 4, "priority": "urgent" }
```

- `patientId`, `specializationId`, `priority` bắt buộc. `doctorId` tùy chọn (bỏ qua hoặc `null` =
  bất kỳ bác sĩ trong chuyên khoa).
- `priority` chỉ nhận `"urgent" | "high" | "normal"`.

**Thành công**: `201`, `{ data: waitlistEntry }` với hình dạng:

```json
{
  "id": 1,
  "patientId": 1,
  "patientName": "Nguyễn Minh An",
  "specializationId": 1,
  "specialization": "Tim mạch",
  "doctorId": 4,
  "doctorName": "BS. Hoàng Anh Tuấn",
  "priority": "urgent",
  "status": "waiting",
  "createdAt": "2026-10-09 10:00"
}
```

**Lỗi**:

| HTTP | Khi nào | Thông báo |
| :---: | --- | --- |
| 400 | Thiếu `patientId`/`specializationId`/`priority` | `Thiếu <tên trường>` |
| 400 | `priority` không thuộc 3 giá trị hợp lệ | `Mức ưu tiên không hợp lệ` |
| 400 | Có `doctorId` nhưng bác sĩ đó không thuộc `specializationId` đã chọn (`WL-BR-02`) | `Bác sĩ không thuộc chuyên khoa đã chọn` |
| 403 | Người gọi không phải `staff` | `Không đủ quyền` |
| 404 | `patientId`, `specializationId`, hoặc `doctorId` không tồn tại | `Không tìm thấy bệnh nhân` / `Không tìm thấy chuyên khoa` / `Không tìm thấy bác sĩ` |
| 409 | Bệnh nhân đã có một lượt đăng ký `waiting` cùng chuyên khoa + cùng lựa chọn bác sĩ (`WL-BR-01`) | `Bệnh nhân đã có trong danh sách chờ cho lựa chọn này` |

## `GET /api/waitlist?specializationId=` — **staff**

Danh sách bệnh nhân đang `waiting`, phục vụ US4 Scenario 1. `specializationId` tùy chọn (lọc).

**Thành công**: `200`, `{ data: [waitlistEntry, …] }`, sắp theo `priority` (urgent → high →
normal) rồi `createdAt` tăng dần — cùng thứ tự dùng để chọn ứng viên (FR-007), để nhân viên nhìn
thấy đúng ai sẽ được đề xuất kế tiếp.

**Lỗi**: `403` nếu không phải `staff`.

## `GET /api/my-waitlist` — **patient**

Bệnh nhân xem các lượt đăng ký `waiting` của chính mình (để biết mã và rời danh sách chờ — FR-004).
Lọc theo `req.user.patientId` ở tầng service/repository, không nhận tham số bệnh nhân từ client.

**Thành công**: `200`, `{ data: [waitlistEntry, …] }`, mới nhất trước. Người gọi không phải bệnh nhân
(không có `patientId`) nhận danh sách rỗng.

## `DELETE /api/waitlist/:id` — **patient** (chỉ lượt đăng ký của chính mình)

Bệnh nhân chủ động rời khỏi danh sách chờ (FR-004). Kiểm tra quyền sở hữu ở tầng service (theo
đúng mô hình `HT-BR-09` hiện có cho hủy lịch — không dựa vào role để xác định đây có phải lượt
đăng ký của người gọi hay không).

**Thành công**: `200`, `{ data: { id, status: "left" } }`.

**Lỗi**:

| HTTP | Khi nào | Thông báo |
| :---: | --- | --- |
| 404 | Không tìm thấy lượt đăng ký | `Không tìm thấy lượt đăng ký chờ` |
| 403 | Lượt đăng ký không thuộc bệnh nhân đang gọi | `Không đủ quyền` |
| 409 | Lượt đăng ký không còn ở trạng thái `waiting` (đã `left` hoặc đã `fulfilled`) | `Lượt đăng ký không còn ở trạng thái chờ` |

## Bảng tổng hợp

| Method | Đường dẫn | Ai gọi được | Ghi |
| --- | --- | --- | --- |
| POST | `/api/waitlist` | staff | 201 |
| GET | `/api/waitlist` | staff | |
| GET | `/api/my-waitlist` | patient (chỉ của mình) | để rời danh sách chờ |
| DELETE | `/api/waitlist/:id` | patient (chỉ của mình) | kiểm quyền trong service |

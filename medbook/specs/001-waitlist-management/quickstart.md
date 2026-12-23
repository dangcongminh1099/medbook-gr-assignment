# Quickstart: Quản lý linh hoạt danh sách chờ

Hướng dẫn xác nhận tính năng chạy đúng đầu-cuối, dùng cùng cách khởi động đã có của dự án
(`README.md` §"Chạy trong 2 phút"). Không có bước build riêng, không có dependency mới cần cài.

## 0. Chuẩn bị

```bash
docker compose up --build
```

Tài khoản demo có sẵn trong `src/db/seed.js` (không cần tạo thêm cho các bước dưới): staff
`mai.staff@medbook.local`, bệnh nhân `an@medbook.local` và `linh@medbook.local` (mật khẩu
`demo123` cho mọi tài khoản). Dùng `X-Demo-User-Id` tương ứng (mã người dùng, không phải mã bệnh
nhân) cho mọi request — lấy từ `GET /api/demo-users`.

## 1. Kịch bản happy path — US1 + US2 (đăng ký, slot trống, đồng ý)

1. **Staff thêm bệnh nhân An vào danh sách chờ** chuyên khoa Tim mạch, không chọn bác sĩ cụ thể,
   ưu tiên `urgent`:
   `POST /api/waitlist` với header staff, body `{"patientId":1,"specializationId":1,"priority":"urgent"}`.
   → Xác nhận `201`, `data.status === "waiting"`.
2. **Một slot Tim mạch đang `booked` trở nên trống** — hủy lịch hẹn đang chiếm slot 7 (bác sĩ
   Tuấn, cùng chuyên khoa Tim mạch): `POST /api/appointments/2/cancel` với header của người sở
   hữu lịch hẹn 2 (bệnh nhân Linh) hoặc staff.
   → Xác nhận response **không đổi** so với hành vi hiện có (lịch hẹn `status: "cancelled"`) —
   đây là điểm chạm vào endpoint cũ, phải xác nhận contract giữ nguyên (Nguyên tắc I).
3. **Kiểm tra An nhận được đề xuất**: `GET /api/my-offers` với header An.
   → Xác nhận có một phần tử `status: "pending"`, `slotId: 7`, `expiresAt` khoảng 15 phút sau
   `createdAt`.
4. **An đồng ý**: `POST /api/offers/:id/accept` với header An (`:id` lấy từ bước 3).
   → Xác nhận `201`, lịch hẹn mới có `patientId` của An, `slotId: 7`, `type: "in_person"`.
5. **Xác nhận slot 7 chuyển `booked`**: `GET /api/slots?date=` (staff) hoặc nhìn giao diện quản lý
   slot — slot 7 phải hiện `status: "booked"`.

## 2. Kịch bản danh sách chờ trống (US2 Scenario 3 / FR-016)

1. Đảm bảo không có lượt đăng ký `waiting` nào cho chuyên khoa của slot sẽ hủy (ví dụ Da liễu —
   không ai đăng ký chờ Da liễu trong seed mặc định).
2. Hủy một lịch hẹn thuộc chuyên khoa đó (hoặc dùng `PUT /api/slots/:id` để mở lại một slot Da
   liễu đang `booked`, nếu có).
3. `GET /api/offers?slotId=<id>` (staff) → xác nhận **không có** bản ghi nào được tạo.
4. `GET /api/slots/available` (bất kỳ ai) → slot đó xuất hiện bình thường, đặt được trực tiếp qua
   `POST /api/appointments` như mọi slot khác — xác nhận tính năng mới không chặn luồng cũ.

## 3. Kịch bản tất cả từ chối + hết hạn (US3 Scenario 1–3 / FR-013, FR-014, FR-016)

1. Thêm **hai** bệnh nhân vào danh sách chờ cùng một chuyên khoa/bác sĩ, ưu tiên khác nhau (để
   thứ tự xác định rõ ràng) — ví dụ An (`urgent`) và Huy (`normal`).
2. Làm slot của bác sĩ đó trống (hủy lịch hoặc mở lại slot).
3. Xác nhận An nhận đề xuất trước (ưu tiên cao hơn): `GET /api/my-offers` (header An).
4. **Từ chối**: `POST /api/offers/:id/decline` (header An).
5. Xác nhận Huy nhận đề xuất ngay sau đó: `GET /api/my-offers` (header Huy) → có `pending` mới
   cho đúng `slotId`.
6. **Không phản hồi** (để hết hạn) — trong môi trường test/dev, gọi trực tiếp hàm sweeper thay vì
   chờ thật 15 phút (xem `offerService.sweepExpiredOffers()` — thiết kế để gọi trực tiếp, không
   chỉ chạy qua `setInterval`, đúng tinh thần "không giữ state trong bộ nhớ" ở `research.md`).
   Sau khi gọi sweeper với `expires_at` đã qua, xác nhận đề xuất của Huy chuyển `expired`.
7. Vì đây là người cuối cùng trong danh sách chờ cho slot đó, xác nhận slot trở lại `available`
   bình thường (`GET /api/slots/available` thấy slot đó) và `GET /api/offers?slotId=` (staff)
   không có đề xuất `pending` nào còn mở.

## 4. Kịch bản xung đột lịch (US2 Scenario 4 / FR-008)

1. Đảm bảo bệnh nhân X đang có một lịch hẹn hoạt động (`booked`/`confirmed`) trùng đúng ngày/giờ
   với một slot Y khác (cùng chuyên khoa X đang chờ).
2. Thêm X vào danh sách chờ cho chuyên khoa đó, ưu tiên cao nhất trong danh sách.
3. Làm slot Y trống.
4. Xác nhận X **không** nhận đề xuất cho slot Y (`GET /api/my-offers` của X không có `pending`
   mới cho `slotId = Y`); nếu còn ứng viên khác phù hợp, họ nhận đề xuất thay.

## 5. Kịch bản hai người cùng nhận (US2 Scenario 5 / FR-018)

1. Tạo một đề xuất `pending` cho bệnh nhân X (theo kịch bản 1).
2. Gửi **hai** request `POST /api/offers/:id/accept` gần như đồng thời (ví dụ hai tab, hoặc hai
   lệnh `curl` chạy song song) với cùng header X.
3. Xác nhận: đúng một response `201` (tạo đúng một lịch hẹn), response còn lại `409 Đề xuất đã hết
   hạn hoặc không còn hiệu lực`. Xác nhận bằng `GET /api/slots/:id`-tương-đương (hoặc
   `GET /api/appointments` staff) rằng slot đó chỉ có **một** lịch hẹn đang hoạt động — đúng bất
   biến `one_active_appointment_per_slot` đã có, không bị tính năng mới phá vỡ.

## 6. Hồi quy — 14 test hiện có vẫn xanh

```bash
npm test
```

Phải chạy sạch, không skip, không sửa file `tests/api.test.js` nào để qua được bước này (Nguyên
tắc I — 14 test cũ luôn xanh). Test cho tính năng mới (waitlist/offers) thuộc phạm vi
`/speckit-tasks` + `/speckit-implement`, không viết ở bước quickstart này.

## Tham khảo

- Chi tiết request/response: [`contracts/waitlist-api.md`](./contracts/waitlist-api.md),
  [`contracts/offers-api.md`](./contracts/offers-api.md).
- Cấu trúc bảng, mã quy tắc nghiệp vụ: [`data-model.md`](./data-model.md).
- Lý do chọn kiến trúc Offer Engine (Phương án B): [`research.md`](./research.md).

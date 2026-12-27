# Quickstart & Validation Guide: `002-booking-reservation-expiration`

## 1. Biến môi trường cấu hình

| Biến | Mặc định | Mô tả |
| --- | --- | --- |
| `RESERVATION_TTL_SECONDS` | `300` (5 phút) | Thời hạn giữ chỗ (giây); đặt `1`–`2` giây trong test hết hạn |
| `RESERVATION_MIN_LEAD_MINUTES` | `30` | Ngưỡng tối thiểu trước giờ khám (phút) |
| `RESERVATION_SWEEP_INTERVAL_MS` | `30000` (30 giây) | Chu kỳ sweeper quét giữ chỗ quá hạn |
| `APP_TIMEZONE` | `Asia/Ho_Chi_Minh` | Múi giờ chuẩn của lịch khám |

## 2. Chạy kiểm tra tự động (sau khi implement)

Đứng tại thư mục `medbook/` và trỏ `DATABASE_URL` vào DB test riêng:

```bash
npm run lint
npm run test:trace
npm test
npm run test:e2e
```

## 3. Kịch bản kiểm chứng thủ công nhanh

1. Đăng nhập tài khoản bệnh nhân (`an@medbook.local` / `demo123`) tại `http://localhost:4300`.
2. Chọn bác sĩ, bấm **"Giữ chỗ"** trên một slot trống → thấy thẻ giữ chỗ hiện đồng hồ đếm ngược từ `05:00`, số giờ trống của bác sĩ giảm 1.
3. Mở tab ẩn danh đăng nhập bệnh nhân khác (`linh@medbook.local`) → không thấy slot đó trong danh sách trống; nhân viên (`mai.staff@medbook.local`) thấy slot ở trạng thái **Đang được giữ** kèm tên/SĐT An và bị chặn nếu thử bấm **Chặn giờ**.
4. Tại tab của An, chọn hình thức khám và bấm **Xác nhận đặt lịch** trước khi hết `05:00` → tạo lịch hẹn `Chờ xác nhận` trong "Lịch của tôi".
5. Thử giữ chỗ slot khác rồi bấm **Hủy giữ chỗ** (hoặc chờ hết TTL) → slot xuất hiện lại ngay trong danh sách trống.

# Implementation Plan: Giữ chỗ tạm thời và tự động hết hạn (`002-booking-reservation-expiration`)

**Branch**: `002-booking-reservation-expiration` | **Date**: 2026-12-26 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-booking-reservation-expiration/spec.md`

## Summary

Tách luồng đặt lịch chủ động trên giao diện thành **2 bước: Giữ chỗ tạm thời (TTL 5 phút, cấu hình được, không gia hạn) → Xác nhận đặt lịch**, kèm cơ chế tự động hết hạn và phân xử đồng thời an toàn. Giải pháp tối ưu từ [research.md](./research.md): tạo bảng `reservations` riêng (giữ nguyên `slots.status` chỉ có `available`/`booked`), kết hợp **Lazy Check (`expires_at > now()`)** tức thời tại mọi điểm đọc/ghi với **Sweeper `setInterval` (30 giây)**, giữ tương thích ngược cho `POST /api/appointments` khi slot không có `reservation` hiệu lực (khi có `reservation` hiệu lực thì trả `409` cho mọi trường hợp, kể cả chủ giữ chỗ), chuẩn hóa múi giờ `APP_TIMEZONE` (`Asia/Ho_Chi_Minh`) cho ngưỡng `> 30 phút`, và bọc `slotService.updateSlot` trong transaction + `FOR UPDATE` để khóa thao tác chặn/sửa slot đang giữ (`FR-012`) đồng thời lấp `HT-GAP-10`.

## Technical Context

**Language/Version**: JavaScript (Node.js 20, CommonJS ở backend; ES module thuần ở frontend)
**Primary Dependencies**: `express` (`^4.19.2`), `pg` (`^8.12.0`) — **không thêm runtime dependency mới** (`devDependencies`: `eslint`, `@playwright/test`)
**Storage**: PostgreSQL 16 (SQL thuần tham số hóa, không ORM; bảng mới `reservations` + 2 partial unique index)
**Testing**: `node --test` + `node:assert` (`tests/api.test.js`, `tests/regression/*.test.js`, `tests/waitlist.test.js`, `tests/reservation.test.js`), Playwright E2E (`tests/e2e/`), `scripts/check-traceability.js`
**Target Platform**: Linux Docker (`node:20-alpine` + `postgres:16-alpine`), cổng `4300`
**Project Type**: Web application (Express API + Vanilla HTML/CSS/JS frontend)
**Performance Goals**: Xử lý giữ chỗ/xác nhận dưới 200ms trong môi trường demo; sweeper giải phóng hiển thị ≤ 60 giây (`SC-002`)
**Constraints**: Không phá 24 endpoint và 154 API + 34 E2E test hiện có; không thêm runtime dependency; mọi kiểm tra quyền sở hữu ở tầng service; lỗi tiếng Việt không lộ SQL
**Scale/Scope**: 1 bảng mới, 1 bộ route/service/repository mới, 1 view frontend mới + cập nhật nhỏ trên `patient.js` / `staff.js`

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Nguyên tắc | Đánh giá Pre-Design & Post-Design | Trạng thái |
| --- | --- | :---: |
| **I. Không phá hợp đồng đang chạy** | Giữ nguyên request/response của 24 endpoint cũ khi không có `reservation` hiệu lực; UI chuyển sang `/api/reservations*`; `POST /api/appointments` giữ nguyên 1 bước cho test cũ, chỉ trả `409` khi slot có `reservation` hiệu lực (ghi nhận tại *Complexity Tracking* bên dưới). Toàn bộ `api.test.js`, `regression/`, `waitlist.test.js`, `e2e/` giữ nguyên và phải xanh. | ✅ PASS (có giải trình) |
| **II. Không thêm dependency runtime** | Chỉ dùng `express`, `pg` và `setInterval` có sẵn của Node.js. | ✅ PASS |
| **III. Kiến trúc phân lớp** | `reservations.routes.js` → `reservationService.js` → `reservationRepository.js` (+ `slotRepository`, `appointmentRepository`). Service không gọi service khác. | ✅ PASS |
| **IV. SQL thuần, tham số hóa** | Toàn bộ truy vấn dùng `$1, $2...`, không ORM, không nối chuỗi đầu vào. | ✅ PASS |
| **V. Đổi trạng thái đồng thời an toàn** | Transaction + `FOR UPDATE` theo thứ tự cố định `slots → reservations → appointments`; `one_active_reservation_per_slot` và `one_active_reservation_per_patient` làm phòng thủ cuối; `updateSlot` được đưa vào transaction. | ✅ PASS |
| **VI. Mã quy tắc & nguồn quyết định** | `RSV-BR-01..15` đã chốt đủ nguồn quyết định trong `spec.md`, không còn `[CẦN XÁC NHẬN]`. | ✅ PASS |
| **VII. Tài liệu trước, code sau** | Đã hoàn tất `spec.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md` trước khi viết code. | ✅ PASS |
| **VIII. Kiểm thử từ AC & đồng thời** | Mọi `SC` / `US` / `FR` (kể cả 403 ownership và tranh chấp 10 luồng đồng thời, sát ranh giới hết hạn) sẽ có test trong `tests/reservation.test.js`. | ✅ PASS |

## Project Structure

### Documentation (this feature)

```text
specs/002-booking-reservation-expiration/
├── spec.md                              # Đặc tả đã chốt (0 NEEDS CLARIFICATION)
├── plan.md                              # File này
├── research.md                          # So sánh phương án & đánh giá trade-off
├── data-model.md                        # Schema bảng reservations & partial unique index
├── quickstart.md                        # Biến môi trường & hướng dẫn kiểm chứng
├── contracts/
│   └── reservations-api.md              # Hợp đồng 5 endpoint mới & guard endpoint cũ
└── checklists/
    └── requirements.md                  # Checklist chất lượng spec (đạt 100%)
```

### Source Code (repository root `medbook/`)

```text
server.js                                # Gắn reservationRoutes + sweeper setInterval
src/
├── db/
│   └── migrate.js                       # Thêm bảng reservations + 3 index
├── repositories/
│   ├── reservationRepository.js         # [MỚI] SQL bảng reservations & lazy-expire
│   ├── slotRepository.js                # [SỬA] Trừ slot có reservation hiệu lực khỏi available
│   ├── doctorRepository.js              # [SỬA] Trừ slot có reservation hiệu lực khỏi availableSlots
│   └── appointmentRepository.js         # (giữ nguyên)
├── services/
│   ├── reservationService.js            # [MỚI] Tạo, xem, hủy, convert, sweep, ownership 403
│   ├── appointmentService.js            # [SỬA] Guard từ chối 409 nếu có reservation hiệu lực
│   ├── offerService.js                  # [SỬA] acceptOffer đánh dấu superseded nếu có reservation
│   └── slotService.js                   # [SỬA] updateSlot bọc transaction + chặn khi có reservation
└── routes/
    └── reservations.routes.js           # [MỚI] 5 endpoint /api/reservations* & /api/my-reservation
public/
├── index.html                           # [SỬA] Thẻ giữ chỗ của tôi + form xác nhận bước 2
└── js/
    ├── main.js                          # [SỬA] Nạp & polling giữ chỗ
    └── views/
        ├── reservation.js               # [MỚI] Đếm ngược, xác nhận bước 2, hủy giữ chỗ
        ├── patient.js                   # [SỬA] Bấm "Giữ chỗ" gọi POST /api/reservations
        └── staff.js                     # [SỬA] Hiển thị trạng thái "Đang được giữ"
tests/
└── reservation.test.js                  # [MỚI] Test tích hợp AC + đồng thời + ownership 403
```

**Structure Decision**: Giữ đúng cấu trúc single-repo hiện có của `medbook/` (`server.js`, `src/`, `public/`, `tests/`) theo mô hình đã dùng ở `001-waitlist-management`.

## Complexity Tracking

| Thay đổi / Sai lệch nhẹ | Lý do cần thiết | Phương án đơn giản hơn đã bị bỏ vì sao |
| --- | --- | --- |
| **Guard `reservation` trên `POST /api/appointments` (Nguyên tắc I):** trả `409` (`"Khung giờ đang được giữ chỗ, vui lòng xác nhận qua giữ chỗ hiện có"`) cho **mọi** trường hợp khi slot đang có `reservation` hiệu lực (kể cả khi người gọi là chủ giữ chỗ); khi slot không có `reservation` hiệu lực thì giữ nguyên 100% hành vi cũ. | Bảo vệ bất biến `FR-002` (một slot tối đa 1 trạng thái chiếm giữ hiệu lực). Chỉ xảy ra ở trạng thái mới (`reservation`), không ảnh hưởng 24 endpoint / bộ test cũ. | (1) **Không guard:** đường cũ cướp được slot đang giữ, phá `FR-002`.<br>(2) **Tự chuyển đổi `reservation → converted`:** thêm nhánh logic trùng lặp, tăng rủi ro đồng thời khi gọi song song với `/api/reservations/:id/confirm`. |

*(Ghi chú kiểm thử bắt buộc cho `POST /api/appointments` trong `tests/reservation.test.js`: **(a)** slot không có reservation → hành vi cũ giữ nguyên; **(b)** slot có reservation của người khác → `409`; **(c)** slot có reservation của chính người gọi → `409`.)*

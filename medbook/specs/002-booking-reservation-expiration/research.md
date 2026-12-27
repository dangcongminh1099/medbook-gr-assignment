# Research & Architecture Options: Giữ chỗ tạm thời và tự động hết hạn (`002-booking-reservation-expiration`)

**Date**: 2026-12-26 | **Spec**: [spec.md](./spec.md) | **Constitution**: `v1.2.0`

Tài liệu này phân tích các phương án thiết kế kỹ thuật cho tính năng `002-booking-reservation-expiration`, đánh giá trade-off theo các ràng buộc của `constitution.md` (`express` + `pg`, không ORM, `route → service → repository`, service không gọi service, SQL thuần tham số hóa, bảo toàn 24 endpoint & toàn bộ test hiện có) và chọn phương án tối ưu nhất.

---

## 1. Trục 1 — Mô hình dữ liệu & Trạng thái khung giờ

| Tiêu chí | Phương án A: Bảng `reservations` riêng, giữ nguyên `slots.status` (`available`/`booked`) | Phương án B: Thêm `'reserved'` vào `slots.status` + bảng `reservations` | Phương án C: Gộp chung vào bảng `appointment_offers` |
| --- | --- | --- | --- |
| **Tuân thủ Nguyên tắc I & dữ liệu cũ** | Không sửa constraint bảng `slots`, không đụng `seed.js` hay test cũ | Phải sửa `CHECK` constraint bảng `slots`; mọi code/test giả định 2 trạng thái đều phải rà lại | Phải sửa cột `waitlist_entry_id NOT NULL` của `appointment_offers`, dễ đụng `waitlist.test.js` |
| **Tính đúng tức thời khi hết hạn (`FR-007`)** | **Luôn đúng 0ms** vì kiểm tra `status = 'active' AND expires_at > now()` | Dễ bị lệch (stale `'reserved'`) nếu sweeper chưa chạy, vẫn phải fallback check `expires_at` | Tương đương A nhưng trộn 2 vòng đời (`declined`/`superseded` vs `cancelled`/`converted`) |
| **Độ phức tạp truy vấn** | Thêm `NOT EXISTS` / `LEFT JOIN` vào query đọc slot trống & đếm slot | Query đọc đơn giản hơn chút nhưng ghi phải đồng bộ 2 bảng ở mọi nhánh | Rối điều kiện lọc giữa `offer` và `reservation` |
| **Bảo vệ đồng thời (Nguyên tắc V)** | Partial unique index trên `reservations(slot_id)` và `reservations(patient_id)` | Phải khóa và giữ đồng bộ cả 2 nơi, dễ phát sinh lệch (`ADR-003`) | Khó tách ràng buộc `1 active reservation` độc lập với `1 pending offer` (Clarify 3) |

- **Decision (Tối ưu nhất):** **Phương án A** — Tạo bảng `reservations` độc lập, giữ nguyên `slots.status` (`available` | `booked`).
- **Rationale:** Đáp ứng tức thời `FR-007` ngay cả khi sweeper chưa kịp quét, giữ sạch 100% schema `slots` và `appointment_offers` hiện hữu, phù hợp với quyết định tách độc lập giữa `reservation` và `pending offer` (`FR-014`).

---

## 2. Trục 2 — Cơ chế tự động hết hạn & Giải phóng

| Tiêu chí | Phương án A: Chỉ Lazy Check (khi có request đọc/ghi) | Phương án B: Hybrid (Lazy Check tức thời + Sweeper `setInterval`) | Phương án C: Job ngoài (`pg_cron` / Redis / BullMQ) |
| --- | --- | --- | --- |
| **Đáp ứng `FR-007` / `SC-002` (<= 60s không cần user)** | ❌ Không đạt nếu không có ai gọi API | ✅ Đạt (chu kỳ 30s ≤ SLA 60s) | ✅ Đạt |
| **Tuân thủ Nguyên tắc II (không thêm dependency)** | ✅ | ✅ Dùng `setInterval` thuần như `server.js:59` | ❌ Vi phạm Nguyên tắc II |
| **An toàn khi chạy nhiều instance (`HT-GAP-25`)** | ✅ | ✅ Dùng `UPDATE ... WHERE status = 'active' AND expires_at <= now()` nguyên tử | Phức tạp hơn về hạ tầng |

- **Decision (Tối ưu nhất):** **Phương án B (Hybrid: Lazy Check + Sweeper `setInterval` 30 giây)**.
- **Rationale:** Kết hợp điều kiện `expires_at > now()` ở mọi truy vấn đọc/ghi (đảm bảo hết hạn có hiệu lực nghiệp vụ 0ms) cùng sweeper định kỳ mỗi `RESERVATION_SWEEP_INTERVAL_MS` (mặc định `30000` ms) trong `server.js` để chốt `status = 'expired'` đúng hạn `SC-002`.

---

## 3. Trục 3 — Giữ tương thích hợp đồng `POST /api/appointments` (Nguyên tắc I)

| Tiêu chí | Phương án A: Giữ `POST /api/appointments` 1 bước (thêm chặn nếu có `reservation` hiệu lực) + Mở `/api/reservations*` | Phương án B: Sửa `POST /api/appointments` bắt buộc phải có `reservationId` |
| --- | --- | --- |
| **Tuân thủ Nguyên tắc I** | ✅ 24 endpoint cũ & toàn bộ 154 test API + 34 E2E cũ giữ nguyên | ❌ Phá vỡ toàn bộ `api.test.js`, `regression/`, `waitlist.test.js` |
| **Trải nghiệm UI mới** | ✅ Giao diện `patient.js` gọi luồng 2 bước (`/api/reservations` → `/confirm`) | ✅ |
| **Tính toàn vẹn `FR-002`, `FR-014`** | ✅ Chặn `POST /api/appointments` khi có `reservation` hiệu lực; vẫn cho đặt đè `pending offer` (`superseded`) | ✅ |

- **Decision (Tối ưu nhất):** **Phương án A**.
- **Rationale:** Bảo toàn 100% hợp đồng cũ cho bộ test hồi quy, đồng thời ngăn người gọi endpoint cũ đặt đè lên slot đang được bệnh nhân khác giữ chỗ tạm thời.

---

## 4. Trục 4 — Chuẩn hóa múi giờ & Ngưỡng `> 30 phút` (`HT-GAP-23`, `FR-004`)

- **Decision:** Đưa biến môi trường `APP_TIMEZONE` (mặc định `'Asia/Ho_Chi_Minh'`) vào cấu hình. Mọi phép tính cắt hạn và kiểm tra ngưỡng tối thiểu `RESERVATION_MIN_LEAD_MINUTES` (mặc định `30`) thực hiện trong PostgreSQL bằng:
  `((s.date + s.start_time) AT TIME ZONE $tz) - now() > ($lead * interval '1 minute')`
  và thời điểm hết hạn:
  `LEAST(now() + ($ttl * interval '1 second'), ((s.date + s.start_time) AT TIME ZONE $tz) - ($lead * interval '1 minute'))`.
- **Rationale:** Khắc phục triệt để độ lệch 7 giờ giữa Postgres chạy UTC và lịch khám nhập theo giờ Việt Nam (`HT-GAP-23`), đồng thời đảm bảo điều kiện biên `> 30 phút` không bao giờ sinh giữ chỗ `0 giây`.

---

## 5. Trục 5 — Thứ tự khóa & Lấp khe hở `HT-GAP-10` (Nguyên tắc V)

- **Decision:**
  1. Thống nhất thứ tự khóa dòng (`SELECT ... FOR UPDATE`) trong mọi transaction mới và liên quan: **`slots` → `reservations` → `appointments`**.
  2. Khi tạo giữ chỗ mới trên slot S: khóa `slots` trước → đánh dấu `expired` mọi bản ghi `reservations` của S có `status = 'active' AND expires_at <= now()` (nếu có, để nhường chỗ cho partial unique index `one_active_reservation_per_slot`) → kiểm tra không còn `reservation` hiệu lực & `slot.status === 'available'` → chèn `reservations` mới.
  3. Chuyển `slotService.updateSlot` sang dùng transaction + `slotRepository.findForUpdate` (lấp `HT-GAP-10`), chặn sửa/chặn nếu slot đang có `reservation` hiệu lực (`FR-012`), và giữ nguyên chặn mở lại nếu có `appointment` hoạt động (`HT-BR-15`).
- **Rationale:** Loại bỏ hoàn toàn deadlock do khóa ngược chiều và đảm bảo lỗi tranh chấp (`23505`) được bắt và trả về `409` tiếng Việt rõ ràng thay vì `500`.

---

## 6. Tổng kết phương án tối ưu được chọn

1. **Data Model:** Bảng `reservations` riêng + 2 partial unique index (`slot_id`, `patient_id` khi `status = 'active'`), giữ nguyên `slots.status`.
2. **Expiration:** Hybrid Lazy Check (`expires_at > now()`) + `setInterval` Sweeper (`30s`).
3. **API Compatibility:** Giữ nguyên `POST /api/appointments` (thêm guard `reservation` hiệu lực), thêm `/api/reservations*`; UI `patient.js` & `staff.js` chuyển sang luồng giữ chỗ 2 bước.
4. **Timezone & Concurrency:** `APP_TIMEZONE` (`Asia/Ho_Chi_Minh`) + khóa nhất quán `slots → reservations → appointments` + transaction cho `updateSlot`.

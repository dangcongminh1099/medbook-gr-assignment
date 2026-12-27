# Data Model: Giữ chỗ tạm thời và tự động hết hạn (`002-booking-reservation-expiration`)

**Date**: 2026-12-26 | **Spec**: [spec.md](./spec.md)

## 1. Bảng mới: `reservations`

| Cột | Kiểu | Null | Mặc định / Ràng buộc | Ý nghĩa |
| --- | --- | :---: | --- | --- |
| `id` | `serial` | ✗ | PK | Mã giữ chỗ |
| `slot_id` | `integer` | ✗ | FK → `slots(id)` | Khung giờ được giữ |
| `patient_id` | `integer` | ✗ | FK → `patients(id)` | Bệnh nhân sở hữu giữ chỗ |
| `status` | `varchar(20)` | ✗ | `'active'`, CHECK `in ('active', 'converted', 'cancelled', 'expired')` | Trạng thái vòng đời |
| `created_at` | `timestamptz` | ✗ | `now()` | Thời điểm tạo |
| `expires_at` | `timestamptz` | ✗ | — | Thời điểm hết hạn tuyệt đối (tính từ server, có cắt ngưỡng 30p) |
| `appointment_id` | `integer` | ✓ | FK → `appointments(id)` | Tham chiếu lịch hẹn sau khi `converted` |

### Chỉ mục (Indexes)

1. `one_active_reservation_per_slot` *(Partial Unique Index)*:
   ```sql
   create unique index if not exists one_active_reservation_per_slot
     on reservations(slot_id)
     where status = 'active';
   ```
   *(Phòng thủ lớp cuối: mỗi slot tối đa 1 giữ chỗ `active`. Khi tạo giữ chỗ mới trên slot có bản ghi `active` nhưng `expires_at <= now()`, hệ thống dọn `status = 'expired'` trong cùng transaction sau khi khóa dòng `slots` trước khi `insert`.)*

2. `one_active_reservation_per_patient` *(Partial Unique Index)*:
   ```sql
   create unique index if not exists one_active_reservation_per_patient
     on reservations(patient_id)
     where status = 'active';
   ```
   *(Phòng thủ lớp cuối: mỗi bệnh nhân tối đa 1 giữ chỗ `active`. Tương tự, dọn bản ghi `active` đã quá `expires_at` của chính bệnh nhân đó trong cùng transaction trước khi `insert`.)*

3. `idx_reservations_active_expires` *(Index hỗ trợ sweeper & tra cứu)*:
   ```sql
   create index if not exists idx_reservations_active_expires
     on reservations(expires_at)
     where status = 'active';
   ```

---

## 2. Vòng đời trạng thái (`reservations.status`)

```mermaid
stateDiagram-v2
    [*] --> active : Bệnh nhân giữ chỗ slot trống
    active --> converted : Xác nhận đặt lịch trước expires_at (tạo appointment)
    active --> cancelled : Bệnh nhân tự hủy giữ chỗ
    active --> expired : Quá expires_at (sweeper hoặc lazy-expire khi đọc/ghi)
    converted --> [*]
    cancelled --> [*]
    expired --> [*]
```

- `converted`, `cancelled`, `expired` là trạng thái cuối, không thể chuyển tiếp.
- Chuyển trạng thái đơn lẻ (`cancelled`, `expired`) dùng câu lệnh cập nhật có điều kiện (`WHERE id = $1 AND status = 'active' RETURNING ...`).
- Chuyển `active → converted` thực hiện trong một transaction khóa `slots` → `reservations` → tạo `appointments` → cập nhật `slots.status = 'booked'` → cập nhật `reservations.status = 'converted', appointment_id = ...`.

---

## 3. Tác động lên truy vấn hiện hữu (`slots`, `doctors`, `seed`)

- **`slots.status`** giữ nguyên 2 giá trị `'available' | 'booked'`.
- **Trạng thái hiển thị & Guard kiểm tra hiệu lực (`REV-02`)**:
  - Mọi guard kiểm tra `reservation` hiệu lực (`POST /api/appointments`, `PUT /api/slots/:id`, `acceptOffer`, `triggerForSlot`) PHẢI dùng điều kiện **`status = 'active' AND expires_at > now()`** để đảm bảo giữ chỗ vừa quá hạn không chặn nhầm trước khi sweeper chạy.
  - Danh sách slot trống (`listAvailable`, `listAvailableByDoctor`) và bộ đếm `availableSlots` (`searchDoctors`): loại trừ slot có `exists (select 1 from reservations r where r.slot_id = s.id and r.status = 'active' and r.expires_at > now())`. **Không** trừ `pending offer` (`ERR-04`).
  - Danh sách slot quản lý của staff (`GET /api/slots`): trả thêm thông tin giữ chỗ hiệu lực nếu có (`activeReservation: { id, patientId, patientName, patientPhone, expiresAt, secondsLeft } | null`).
- **`seed.js` (`resetData`)**: giữ `truncate table appointments, slots, ... restart identity cascade` — do `reservations` tham chiếu `slots` và `patients` nên `cascade` tự động dọn sạch khi chạy test; không ghi đè bảng `reservations` ở `seed()` thường.

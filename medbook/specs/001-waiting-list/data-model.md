# Data Model: Waiting List (`001-waiting-list`)

## 1. Bảng `waiting_list_entries`

Lưu thông tin đăng ký chờ khám của bệnh nhân.

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` | Khóa chính |
| `patient_id` | `INT` | `NOT NULL REFERENCES users(id)` | Bệnh nhân đăng ký |
| `specialty` | `TEXT` | `NOT NULL` | Chuyên khoa mong muốn |
| `doctor_id` | `INT` | `NULL REFERENCES doctors(id)` | Bác sĩ cụ thể (`NULL` = bất kỳ) |
| `desired_date` | `DATE` | `NOT NULL` | Ngày khám mong muốn (`>= hôm nay`) |
| `visit_type` | `TEXT` | `NULL CHECK (visit_type IN ('in_person', 'online'))` | Hình thức khám (`NULL` = bất kỳ) |
| `priority` | `TEXT` | `NOT NULL DEFAULT 'normal' CHECK (priority IN ('urgent', 'priority', 'normal'))` | Mức ưu tiên y tế |
| `status` | `TEXT` | `NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'offered', 'booked', 'cancelled'))` | Trạng thái mục chờ |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm đăng ký (dùng xếp hạng FIFO) |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm cập nhật cuối |

- **Unique Index (`BR-WL-02`)**:
  ```sql
  CREATE UNIQUE INDEX IF NOT EXISTS one_active_waiting_per_patient_day
  ON waiting_list_entries (patient_id, desired_date)
  WHERE status IN ('waiting', 'offered');
  ```

---

## 2. Bảng `waiting_list_offers`

Lưu từng lần hệ thống gửi đề xuất (offer) một slot trống cho một mục chờ.

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` | Khóa chính |
| `entry_id` | `INT` | `NOT NULL REFERENCES waiting_list_entries(id)` | Mục chờ được đề xuất |
| `slot_id` | `INT` | `NOT NULL REFERENCES slots(id)` | Slot khám được đề xuất |
| `patient_id` | `INT` | `NOT NULL REFERENCES users(id)` | Bệnh nhân nhận đề xuất |
| `attempt_no` | `INT` | `NOT NULL DEFAULT 1` | Lần chuyển tiếp thứ mấy (tối đa `5`) |
| `status` | `TEXT` | `NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'expired', 'cancelled'))` | Trạng thái đề xuất |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` | Thời hạn phản hồi (`NOW() + 15 phút`) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm tạo đề xuất |
| `responded_at` | `TIMESTAMPTZ` | `NULL` | Thời điểm bệnh nhân/staff phản hồi |

- **Unique Index (`BR-WL-05`)**:
  ```sql
  CREATE UNIQUE INDEX IF NOT EXISTS one_pending_offer_per_slot
  ON waiting_list_offers (slot_id)
  WHERE status = 'pending';
  ```

---

## 3. Vòng đời trạng thái (State Transitions)

- **`slots.status`**: `available` → `offered` (khi gửi offer, giữ chỗ tạm thời) → `booked` (khi bệnh nhân `accept` hoặc Staff `assign`) hoặc quay lại `available` (khi từ chối/hết hạn quá 5 lần hoặc Staff hủy offer).
- **`waiting_list_entries.status`**: `waiting` → `offered` → `booked` (hoàn tất) hoặc `cancelled` (bệnh nhân tự rời).
- **`waiting_list_offers.status`**: `pending` → `accepted` | `rejected` | `expired` | `cancelled`.

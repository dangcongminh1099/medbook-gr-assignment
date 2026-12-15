# Data Model: Waiting List & Slot Offers

## 1. Bảng hiện có cần mở rộng (`slots`)
- Mở rộng CHECK constraint cột `status`:
  ```sql
  status IN ('available', 'booked', 'reserved')
  ```
- Giữ nguyên partial unique index `one_active_appointment_per_slot` trên `appointments`.

---

## 2. Bảng mới: `waiting_list`
Lưu danh sách bệnh nhân đăng ký chờ khám.

| Cột | Kiểu dữ liệu | Ràng buộc / Ghi chú |
| :--- | :--- | :--- |
| `id` | `SERIAL PRIMARY KEY` | |
| `patient_id` | `INTEGER NOT NULL REFERENCES patients(id)` | Bệnh nhân đăng ký |
| `specialization_id` | `INTEGER NOT NULL REFERENCES specializations(id)` | Chuyên khoa |
| `doctor_id` | `INTEGER REFERENCES doctors(id)` | Nullable khi `any_doctor = true` |
| `any_doctor` | `BOOLEAN NOT NULL DEFAULT false` | `true` nếu chọn bất kỳ bác sĩ nào (`AC-01-02`) |
| `preferred_date` | `DATE NOT NULL` | Ngày khám mong muốn |
| `priority` | `VARCHAR(10) NOT NULL DEFAULT 'Normal'` | `CHECK (priority IN ('High', 'Medium', 'Normal'))` |
| `status` | `VARCHAR(20) NOT NULL DEFAULT 'waiting'` | `CHECK (status IN ('waiting', 'offered', 'fulfilled', 'cancelled', 'inactive'))` |
| `timeout_count` | `INTEGER NOT NULL DEFAULT 0` | Đếm số lần timeout liên tiếp (`BR-WL-05`) |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | Dùng cho xếp hạng FIFO |

---

## 3. Bảng mới: `slot_offers`
Quản lý vòng đời đề xuất slot (thời hạn 15 phút) và lịch sử từ chối/quá hạn để loại trừ khi quét lại (`AC-03-02`, `AC-03-03`).

| Cột | Kiểu dữ liệu | Ràng buộc / Ghi chú |
| :--- | :--- | :--- |
| `id` | `SERIAL PRIMARY KEY` | |
| `slot_id` | `INTEGER NOT NULL REFERENCES slots(id)` | Slot được đề xuất |
| `waiting_list_id` | `INTEGER NOT NULL REFERENCES waiting_list(id)` | Bản ghi chờ tương ứng |
| `patient_id` | `INTEGER NOT NULL REFERENCES patients(id)` | Bệnh nhân nhận đề xuất |
| `status` | `VARCHAR(20) NOT NULL DEFAULT 'pending'` | `CHECK (status IN ('pending', 'accepted', 'rejected', 'expired', 'overridden'))` |
| `expires_at` | `TIMESTAMPTZ NOT NULL` | `created_at + INTERVAL '15 minutes'` |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | |

- **Ràng buộc đồng thời (Unique Index):**
  ```sql
  CREATE UNIQUE INDEX one_pending_offer_per_slot
  ON slot_offers (slot_id)
  WHERE status = 'pending';
  ```
  *(Đảm bảo mỗi slot tại 1 thời điểm chỉ có tối đa 1 đề xuất `pending` — lớp phòng thủ cuối theo Nguyên tắc V).*

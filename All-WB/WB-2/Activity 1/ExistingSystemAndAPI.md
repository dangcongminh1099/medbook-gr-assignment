# Existing System & API Information — MedBook Baseline

> **Dự án:** MedBook  
> **Mục đích:** Mô tả chi tiết hiện trạng hệ thống MedBook (Database, REST APIs, Use Cases, Business Rules hiện có) làm ngữ cảnh nền tảng cho Activity 1 & đầu vào cho Activity 2.

---

## 1. Tech Stack & Ràng buộc kiến trúc

- **Runtime & Framework:** Node.js 20, Express 4
- **Database:** PostgreSQL 16 (sử dụng thư viện `pg` với **SQL thuần tham số hóa**, không dùng ORM)
- **Frontend:** Vanilla JS (`public/`)
- **Testing:** `node --test` (14 integration tests hiện có trong `tests/api.test.js`)
- **Ràng buộc bất biến:** Không phá vỡ 16 API endpoints cũ, giữ nguyên hành vi và đảm bảo toàn bộ 14 regression tests luôn pass.

---

## 2. Vai trò & Use Cases hiện có

Hệ thống chỉ có **2 vai trò đăng nhập** (`patient` và `staff`); Bác sĩ (`doctor`) là dữ liệu danh mục, **không có tài khoản đăng nhập**.

### Bệnh nhân (`patient`)
1. Đăng nhập demo bằng tài khoản seed.
2. Tìm kiếm bác sĩ theo tên hoặc chuyên khoa; xem danh sách chuyên khoa.
3. Xem slot còn trống (`available`) của bác sĩ theo ngày.
4. Đặt lịch khám (`in_person` hoặc `online`).
5. Xem "Lịch của tôi" và trạng thái từng lịch (`booked`, `confirmed`, `cancelled`).
6. Hủy lịch hẹn của chính mình.
7. Xem metrics dashboard: số lịch của tôi, lịch chờ xác nhận, slot còn trống.

### Nhân viên y tế (`staff`)
1. Đăng nhập demo bằng tài khoản seed.
2. Xem danh sách lịch hẹn theo ngày.
3. Xác nhận lịch (`booked` → `confirmed`).
4. Hủy lịch của bất kỳ bệnh nhân nào.
5. Quản lý slot: xem theo ngày, thêm slot mới, mở lại slot hoặc đánh dấu bận.
6. Xem metrics dashboard: lịch hẹn trong ngày, slot còn trống, số bác sĩ.

---

## 3. Database Schema hiện có (6 bảng PostgreSQL)

| Bảng | Mô tả | Các cột chính |
| :--- | :--- | :--- |
| **`patients`** | Hồ sơ bệnh nhân | `id`, `name`, `phone` |
| **`users`** | Tài khoản đăng nhập | `id`, `email`, `demo_password`, `role` (`patient` / `staff`), `patient_id` |
| **`specializations`** | Chuyên khoa | `id`, `name` |
| **`doctors`** | Bác sĩ (dữ liệu danh mục) | `id`, `name`, `title`, `room`, `specialization_id` |
| **`slots`** | Khung giờ khám | `id`, `doctor_id`, `date`, `start_time`, `end_time`, `status` (`available` / `booked`) |
| **`appointments`** | Lịch hẹn khám | `id`, `patient_id`, `slot_id`, `status` (`booked` / `confirmed` / `cancelled`), `type` (`in_person` / `online`), `created_at` |

- **Ràng buộc chính:** Partial unique index `one_active_appointment_per_slot` — mỗi slot chỉ có tối đa 1 lịch hẹn đang hoạt động (`booked` hoặc `confirmed`).

---

## 4. Danh sách 16 REST APIs hiện có (prefix `/api`)

### A. Auth Demo
| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/demo-users` | Public | Lấy danh sách tài khoản demo seed |
| `POST` | `/api/demo-login` | Public | Đăng nhập bằng tài khoản demo |
| `GET` | `/api/me` | Authenticated | Lấy thông tin người dùng hiện tại |

### B. Bác sĩ & Slot
| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/specializations` | Public / Auth | Danh sách chuyên khoa |
| `GET` | `/api/doctors` | Public / Auth | Tìm kiếm bác sĩ theo tên / chuyên khoa |
| `GET` | `/api/doctors/:id/slots` | Public / Auth | Xem slot của bác sĩ theo ngày |
| `GET` | `/api/slots/available` | Public / Auth | Xem các slot đang `available` |
| `GET` | `/api/slots` | `staff` | Xem toàn bộ slot theo ngày |
| `POST` | `/api/slots` | `staff` | Tạo slot khám mới |
| `PUT` | `/api/slots/:id` | `staff` | Cập nhật trạng thái slot (mở lại / đánh dấu bận) |

### C. Lịch hẹn (Appointments)
| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/appointments` | `patient` | Đặt lịch khám vào slot `available` (trả `409` nếu slot đã `booked`) |
| `GET` | `/api/my-appointments` | `patient` | Xem danh sách lịch hẹn của chính mình |
| `GET` | `/api/appointments` | `staff` | Xem danh sách lịch hẹn theo ngày |
| `POST` | `/api/appointments/:id/confirm` | `staff` | Xác nhận lịch (`booked` → `confirmed`) |
| `POST` | `/api/appointments/:id/cancel` | `patient` & `staff` | Hủy lịch (`appointment` → `cancelled`, `slot` → `available`) |

---

## 5. Tóm tắt 12 Business Rules nền tảng (BR-01 → BR-12)

1. **BR-01:** Một lịch khám chỉ thuộc 1 bác sĩ.
2. **BR-02:** Một bệnh nhân không được đặt hai lịch trùng giờ.
3. **BR-03:** Một slot tối đa 1 bệnh nhân (`one_active_appointment_per_slot`).
4. **BR-04:** Lịch đã xác nhận phải thông báo cho bác sĩ.
5. **BR-05:** Nhân viên có thể đổi lịch.
6. **BR-06:** Bệnh nhân chỉ có thể hủy lịch.
7. **BR-07:** Chỉ đặt được slot `available`; slot đã đặt bị từ chối (`409`).
8. **BR-08:** Đặt thành công: `appointment = booked`, `slot = booked`. Hủy lịch: `appointment = cancelled`, `slot = available`.
9. **BR-09:** Bệnh nhân chỉ hủy được lịch của mình; nhân viên hủy được lịch của bất kỳ bệnh nhân nào.
10. **BR-10:** Chỉ nhân viên xác nhận lịch (`booked` → `confirmed`); không thao tác trên lịch `cancelled`.
11. **BR-11:** Không mở lại (`available`) slot đang còn lịch hẹn hoạt động; phải hủy lịch trước.
12. **BR-12:** Chỉ có 2 vai trò đăng nhập (`patient`, `staff`); `doctor` là dữ liệu, không đăng nhập.

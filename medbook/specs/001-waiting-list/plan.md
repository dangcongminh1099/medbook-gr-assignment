# Technical Implementation Plan: Quản lý linh hoạt danh sách chờ (Waiting List)

**Feature Branch**: `001-waiting-list`  
**Spec**: `medbook/specs/001-waiting-list/spec.md`  
**Constitution**: `medbook/.specify/memory/constitution.md` (Version 1.0.0)

---

## 1. Technical Context & Constitution Check

- **Runtime & Stack**: Node.js 20, Express 4, PostgreSQL 16, HTML/CSS/JS ES module thuần (`medbook/public/`).
- **Dependencies**: Chỉ dùng `express` và `pg` (Nguyên tắc II — không thêm thư viện runtime).
- **Architecture**: `Route → Service → Repository` (Nguyên tắc III), SQL thuần tham số hóa `$1, $2, …` (Nguyên tắc IV).
- **Backward Compatibility**: Giữ nguyên 16 endpoint cũ và 14 test tích hợp trong `tests/api.test.js` (Nguyên tắc I).
- **Configuration**: `CUTOFF_MINUTES` (mặc định `60`) và `OFFER_TIMEOUT_MINUTES` (mặc định `15`) đọc từ `process.env` với giá trị mặc định.

---

## 2. Database Schema & Migration (`src/db/migrate.js`)

Bổ sung idempotent (`CREATE TABLE IF NOT EXISTS`, `CREATE UNIQUE INDEX IF NOT EXISTS`) vào `src/db/migrate.js`, không ghi đè dữ liệu hiện có:

1. **Bảng `waiting_list_entries`**:
   - `id` (SERIAL PRIMARY KEY)
   - `patient_id` (INT NOT NULL REFERENCES `users(id)`)
   - `specialty` (TEXT NOT NULL)
   - `doctor_id` (INT NULL REFERENCES `doctors(id)`) — `NULL` nghĩa là bất kỳ bác sĩ nào
   - `desired_date` (DATE NOT NULL)
   - `visit_type` (TEXT NULL) — `'in_person' | 'online' | NULL` (bất kỳ)
   - `priority` (TEXT NOT NULL DEFAULT `'normal'`) — `'urgent' | 'priority' | 'normal'`
   - `status` (TEXT NOT NULL DEFAULT `'waiting'`) — `'waiting' | 'offered' | 'booked' | 'cancelled'`
   - `created_at` (TIMESTAMPTZ NOT NULL DEFAULT NOW())
   - `updated_at` (TIMESTAMPTZ NOT NULL DEFAULT NOW())
   - **Unique Index (`BR-WL-02`)**: `one_active_waiting_per_patient_day` trên `(patient_id, desired_date) WHERE status IN ('waiting', 'offered')`.

2. **Bảng `waiting_list_offers`**:
   - `id` (SERIAL PRIMARY KEY)
   - `entry_id` (INT NOT NULL REFERENCES `waiting_list_entries(id)`)
   - `slot_id` (INT NOT NULL REFERENCES `slots(id)`)
   - `patient_id` (INT NOT NULL REFERENCES `users(id)`)
   - `attempt_no` (INT NOT NULL DEFAULT 1)
   - `status` (TEXT NOT NULL DEFAULT `'pending'`) — `'pending' | 'accepted' | 'rejected' | 'expired' | 'cancelled'`
   - `expires_at` (TIMESTAMPTZ NOT NULL)
   - `created_at` (TIMESTAMPTZ NOT NULL DEFAULT NOW())
   - `responded_at` (TIMESTAMPTZ NULL)
   - **Unique Index (`BR-WL-05`)**: `one_pending_offer_per_slot` trên `(slot_id) WHERE status = 'pending'`.

3. **Trạng thái `slots.status`**:
   - Bổ sung trạng thái `'offered'` khi slot đang được giữ chỗ tạm thời cho một offer `pending`.

---

## 3. Backend Architecture (`medbook/src/`)

### 3.1. Repository (`src/repositories/waitingListRepository.js`)
- Chỉ chứa SQL thuần tham số hóa (`$1, $2, …`):
  - CRUD `waiting_list_entries` (tìm theo patient, tìm toàn bộ cho staff, cập nhật `priority`, cập nhật `status` có điều kiện).
  - Truy vấn ứng viên phù hợp: khớp `specialty`, `desired_date`, `(doctor_id IS NULL OR doctor_id = $doctorId)`, `(visit_type IS NULL OR visit_type = $visitType)`, loại trừ `patient_id` đã có offer `rejected`/`expired` cho `slot_id` này, loại trừ xung đột giờ khám (`BR-WL-10`), sắp xếp `CASE priority WHEN 'urgent' THEN 1 WHEN 'priority' THEN 2 ELSE 3 END, created_at ASC`.
  - CRUD `waiting_list_offers` và khóa dòng `SELECT ... FROM slots WHERE id = $1 FOR UPDATE`.

### 3.2. Service (`src/services/waitingListService.js`)
- Chứa toàn bộ luật nghiệp vụ, giao dịch và kiểm tra quyền sở hữu:
  - `registerWaitingList(user, payload)`: Validate `desired_date >= hôm nay`, tạo entry (`priority = 'normal'`), bắt lỗi `23505` (trùng ngày) trả về thông báo tiếng Việt.
  - `cancelWaitingList(user, entryId)`: Kiểm tra `entry.patient_id === user.id` (quyền sở hữu), chuyển `status = 'cancelled'`.
  - `triggerOfferForSlot(slotId)`: Trong transaction `FOR UPDATE` trên `slots`, kiểm tra slot còn trống và cách giờ khám `>= CUTOFF_MINUTES`, chọn ứng viên đầu bảng, chuyển `slots.status = 'offered'`, tạo offer `expires_at = NOW() + OFFER_TIMEOUT_MINUTES`.
  - `respondToOffer(user, offerId, action)`: Kiểm tra quyền sở hữu `offer.patient_id === user.id`, kiểm tra `expires_at > NOW()`. Nếu `accept`: trong transaction `FOR UPDATE` kiểm tra lại xung đột lịch, tạo appointment, chuyển `slots.status = 'booked'`, `offer.status = 'accepted'`, `entry.status = 'booked'`. Nếu `reject`: đánh dấu `rejected` và chuyển tiếp (tối đa 5 lần, hết thì trả slot về `'available'`).
  - `processExpiredOffers()`: Được gọi định kỳ bởi `setInterval` trong `server.js` (mỗi 30s) để đánh dấu các offer quá hạn `expired` và chuyển tiếp cho ứng viên tiếp theo.
  - Nghiệp vụ Staff: `updatePriority(user, entryId, priority)`, `assignEntryToSlot(user, entryId, slotId)`, `cancelOffer(user, offerId)` (đều kiểm tra role Staff).

### 3.3. Routes (`src/routes/waitingList.routes.js`) & Tích hợp
- Gắn vào `server.js` dưới `/api/waiting-list`:
  - **Patient**: `GET /my`, `POST /`, `DELETE /:id`, `POST /offers/:offerId/respond`
  - **Staff**: `GET /`, `PATCH /:id/priority`, `POST /:id/assign`, `POST /offers/:offerId/cancel`
- Tích hợp nhẹ vào `appointmentService.js` (khi hủy lịch) và `slotService.js` (khi mở slot mới) gọi `triggerOfferForSlot(slotId)` sau khi commit.

---

## 4. Frontend Design (`medbook/public/`)

Tuân thủ 6 UI/UX Rules trong Constitution:
1. **File mới**: `public/js/views/waitingListView.js`; cập nhật `public/js/api.js`, `public/js/main.js`, `public/index.html`.
2. **Bố cục**:
   - **Trên**: Khu vực **Danh sách theo dõi** (Patient thấy mục chờ & đề xuất đang chờ của mình kèm nút `Đồng ý` / `Từ chối` / `Rời danh sách`; Staff thấy bảng điều phối chung với nút `Nâng ưu tiên`, `Gán vào slot`, `Hủy đề xuất`). Dùng `<table>` bọc trong `overflow-x: auto`, có thông báo rõ ràng khi danh sách trống.
   - **Dưới**: **Form đăng ký danh sách chờ** dùng `flex-wrap: wrap`, `<select>` load từ API chuyên khoa/bác sĩ (Zero Raw IDs), `<input type="date" min="hôm nay">`.
3. **Tương tác**: Disable nút khi đang gọi API, thông báo tiếng Việt ngắn gọn, tự động làm mới dữ liệu sau mỗi thao tác + poll nhẹ định kỳ khi đang mở tab Danh sách chờ.

---

## 5. Verification Plan (`medbook/tests/`)

- Chạy `tests/api.test.js` đảm bảo **14 test cũ vẫn xanh 100%**.
- Tạo `tests/waitingList.test.js` phủ toàn bộ Acceptance Criteria (`US1` → `US5`) và `BR-WL-01` → `BR-WL-12`, bao gồm:
  - Kiểm thử quyền sở hữu ở tầng Service (Patient A không hủy/phản hồi được mục của Patient B).
  - Kiểm thử đồng thời (`Promise.all`) cho `UNIQUE INDEX` (đăng ký trùng ngày) và `FOR UPDATE` (2 yêu cầu cùng lúc nhận/gán 1 slot).

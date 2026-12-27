# BA & SA Review Notes — `002-booking-reservation-expiration`

> **Vai trò rà soát:** Business Analyst (BA) & Solutions Architect (SA)
> **Đối tượng rà soát:** `spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/reservations-api.md`, `quickstart.md`, `04-architecture-blueprint.md`, `checklists/documentation-review.md`
> **Tham chiếu:** `context/boi-canh-chung/` (v0.2) · `.specify/memory/constitution.md` (v1.2.0)
> **Ngày:** 2026-12-27

---

## 1. Đánh giá tổng thể (Executive Summary)

- **Mức độ sẵn sàng:** **Cao (~92%)** — Nghiệp vụ cốt lõi, ranh giới hợp đồng cũ (`CHK014`, `CHK015`), tương tác với `pending offer` (`ERR-02`, `ERR-04`), mô hình dữ liệu và cơ chế đồng thời đều đã nhất quán và tuân thủ **8/8 nguyên tắc** của `constitution.md` v1.2.0.
- **Số phát hiện bổ sung:** **5 điểm kỹ thuật/nghiệp vụ tinh vi** (2 High SA, 2 Medium BA, 1 Low Governance) cần lưu ý hoặc chốt trước khi bóc `/speckit-tasks` để dev không phải tự đoán khi code.

---

## 2. Chi tiết các phát hiện (Findings)

### [REV-01 · SA · High] `offerService.triggerForSlot` chưa có guard loại trừ slot đang có `reservation` hiệu lực
- **Vị trí:** `contracts/reservations-api.md` §3, `04-architecture-blueprint.md` §7.1, `plan.md`.
- **Phân tích kiến trúc:**
  - Theo quyết định giữ nguyên `slots.status` (`available | booked`), khi bệnh nhân X đang giữ chỗ tạm thời một slot S, `slots.status` vẫn là `'available'`.
  - Hiện tại các tài liệu đã gắn guard `reservation` cho `POST /api/appointments`, `POST /api/offers/:id/accept`, `PUT /api/slots/:id`, nhưng **chưa ghi rõ cho `offerService.triggerForSlot(slotId)`**.
  - Nếu có một khe hở đồng thời ngay sau khi hủy lịch (`appointments.routes.js:53`) hoặc trong `sweepExpiredOffers` / `declineOffer`, bệnh nhân Y kịp tạo `reservation` trên slot S ngay trước khi `triggerForSlot` khóa `slots`, `triggerForSlot` vẫn thấy `slots.status = 'available'` và gửi ra một `pending offer` "chết từ trong trứng" (không thể accept).
- **Khuyến nghị sửa:** Bổ sung yêu cầu rõ vào `contracts/reservations-api.md` §3 và `04-architecture-blueprint.md`: `offerService.triggerForSlot` PHẢI kiểm tra `not exists (active reservation where expires_at > now())` sau khi khóa `slots` (`FOR UPDATE`), nếu có thì bỏ qua (no-op).

---

### [REV-02 · SA · High] Ranh giới Lazy-Expire trong `POST /api/appointments` và `PUT /api/slots/:id`
- **Vị trí:** `contracts/reservations-api.md` §3, `data-model.md` §3.
- **Phân tích kiến trúc:**
  - `POST /api/appointments` và `PUT /api/slots/:id` được yêu cầu chặn `409` nếu slot đang có `reservation` hiệu lực.
  - Nếu dev viết điều kiện thiếu `AND expires_at > now()` (chỉ check `status = 'active'`), thì khi một giữ chỗ **vừa hết hạn nhưng sweeper 30s chưa kịp chạy**, cả người đặt qua `POST /api/appointments` lẫn staff muốn chặn/sửa slot đều bị từ chối oan `409` (vi phạm `FR-007` hiệu lực tức thời).
- **Khuyến nghị sửa:** Ghi rõ trong `contracts/reservations-api.md` §3 và `data-model.md`: mọi guard kiểm tra `reservation` hiệu lực tại `POST /api/appointments`, `PUT /api/slots/:id`, `POST /api/offers/:id/accept`, `offerService.triggerForSlot` đều PHẢI dùng điều kiện **`status = 'active' AND expires_at > now()`** (và trong `POST /api/appointments` có thể chốt `expired` cho bản ghi quá hạn nếu cần).

---

### [REV-03 · BA · Medium] Thứ tự ưu tiên kiểm tra điều kiện lỗi (Validation Precedence) ở `POST /api/reservations`
- **Vị trí:** `contracts/reservations-api.md` §1 (`POST /api/reservations`).
- **Phân tích nghiệp vụ:**
  - Một yêu cầu `POST /api/reservations` có thể đồng thời vi phạm nhiều điều kiện (ví dụ: bệnh nhân đang giữ slot S1, lại gửi yêu cầu giữ slot S2 đã bị đặt hoặc sát giờ `<= 30 phút` hoặc không tồn tại).
  - Nếu không chốt thứ tự kiểm tra, kết quả HTTP (`404` vs `409` vs `422`) có thể thay đổi tùy cách dev viết câu lệnh `if`, dễ làm test tự động không ổn định.
- **Khuyến nghị sửa:** Chốt thứ tự kiểm tra chuẩn trong `contracts/reservations-api.md` §1:
  1. Xác thực & vai trò (`401` / `403` qua middleware) + đầu vào `slotId` (`400`).
  2. Khóa & kiểm tra `slot` tồn tại (`404`).
  3. **Idempotent:** chính bệnh nhân đang giữ hiệu lực đúng `slotId` này (`200`).
  4. Giới hạn 1 giữ chỗ / bệnh nhân: đang giữ hiệu lực một `slotId` khác (`409`).
  5. Trạng thái slot: `slot.status !== 'available'` (`409` đã đặt) → đang có `reservation` hiệu lực của người khác (`409` đang được giữ).
  6. Thời hạn slot: đã qua hoặc còn `<= 30 phút` theo `APP_TIMEZONE` (`422`).
  7. Trùng giờ lịch hẹn hoạt động của chính bệnh nhân (`409`).

---

### [REV-04 · BA · Medium] Hành vi UI khi đồng bộ đa tab & khi bệnh nhân đang có giữ chỗ
- **Vị trí:** `spec.md` (`FR-010`), `plan.md` (`public/js/views/reservation.js`, `patient.js`).
- **Phân tích nghiệp vụ:**
  - Khi bệnh nhân đang giữ chỗ slot S1 (thẻ đếm ngược đang chạy), giao diện danh sách khung giờ có các slot khác (S2, S3): nếu giữ nguyên nút `"Giữ chỗ"` cho phép bấm ⇒ người dùng nhận toast `409` *"Bạn đang giữ một khung giờ khác"*; nếu disable/ẩn nút ⇒ người dùng không biết lý do nếu không có dòng nhắc.
  - Ngoài ra, nếu bệnh nhân mở 2 tab: hủy giữ chỗ ở tab B rồi bấm *"Xác nhận đặt lịch"* ở tab A ⇒ nhận `409` *"Giữ chỗ không còn hiệu lực"*, giao diện tab A cần tự động làm mới lại thẻ giữ chỗ và danh sách slot (phát sự kiện `medbook:reload` như `waitlist.js`).
- **Khuyến nghị sửa:** Ghi rõ quy ước UX trong `plan.md` / `tasks.md`: vẫn giữ nút `"Giữ chỗ"` ở danh sách slot (bấm vào báo toast `409` rõ ràng nếu đang giữ slot khác), và mọi thao tác lỗi `409`/`410` ở `reservation.js` đều kích hoạt `medbook:reload` để đồng bộ lại trạng thái UI.

---

### [REV-05 · SA · Low] Phạm vi chuẩn hóa múi giờ `APP_TIMEZONE` với `current_date` cũ (`HT-GAP-23`)
- **Vị trí:** `research.md` §4, `04-architecture-blueprint.md` §3.
- **Phân tích kiến trúc:**
  - `research.md` đã chuẩn hóa `APP_TIMEZONE` (`Asia/Ho_Chi_Minh`) cho `reservations` (tính `> 30 phút` và cắt `expires_at`).
  - Tuy nhiên, các truy vấn đọc slot cũ (`slotRepository.listAvailable`, `doctorRepository.searchDoctors`) đang dùng `s.date >= current_date` (giờ UTC của Postgres), và `tests/e2e/timezone.spec.js` đang kiểm thử hành vi múi giờ của giao diện (`HT-AC-03.1`, `HT-AC-07.1`).
- **Khuyến nghị sửa:** Giữ nguyên `s.date >= current_date` ở truy vấn cũ để không làm biến động test hồi quy E2E hiện hữu; chỉ áp dụng `APP_TIMEZONE` cho logic mới của `reservations` (và ghi chú rõ ranh giới này trong `tasks.md`).

---

## 3. Kết luận & Khuyến nghị hành động

| Mức độ | Mã | Cần sửa tài liệu trước `/speckit-tasks`? | Nơi cập nhật |
| --- | --- | :---: | --- |
| **High** | `REV-01` | ✅ Đã cập nhật | `contracts/reservations-api.md` §3, `04-architecture-blueprint.md` |
| **High** | `REV-02` | ✅ Đã cập nhật | `contracts/reservations-api.md` §3, `data-model.md`, `04-architecture-blueprint.md` |
| **Medium** | `REV-03` | ✅ Đã cập nhật | `contracts/reservations-api.md` §1 |
| **Medium** | `REV-04` | Ghi chú thẳng vào `tasks.md` khi bóc UI task | `tasks.md` |
| **Low** | `REV-05` | Ghi chú thẳng vào `tasks.md` | `tasks.md` |

Sau khi bổ sung `REV-01` → `REV-03` (hoặc đưa trực tiếp vào `tasks.md`), bộ tài liệu đạt chuẩn đầy đủ để chạy `/speckit-tasks` và `/speckit-implement`.

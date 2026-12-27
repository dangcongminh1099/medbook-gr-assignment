# UI / UX & Frontend Review — `002-booking-reservation-expiration`

> **Vai trò đánh giá:** UI/UX Designer & Frontend Developer (trên nền Vanilla HTML/CSS/ES Modules của `medbook/public/`)
> **Đối tượng rà soát:** `spec.md`, `contracts/reservations-api.md`, `public/index.html`, `public/js/views/patient.js`, `public/js/views/staff.js`, `public/js/views/waitlist.js`, `public/js/main.js`
> **Ngày:** 2026-12-27

---

## 1. Đánh giá tổng thể theo 3 câu hỏi cốt lõi

| Câu hỏi | Đánh giá | Giải thích ngắn |
| --- | :---: | --- |
| **1. Giao diện mô tả trong `spec` đã thân thiện với người dùng chưa?** | ⚠️ **Khá ổn về luồng, cần bổ sung điểm neo UX** | Tách 2 bước + đếm ngược 5 phút + không thêm form rườm rà là rất gọn. Tuy nhiên, nếu đặt thẻ Bước 2 xa danh sách slot hoặc không tự cuộn/làm nổi bật, bệnh nhân dễ tưởng bấm "Giữ chỗ" ở Bước 1 là đã đặt xong. |
| **2. Logic thao tác các thông tin trên màn hình đã chuẩn chưa?** | ⚠️ **Có 4 điểm cần chỉnh để tránh hụt hẫng** | (a) Vị trí chọn `Hình thức khám` hiện nằm ở Bước 1; (b) Thẻ hết hạn biến mất đột ngột nếu `GET /api/my-reservation` trả `null`; (c) Slot còn `<= 30 phút` vẫn hiện nút giữ; (d) Bộ đếm `availableSlotMetric` ở `staff.js` cần trừ `activeReservation`. |
| **3. Người dùng có đủ thông tin để chọn/nhập không? Lấy từ đâu? Đã dễ dàng chưa?** | ✅ **Đủ & không bắt nhập tay lại** | Bệnh nhân không cần nhập tên/SĐT/bác sĩ: mọi thông tin được API `reservations` trả sẵn từ DB (`patients`, `doctors`, `specializations`, `slots`). Chỉ cần chú ý `state.user` từ `/api/me` **không có `patientPhone`**, nên frontend **bắt buộc** lấy từ payload của `POST /api/reservations` và `GET /api/my-reservation`. |

---

## 2. Nguồn dữ liệu hiển thị trên màn hình (Data Mapping)

| Thông tin trên màn hình | Người dùng nhập/chọn hay tự động? | Nguồn lấy dữ liệu | Mức độ tiện lợi |
| --- | --- | --- | --- |
| Tên & SĐT bệnh nhân (Bước 2) | **Tự động (Read-only)** | Từ API `/api/reservations` & `/api/my-reservation` (`JOIN patients`, vì `/api/me` không có `phone`) | Rất dễ, không phải gõ lại |
| Bác sĩ, Chuyên khoa, Phòng, Ngày, Giờ | **Chọn từ danh sách ở Bước 1** | `GET /api/doctors/:id/slots` | Rất dễ, có trục thời gian (`renderRail`) |
| Hình thức khám (`in_person`/`online`) | **Chọn 1 trong 2** | Pre-fill từ `#appointmentType` (Bước 1) sang Bước 2 (cho phép đổi lại trước khi xác nhận) | Dễ, tránh chọn 2 lần |
| Đồng hồ đếm ngược (`05:00`) | **Tự động** | Khởi tạo từ `secondsLeft` của server + `Date.now()` phía client (giống `waitlist.js`) | Chính xác kể cả khi chuyển tab |
| Trạng thái & người đang giữ (Staff) | **Tự động (Read-only)** | `GET /api/slots` (kèm `activeReservation`) & `GET /api/reservations` | Giúp staff có ngay SĐT để gọi |

---

## 3. Các vấn đề UI/UX & Frontend cần xử lý khi thiết kế/code

### [FE-01 · High] Dễ nhầm "Giữ chỗ" (Bước 1) là đã đặt lịch xong
- **Hiện trạng (`patient.js:90-104`):** Nút hiện tại tên `"Giữ chỗ"` và toast cũ là `"Đã giữ chỗ, chờ nhân viên xác nhận"`. Bệnh nhân quen luồng cũ sẽ nghĩ bấm xong là xong.
- **Đề xuất UX:**
  1. Đặt panel **Giữ chỗ hiện tại (Bước 2)** ở vị trí dễ thấy nhất (ngay trên lưới tìm bác sĩ/khung giờ hoặc nổi bật ở đầu `#patientView`), thêm mục `"Giữ chỗ"` vào thanh `NAV.patient`.
  2. Khi bấm `"Giữ chỗ"` thành công: hiển thị toast rõ *"Đã giữ chỗ trong 5 phút — vui lòng bấm Xác nhận đặt lịch để hoàn tất"* và **tự động cuộn mượt (`scrollIntoView`)** tới thẻ Bước 2.
  3. Đổi nhãn nút Bước 2 thật rõ: **`Xác nhận đặt lịch`** (chính) và **`Hủy giữ chỗ`** (phụ).

### [FE-02 · High] Xử lý vị trí `#appointmentType` (Hình thức khám) giữa Bước 1 và Bước 2
- **Hiện trạng (`index.html:182`):** Dropdown `<select id="appointmentType">` đang nằm trong panel *"Khung giờ trống"* (Bước 1).
- **Vấn đề:** Nếu ở Bước 1 bệnh nhân chọn `"Tư vấn online"`, bấm `"Giữ chỗ"`, rồi sang Bước 2 thẻ xác nhận lại tạo một dropdown mới mặc định `"Khám trực tiếp"` thì người dùng rất dễ xác nhận nhầm hình thức!
- **Đề xuất Frontend:** Giữ `#appointmentType` ở Bước 1 (để không phá selector nếu test E2E cũ dùng tới), nhưng khi tạo giữ chỗ xong thì **lấy giá trị đang chọn ở `#appointmentType` làm giá trị mặc định cho dropdown hình thức khám ở Bước 2** (vẫn cho phép đổi lại trước khi bấm `Xác nhận đặt lịch`).

### [FE-03 · High] Thẻ Bước 2 bị "biến mất im lặng" khi hết hạn (`GET /api/my-reservation` trả `null`)
- **Hiện trạng (`spec.md` US2 Scenario 3):** Yêu cầu khi đồng hồ về `00:00`, giao diện chuyển trạng thái *"Đã hết hạn"*, vô hiệu nút xác nhận và hiện nút *"Giữ chỗ lại"* / *"Chọn giờ khác"*.
- **Vấn đề Frontend:** Vì `GET /api/my-reservation` chỉ trả giữ chỗ còn hiệu lực (hết hạn trả `null`), nếu ở giây `00:00` frontend gọi lại `GET /api/my-reservation` và vẽ lại theo kết quả `null` thì toàn bộ thẻ Bước 2 sẽ biến mất đột ngột — người dùng không hiểu chuyện gì xảy ra.
- **Đề xuất Frontend:** Khi `tickCountdowns` thấy `left <= 0`, lưu bản sao giữ chỗ vừa hết hạn vào `state.expiredReservation` (trên client), chuyển thẻ sang trạng thái **Đã hết hạn** (`is-off`), khóa nút `Xác nhận đặt lịch`, và hiện nút **"Giữ chỗ lại"** (gọi `POST /api/reservations` với `slotId` cũ) + **"Đóng"**.

### [FE-04 · Medium] Hiển thị slot sát giờ (`<= 30 phút`) & khi bệnh nhân đang giữ 1 slot khác
- **Vấn đề:** `GET /api/doctors/:id/slots` lọc `date >= current_date`, nên các slot hôm nay đã qua giờ hoặc còn `<= 30 phút` vẫn hiện nút `"Giữ chỗ"`, bấm vào mới nhận toast lỗi `422`. Tương tự, khi đang giữ S1, bấm vào S2 nhận toast `409`.
- **Đề xuất UX:**
  - Nếu tính theo giờ máy người dùng/múi giờ hiển thị thấy slot đã qua hoặc còn `<= 30 phút`, hiển thị nhãn phụ *"Sát giờ khám"* / làm mờ nút (backend vẫn kiểm tra độc lập bằng `APP_TIMEZONE`).
  - Khi đang giữ S1 mà bấm S2 và nhận `409`, toast thông báo rõ *"Bạn đang giữ một khung giờ khác"* và cuộn về thẻ giữ chỗ S1 để bệnh nhân chọn hủy hoặc xác nhận.

### [FE-05 · Medium] Màn hình Staff (`staff.js`): `availableSlotMetric` & hiển thị trạng thái `"Đang được giữ"`
- **Hiện trạng (`staff.js:79-82`):** `availableSlotMetric` đang lọc `slot.status === "available"`. Vì `slots.status` giữ nguyên `"available"` khi có `reservation`, nếu không sửa điều kiện thành `slot.status === "available" && !slot.activeReservation` thì bộ đếm *"Giờ trống"* của nhân viên sẽ bị đếm dư (`FR-011`).
- **UX cho dòng `"Đang được giữ"`:**
  - Dùng `state: "is-pending"` (màu vàng/cam giống trạng thái chờ) + chip `"Đang được giữ"`.
  - Hiển thị ngay trên dòng: tên bệnh nhân, SĐT (`mono`), và đếm ngược/thời hạn (`Còn 04:12`), giúp nhân viên gọi điện liên hệ ngay mà không cần mở màn hình khác.
  - Khi staff bấm `"Chặn giờ"` trên slot đang giữ, hiển thị nguyên văn toast `409` từ `FR-012` (`CHK015`).

### [FE-06 · Medium] Lưu ý tác động lên bộ E2E Playwright hiện tại (`tests/e2e/patient.spec.js`)
- **Phát hiện:** Test E2E cũ (`HT-AC-04.1`) trong `tests/e2e/patient.spec.js` bấm nút `[data-book]` (`"Giữ chỗ"`) và kỳ vọng lịch hẹn xuất hiện ngay lập tức trong `"Lịch của tôi"`.
- **Khuyến nghị:** Khi chuyển giao diện sang luồng 2 bước, cần chốt rõ ở bước `/speckit-tasks`: cập nhật luồng bấm trong `tests/e2e/patient.spec.js` (bấm Giữ chỗ → bấm Xác nhận đặt lịch) hoặc giữ đúng chuẩn kiểm thử `HT-AC-04.1` theo Constitution Gate 2 để không bị đỏ CI job `regression-e2e`.

---

## 4. Kết luận

Giao diện hiện tại của MedBook (kiểu `rail` theo trục thời gian, `toast`, `escapeHtml`, `waitlist.js` polling + đếm ngược) **rất phù hợp** để mở rộng thêm luồng giữ chỗ 2 bước mà không cần thêm thư viện UI. Chỉ cần giải quyết **6 điểm `[FE-01]` → `[FE-06]`** ở trên trong lúc bóc `/speckit-tasks` thì trải nghiệm người dùng (cả bệnh nhân lẫn nhân viên) sẽ liền mạch, rõ ràng và không bị hụt hẫng.

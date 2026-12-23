# Tổng hợp các lỗi & Bài học SDD (`001-waiting-list`)

Tài liệu này ghi lại toàn bộ các lỗi/vấn đề thực tế được phát hiện trong quá trình kiểm thử và rà soát giao diện MedBook, kèm phân tích nguyên nhân gốc rễ theo quy trình **Spec-Driven Development (SDD)**.

---

## 1. Dư thừa option `"Bất kỳ"` ở trường Hình thức khám

- **Lỗi gì:** Form đăng ký danh sách chờ có lựa chọn `"Bất kỳ"` cho Hình thức khám, làm phức tạp logic không cần thiết.
- **Vì sao:** Trong buổi làm rõ (`Q-01`), BA đề xuất 3 lựa chọn (`Trực tiếp / Online / Bất kỳ`), nhưng thực tế bảng `appointments` của hệ thống chỉ có 2 giá trị (`in_person`, `online`).
- **Như nào:** Khi chọn `"Bất kỳ"`, hệ thống lưu `NULL` và khi tạo lịch vẫn phải mặc định về `in_person`.
- **Ở đâu:** `medbook/public/index.html` (`#wlVisitType`), `medbook/public/js/views/waitingListView.js`, `spec.md`, `requirement-clarification.md`.
- **Khi nào:** Khi mở form đăng ký danh sách chờ của Patient.
- **Sửa như nào:** Bỏ option `"Bất kỳ"`, chỉ giữ 2 lựa chọn `Trực tiếp` (mặc định) và `Online` đồng nhất với luồng đặt lịch gốc.
- **Lỗi ở bước nào SDD:** **Clarify (`requirement-clarification.md`)** — chưa đối chiếu sát với schema `appointments.type` hiện có.
- **Giải pháp cho SDD:** Khi làm rõ các trường enum/dropdown, luôn đối chiếu trực tiếp với `data-model` / schema hiện tại của hệ thống.

---

## 2. Dropdown Bác sĩ không lọc theo Chuyên khoa & không disable khi chưa chọn Chuyên khoa

- **Lỗi gì:** Khi chưa chọn Chuyên khoa, dropdown Bác sĩ vẫn mở và cho phép chọn bác sĩ thuộc chuyên khoa khác.
- **Vì sao:** `spec.md` chỉ mô tả từng trường độc lập (*"chọn Chuyên khoa, tùy chọn Bác sĩ"*), không nêu trạng thái ban đầu và quan hệ phụ thuộc giữa 2 dropdown.
- **Như nào:** `loadWaitingListOptions()` load toàn bộ bác sĩ vào `#wlDoctor` một lần duy nhất.
- **Ở đâu:** `medbook/public/js/views/waitingListView.js` (`loadWaitingListOptions`).
- **Khi nào:** Khi mở form đăng ký danh sách chờ của Patient.
- **Sửa như nào:** Disable `#wlDoctor` khi chưa chọn Chuyên khoa (`-- Chọn chuyên khoa trước --`); khi chọn Chuyên khoa thì mở và lọc chỉ các bác sĩ thuộc chuyên khoa đó.
- **Lỗi ở bước nào SDD:** **Specify (`spec.md`) & Review UI** — thiếu mô tả *trạng thái ban đầu* và *ràng buộc phụ thuộc (cascading dropdown)*.
- **Giải pháp cho SDD:** Bổ sung quy tắc lọc phụ thuộc vào `constitution.md` (UI/UX Rule 1) và luôn kiểm tra 3 ý cho mọi form nhiều `<select>`: *trạng thái ban đầu*, *điều kiện enable/disable*, *quy tắc lọc theo trường cha*.

---

## 3. Droplist điều phối Staff hiện `undefined` & nút "Gán vào slot" bị đẩy xuống dòng

- **Lỗi gì:** Các option trong droplist chọn slot của Staff hiển thị `undefined`, và nút `Gán vào slot` bị rớt xuống dòng dưới.
- **Vì sao:**
  1. UI đoán tên field là `doctor_name` / `start_time` thay vì kiểm tra contract thực tế của `GET /api/slots`.
  2. Ô `<td>` dùng `flex-wrap: wrap` (dành cho form) khiến nút bị đẩy xuống dòng khi `<select>` rộng.
- **Như nào:** Chuỗi hiển thị bị `undefined - YYYY-MM-DD (HH:MM)` và layout bảng bị vỡ hàng.
- **Ở đâu:** `medbook/public/js/views/waitingListView.js` (`loadStaffWaitingList`).
- **Khi nào:** Khi Staff mở bảng **Điều phối danh sách chờ**.
- **Sửa như nào:** Đọc an toàn `s.doctor_name || s.doctorName`, `s.start_time || s.startTime`; bọc nút và `<select>` trong `flex-wrap: nowrap; align-items: center; white-space: nowrap`.
- **Lỗi ở bước nào SDD:** **Plan (`plan.md`)** — thiếu mục đối chiếu **API Contract** của endpoint có sẵn (`GET /api/slots`).
- **Giải pháp cho SDD:** Mọi endpoint cũ được UI tái sử dụng phải được ghi rõ tên field trả về trong `plan.md` trước khi code UI.

---

## 4. Droplist điều phối Staff quá dài & không lọc theo Ngày / Chuyên khoa / Bác sĩ

- **Lỗi gì:** Droplist gán slot của Staff hiển thị toàn bộ slot trống của mọi ngày, mọi chuyên khoa và mọi bác sĩ.
- **Vì sao:** Chưa quy định điều kiện lọc dữ liệu cho droplist ở bảng điều phối Staff trong `spec.md`.
- **Như nào:** Mỗi dòng chờ đều hiển thị cả các slot không liên quan đến ngày mong muốn hoặc chuyên khoa của bệnh nhân.
- **Ở đâu:** `medbook/public/js/views/waitingListView.js` (`loadStaffWaitingList`).
- **Khi nào:** Khi Staff xem bảng điều phối danh sách chờ.
- **Sửa như nào:** Lọc `availableSlots` theo đúng `ngày mong muốn` + `chuyên khoa` + `bác sĩ (nếu có chọn)` của từng dòng; rút gọn hiển thị thành `HH:MM · Tên bác sĩ`; nếu chưa có slot phù hợp thì hiện `"Chưa có slot phù hợp"`.
- **Lỗi ở bước nào SDD:** **Specify (`spec.md`)** — thiếu *UI Data & Filter Contract* cho bảng điều phối.
- **Giải pháp cho SDD:** Với mọi `<select>` trên UI, `spec.md` phải ghi rõ **nguồn dữ liệu + điều kiện lọc + thông báo khi rỗng**.

---

## 5. Lệch múi giờ UTC+7 khi so sánh ngày của Slot

- **Lỗi gì:** Ngày mong muốn của bệnh nhân và ngày của slot bác sĩ bị lệch nhau 1 ngày khi lọc trên UI.
- **Vì sao:** `GET /api/slots` trả `date` dạng ISO UTC (ví dụ `2026-12-23T17:00:00.000Z` cho ngày `2026-12-24` ở UTC+7), nên cắt `.slice(0, 10)` lấy nhầm ngày UTC.
- **Như nào:** Slot ngày `24/12` bị hiểu thành `23/12` nên không khớp với `desired_date = 2026-12-24`.
- **Ở đâu:** `medbook/public/js/views/waitingListView.js` (`loadStaffWaitingList`).
- **Khi nào:** Khi lọc `availableSlots` theo `desired_date` trên trình duyệt ở múi giờ UTC+7.
- **Sửa như nào:** Viết hàm `toLocalDateStr()` chuyển chuỗi ISO về `YYYY-MM-DD` theo giờ local trước khi so sánh.
- **Lỗi ở bước nào SDD:** **Plan (`plan.md`)** — bỏ sót lưu ý múi giờ `UTC+7` đã được cảnh báo trong `context/boi-canh-chung/07-phi-chuc-nang-va-cau-hinh.md`.
- **Giải pháp cho SDD:** Đưa quy chuẩn xử lý ngày/giờ local (`UTC+7`) thành checklist bắt buộc khi thiết kế bất kỳ phép so sánh ngày nào.

---

## 6. Cho phép đăng ký danh sách chờ khi vẫn còn khung giờ trống

- **Lỗi gì:** Bệnh nhân vẫn đăng ký được vào danh sách chờ dù ngày/chuyên khoa/bác sĩ đó đang có slot trống (`available`).
- **Vì sao:** `spec.md` (US1) thiếu điều kiện tiên quyết (Precondition) kiểm tra hết slot trống trước khi cho vào danh sách chờ.
- **Như nào:** `registerWaitingList` chỉ kiểm tra ngày `>= hôm nay` và `1 mục chờ / ngày`, không kiểm tra bảng `slots`.
- **Ở đâu:** `medbook/specs/001-waiting-list/spec.md`, `medbook/src/repositories/waitingListRepository.js` (`hasAvailableSlot`), `medbook/src/services/waitingListService.js` (`registerWaitingList`).
- **Khi nào:** Khi bệnh nhân bấm **Đăng ký chờ** cho ngày/bác sĩ vẫn còn lịch trống.
- **Sửa như nào:** Bổ sung `BR-WL-13` vào `spec.md`; thêm `hasAvailableSlot()` ở Repository và chặn ở Service với mã `409` (`"Hiện vẫn còn khung giờ trống phù hợp, vui lòng đặt lịch trực tiếp"`).
- **Lỗi ở bước nào SDD:** **Clarify & Specify (`spec.md`)** — thiếu **Precondition** của Use Case đăng ký danh sách chờ.
- **Giải pháp cho SDD:** Khi viết mỗi User Story/Use Case, luôn kiểm tra đủ 3 phần: *Precondition (Điều kiện tiên quyết)* → *Main Flow* → *Postcondition*.

---

## 7. Thông báo đề xuất (Offer) cho Patient chưa đủ nổi bật

- **Lỗi gì:** Đề xuất khung giờ trống chỉ hiển thị dạng bảng nhỏ ở cuối trang, dễ bị bỏ sót.
- **Vì sao:** `spec.md` (US5) mới yêu cầu hiển thị thông báo trên web mà chưa đặc tả mức độ nổi bật (Modal Popup).
- **Như nào:** Bệnh nhân phải cuộn xuống mục Danh sách chờ mới thấy đề xuất đang giữ chỗ có thời hạn 15 phút.
- **Ở đâu:** `medbook/public/index.html` (`#offerModal`), `medbook/public/js/views/waitingListView.js`.
- **Khi nào:** Khi Patient có đề xuất ở trạng thái `pending`.
- **Sửa như nào:** Bổ sung Modal Popup tự động bật khi có offer `pending` với đầy đủ thông tin (Bác sĩ, Chuyên khoa, Ngày & Giờ, Thời gian còn lại) và 3 nút (`Đồng ý đặt lịch`, `Từ chối`, `Để sau`).
- **Lỗi ở bước nào SDD:** **Specify (`spec.md`)** — thiếu yêu cầu về *mức độ ưu tiên hiển thị (UI prominence)* cho thông báo khẩn có thời hạn.
- **Giải pháp cho SDD:** Với các thông báo có thời hạn ngắn (timeout), cần ghi rõ trong `spec.md` hình thức hiển thị bắt buộc (Modal Popup / Banner đầu trang).

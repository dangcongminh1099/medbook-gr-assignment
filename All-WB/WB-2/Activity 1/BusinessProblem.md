# Business Problem Canvas — Dynamic Appointment Rescheduling & Waiting List Management

> **Dự án:** MedBook  
> **Giai đoạn:** Activity 1 — AI-Driven Requirement Discovery  
> **Vai trò thực hiện:** Senior Business Analyst (AI) & Stakeholder / Product Owner (Human)  
> **Trạng thái:** Chờ Human Checkpoint phê duyệt  

---

## 1. Business Context từ hiện trạng hệ thống MedBook

### 1.1. Hệ thống MedBook hiện tại
* **Chức năng đang vận hành:**
  * Quản lý bệnh nhân, quản lý danh mục bác sĩ và chuyên khoa.
  * Đặt lịch khám (`in_person` hoặc `online`), xem "Lịch của tôi", hủy lịch khám.
  * Nhân viên y tế: Quản lý slot khám theo ngày (thêm slot, mở lại slot, đánh dấu bận), xem danh sách lịch hẹn, xác nhận lịch (`booked` → `confirmed`), hủy lịch của bất kỳ bệnh nhân nào.
  * Dashboard metrics: Số lịch khám, lịch chờ xác nhận, số slot còn trống.
* **Actors & Quyền hạn hiện có:**
  * **Patient (Bệnh nhân):** Đăng nhập tài khoản demo; tìm bác sĩ/chuyên khoa; xem slot trống; đặt lịch; xem lịch cá nhân; chỉ được hủy lịch của chính mình.
  * **Staff (Nhân viên y tế):** Đăng nhập tài khoản demo; quản lý slot; xác nhận lịch khám; hủy lịch của bất kỳ bệnh nhân nào.
  * **Doctor (Bác sĩ):** Hiện tại là thực thể dữ liệu (Data), không có tài khoản đăng nhập vào hệ thống.
* **Cơ sở dữ liệu & Ràng buộc cốt lõi hiện có:**
  * 6 bảng PostgreSQL: `patients`, `users`, `specializations`, `doctors`, `slots`, `appointments`.
  * Ràng buộc partial unique index: `one_active_appointment_per_slot` — mỗi slot chỉ có duy nhất 1 lịch hẹn đang hoạt động (`status != 'cancelled'`).
  * Trạng thái slot: `available` (trống) hoặc `booked` (đã đặt).
  * Trạng thái appointment: `booked` (mới đặt) → `confirmed` (nhân viên xác nhận); hoặc `cancelled` (đã hủy - trạng thái cuối, không thể phục hồi).
  * **Ghi nhận thực tế khi chạy bản gốc:**
    * Hệ thống hiện tại cho phép bấm "Giữ chỗ" ngay cả khi giờ hiện tại đã quá giờ khám của slot. **Nguyên tắc triển khai:** Đây là chức năng mới, ưu tiên **thêm mới, không sửa các logic đặt lịch cũ** để bảo toàn 14 regression tests sẵn có; chỉ áp dụng kiểm tra điều kiện slot tương lai cho luồng **Waiting List & Offer Engine** mới.
    * Danh sách bác sĩ hiển thị tổng số slot trống (mọi ngày), nhưng khi bấm "Xem giờ" lại mặc định lọc theo ngày hôm nay (nếu slot nằm ở ngày khác sẽ báo không có giờ — giữ nguyên hành vi cũ, chỉ lưu ý chọn đúng ngày khi demo).

---

## 2. Thông tin liên quan trực tiếp tới bài toán mới

### 2.1. Quy trình hiện tại khi xuất hiện slot trống đột ngột
Khi một khung giờ khám bị trống (do bệnh nhân hủy lịch, bác sĩ đổi lịch, hoặc bệnh viện điều chỉnh kế hoạch):
1. Bệnh nhân hoặc nhân viên thực hiện hủy lịch hẹn (`appointment` chuyển sang `cancelled`, `slot` chuyển về `available`).
2. Slot khám trở thành slot trống (`available`).
3. **Thao tác thủ công:** Nhân viên bệnh viện phải tự rà soát danh sách bệnh nhân đang chờ hoặc liên hệ từng người theo ghi chép thủ công.
4. Nhân viên gọi điện/nhắn tin cho từng bệnh nhân để hỏi nhu cầu khám.
5. Nhân viên chờ và xử lý phản hồi từ bệnh nhân.
6. Nếu có người đồng ý: Nhân viên cập nhật lại lịch khám trên hệ thống và gửi thông báo xác nhận.

### 2.2. Các Pain Points thực tế
* **Đối với Bệnh nhân:**
  * Phải chờ đợi lâu để có lịch khám, dù thực tế trong ngày có nhiều khung giờ bị bỏ trống do người khác hủy nhưng không biết để đặt.
  * Không có kênh đăng ký xếp hàng chờ chính thức trên hệ thống.
* **Đối với Nhân viên y tế:**
  * Tốn rất nhiều thời gian và công sức để rà soát, so sánh và liên hệ thủ công từng người.
  * Dễ xảy ra sai sót khi điều phối (gọi trùng, nhầm lẫn thông tin, xung đột lịch).
  * Khối lượng công việc tăng vọt trong các khung giờ cao điểm.
* **Đối với Bác sĩ & Bệnh viện:**
  * Khung giờ khám bị bỏ trống (lãng phí thời gian và công suất phục vụ của bác sĩ).
  * Chất lượng dịch vụ y tế không ổn định, trải nghiệm của bệnh nhân giảm sút.

### 2.3. Mục tiêu nghiệp vụ (Business Goals)
Xây dựng chức năng **Dynamic Appointment Rescheduling & Waiting List Management** nhằm:
* Tự động xác định bệnh nhân phù hợp nhất trong danh sách chờ khi có slot trống.
* Tự động đề xuất khung giờ khám phù hợp cho bệnh nhân.
* Giảm thiểu tối đa thời gian điều phối thủ công của nhân viên.
* Tăng tỷ lệ sử dụng lịch khám (lấp đầy slot trống).
* Cải thiện trải nghiệm và sự hài lòng của bệnh nhân.

---

## 3. Business Problem Canvas

| Nội dung | Kết quả phân tích (Chỉ sử dụng thông tin từ Case Study) |
| :--- | :--- |
| **Business Problem**<br>*(Vấn đề nghiệp vụ hiện tại là gì?)* | Khi xuất hiện khung giờ khám trống (do hủy lịch, đổi lịch), quy trình điều phối lấp chỗ trống đang được nhân viên thực hiện hoàn toàn thủ công (rà soát, gọi điện, xử lý phản hồi), dẫn đến tốn thời gian, dễ sai sót và khung giờ khám vẫn bị bỏ trống lãng phí. |
| **Pain Points**<br>*(Những khó khăn chính của các bên?)* | • **Bệnh nhân:** Chờ đợi lâu, bỏ lỡ cơ hội khám sớm.<br>• **Nhân viên:** Quá tải công việc rà soát và gọi điện thủ công, áp lực điều phối sát giờ, dễ nhầm lẫn.<br>• **Bác sĩ & Bệnh viện:** Khung giờ khám bị bỏ trống, lãng phí tài nguyên y tế, chất lượng phục vụ không đồng đều. |
| **Business Goal**<br>*(Bệnh viện muốn đạt được điều gì?)* | Xây dựng chức năng **Dynamic Appointment Rescheduling & Waiting List Management** để: Tự động xác định bệnh nhân phù hợp; Đề xuất khung giờ khám phù hợp; Giảm thời gian điều phối; Tăng tỷ lệ sử dụng lịch khám; Cải thiện trải nghiệm bệnh nhân. |
| **Stakeholders**<br>*(Những bên nào bị ảnh hưởng?)* | • **Bệnh nhân (Patient):** Người đăng ký chờ và nhận cơ hội đổi lịch sớm.<br>• **Nhân viên y tế (Medical Staff):** Người quản lý, giám sát và xử lý điều phối.<br>• **Bác sĩ (Doctor):** Người có lịch khám được tối ưu công suất.<br>• **Quản trị viện (Admin / Bệnh viện):** Bên nâng cao hiệu suất và chất lượng dịch vụ. |
| **Expected Value**<br>*(Chức năng mới mang lại giá trị gì?)* | • Tối đa hóa công suất phục vụ của bác sĩ (giảm tỷ lệ slot trống).<br>• Rút ngắn thời gian xử lý của nhân viên từ hàng giờ xuống vài phút.<br>• Bệnh nhân được khám sớm hơn, minh bạch và thuận tiện hơn. |
| **In Scope**<br>*(Nội dung nằm trong phạm vi thay đổi)* | • Quản lý danh sách chờ (bệnh nhân đăng ký vào danh sách chờ khám).<br>• Tự động kích hoạt khi có slot trống khả dụng.<br>• Khớp nối bệnh nhân theo tiêu chí: mức độ ưu tiên y tế, thời gian chờ, sự phù hợp chuyên khoa/bác sĩ.<br>• Gửi đề xuất slot cho bệnh nhân kèm thời hạn phản hồi trong $X$ phút.<br>• Chuyển sang bệnh nhân tiếp theo nếu bị từ chối hoặc hết hạn.<br>• Xử lý xung đột lịch và gửi thông báo xác nhận. |
| **Out of Scope**<br>*(Nội dung chưa xử lý trong phiên bản này)* | • Thuật toán AI Machine Learning dự đoán xác suất bệnh nhân sẽ hủy lịch `[Cần xác nhận]`.<br>• Tích hợp cổng thanh toán trực tuyến hoặc hoàn cọc tự động `[Cần xác nhận]`.<br>• Tích hợp hệ thống tổng đài cuộc gọi tự động / SMS Brandname bên thứ 3 (chỉ dùng kênh thông báo hệ thống/demo) `[Cần xác nhận]`. |
| **Constraints**<br>*(Các ràng buộc cần tuân thủ)* | • Giữ nguyên hành vi của 16 API endpoints hiện có và 14 integration tests hiện có phải luôn pass.<br>• Không thêm dependency runtime ngoài `express` và `pg`.<br>• Tuân thủ kiến trúc phân lớp: Route → Service → Repository.<br>• SQL thuần tham số hóa ($1, $2), tuyệt đối không dùng ORM.<br>• Đảm bảo an toàn đồng thời: Đổi trạng thái slot phải trong Transaction với Row-lock (`SELECT FOR UPDATE`), chỉ mục duy nhất làm lớp phòng thủ cuối cùng chống trùng lịch.<br>• Quyền sở hữu dữ liệu phải kiểm tra ở tầng Service. |
| **Success Criteria**<br>*(Làm sao biết giải pháp thành công?)* | • Slot trống sau khi hủy lịch được tự động kết nối với bệnh nhân trong danh sách chờ mà nhân viên không cần gọi điện thủ công từng người.<br>• Tỷ lệ slot khám bị lãng phí do hủy lịch giảm xuống.<br>• 100% không phát sinh lỗi trùng lịch (không có 2 bệnh nhân cùng xác nhận 1 slot).<br>• 14 test tích hợp cũ vẫn pass 100%. |

---

## 4. Các giả định và thông tin còn thiếu [Cần xác nhận]

1. **[Cần xác nhận] Thời gian chờ phản hồi ($X$ phút):** Tài liệu yêu cầu nêu bệnh nhân phản hồi trong "$X$ phút", cần chốt con số cụ thể (ví dụ: 15 phút, 30 phút, hay thay đổi tùy theo khoảng cách tới giờ khám).
2. **[Cần xác nhận] Cơ chế gán "Mức độ ưu tiên y tế":** Ai là người quyết định mức ưu tiên này (Bệnh nhân tự chọn khi đăng ký, hay Nhân viên y tế/Bác sĩ sàng lọc trước)? Có bao nhiêu mức ưu tiên (ví dụ: Cấp cứu/Khẩn cấp/Bình thường)?
3. **[Cần xác nhận] Quy tắc xử lý khi từ chối hoặc Timeout:** Bệnh nhân từ chối hoặc không phản hồi có bị xóa khỏi hàng chờ không, hay được giữ nguyên thứ hạng cho các slot trống tiếp theo?
4. **[Cần xác nhận] Kênh thông báo:** Hệ thống sẽ thông báo đề xuất slot qua kênh nào trong phiên bản demo (Notification trong app web, email demo, hay giao diện riêng của Patient)?

---

## 5. Human Checkpoint

| Câu hỏi kiểm tra | Đánh giá sơ bộ của BA | Human xác nhận |
| :--- | :--- | :---: |
| **1. Business Context đã phản ánh đúng bài toán chưa?** | Đã bám sát hiện trạng MedBook, quy trình hủy lịch thủ công và mục tiêu của tính năng Dynamic Appointment Rescheduling & Waiting List Management. | [ ] Đạt |
| **2. Có thông tin nghiệp vụ quan trọng nào AI bỏ sót không?** | Đã bao phủ toàn bộ actors (Patient, Staff, Doctor), các luồng nghiệp vụ hiện có và 8 nguyên tắc kiến trúc bất biến. | [ ] Đạt |
| **3. Có giả định nào cần xác nhận với stakeholder?** | Đã đánh dấu 4 mục `[Cần xác nhận]` chính tại Mục 4 (Thời gian $X$ phút, Mức ưu tiên y tế, Trạng thái sau timeout/reject, Kênh thông báo). | [ ] Cần làm rõ ở Bước 2 |
| **4. Business Problem Canvas đã đủ để chuyển sang Requirement Clarification chưa?** | Đã đủ cơ sở thông tin và cấu trúc chuẩn để tiến hành phân tích Information Gaps ở Bước 2. | [ ] Đồng ý chuyển bước |

# Business Rules — MedBook System & Waiting List Management

> **Dự án:** MedBook  
> **Tài liệu:** Tổng hợp Quy tắc nghiệp vụ (Business Rules)  
> **Bao gồm:** 12 quy tắc hiện có (Kế thừa) + Các quy tắc mới cho tính năng Waiting List (Được chốt từ Requirement Clarification Log)  

---

## 1. Các Quy tắc nghiệp vụ hiện có (Kế thừa từ Hệ thống MedBook)

| Mã Rule | Nội dung Quy tắc nghiệp vụ | Nguồn / Ghi chú |
| :---: | :--- | :--- |
| **BR-01** | Một lịch khám chỉ thuộc về duy nhất 1 bác sĩ. | Hiện trạng hệ thống |
| **BR-02** | Một bệnh nhân không được phép đặt hai lịch khám trùng giờ với nhau. | Hiện trạng hệ thống |
| **BR-03** | Một slot khám tối đa chỉ dành cho 1 bệnh nhân tại một thời điểm. | DB constraint: partial unique index `one_active_appointment_per_slot` |
| **BR-04** | Lịch khám đã xác nhận (`confirmed`) phải được thông báo cho bác sĩ. | Hiện trạng hệ thống |
| **BR-05** | Nhân viên y tế (Staff) có quyền đổi lịch khám của bệnh nhân. | Quyền hạn Staff |
| **BR-06** | Bệnh nhân (Patient) chỉ có thể hủy lịch, không có quyền tự ý đổi lịch trực tiếp. | Quyền hạn Patient |
| **BR-07** | Chỉ đặt được slot đang ở trạng thái `available`; slot đã ở trạng thái `booked` hoặc `reserved` (đang giữ chỗ cho hàng chờ) sẽ bị từ chối (HTTP 409 Conflict). | API & Slot Service |
| **BR-08** | Đặt lịch thành công: appointment = `booked`, slot chuyển sang `booked`. Hủy lịch: appointment = `cancelled`, slot trở lại `available`. | Luồng hủy / đặt lịch |
| **BR-09** | Bệnh nhân chỉ được hủy lịch của chính mình; Nhân viên y tế được quyền hủy lịch của bất kỳ bệnh nhân nào. | Phân quyền bảo mật Service |
| **BR-10** | Chỉ nhân viên y tế mới có quyền xác nhận lịch (`booked` → `confirmed`); Tuyệt đối không thao tác trên lịch đã `cancelled` (trạng thái kết thúc). | Vòng đời Appointment |
| **BR-11** | Không mở lại (`available`) slot đang còn lịch hẹn hoạt động; muốn giải phóng slot bắt buộc phải hủy lịch hẹn trước. | Ràng buộc an toàn dữ liệu |
| **BR-12** | Hệ thống chỉ có 2 vai trò đăng nhập: Bệnh nhân (`patient`) và Nhân viên (`staff`); Bác sĩ (`doctor`) là dữ liệu danh mục, không có tài khoản đăng nhập. | Kiến trúc người dùng |

---

## 2. Các Quy tắc nghiệp vụ mới (Chức năng Waiting List & Rescheduling)

*(Được chuẩn hóa từ các quyết định trong Requirement Clarification Log)*

| Mã Rule | Nội dung Quy tắc nghiệp vụ mới | Quyết định liên quan |
| :---: | :--- | :---: |
| **BR-WL-01** | **Điều kiện kích hoạt hàng chờ:** Khi một slot chuyển sang trạng thái `available` (do hủy lịch hoặc Staff mở lại) và cách giờ bắt đầu khám $\ge 30$ phút (Cut-off time), hệ thống tự động quét danh sách chờ để tìm ứng viên phù hợp. | Q6 |
| **BR-WL-02** | **Xử lý slot sát giờ (< 30 phút):** Nếu slot khả dụng khi còn dưới 30 phút tới giờ khám, không kích hoạt gửi đề xuất tự động mà hiển thị cảnh báo khẩn cấp trên Dashboard để Staff điều phối trực tiếp. | Q6 |
| **BR-WL-03** | **Tiêu chí lọc & xếp hạng ứng viên (Ranking Algorithm):**<br>- *Điều kiện lọc:* Khớp đúng bác sĩ yêu cầu (hoặc cùng chuyên khoa nếu `any_doctor = true`) và đúng ngày khám.<br>- *Thứ tự xếp hạng:* (1) Mức độ ưu tiên y tế (*High > Medium > Normal*); (2) Thời gian đăng ký vào hàng chờ sớm hơn (*FIFO - created_at ASC*). Xếp ngang nhau giữa chọn đích danh bác sĩ và `any_doctor = true`. | Q1, Q4, Q5 |
| **BR-WL-04** | **Thời hạn phản hồi đề xuất (Timeout) & Giới hạn Offer:** Mỗi bệnh nhân nhận được đề xuất có thời hạn tối đa **15 phút** để phản hồi Đồng ý (`Accept`) hoặc Từ chối (`Reject`). Trong 15 phút này, slot được tạm khóa (`reserved`) không để người khác nhận. Tại một thời điểm, mỗi yêu cầu chờ (và mỗi bệnh nhân trong cùng khung giờ) chỉ nhận tối đa **1 đề xuất đang chờ (`pending`)**. | Q2 |
| **BR-WL-05** | **Xử lý khi Từ chối hoặc Hết hạn:** Nếu bệnh nhân bấm Từ chối hoặc hết 15 phút không phản hồi, hệ thống ngay lập tức chuyển đề xuất tới bệnh nhân có thứ hạng kế tiếp. Bệnh nhân bị timeout quá 2 lần liên tiếp sẽ bị chuyển trạng thái sang `inactive`. | Q3 |
| **BR-WL-06** | **Chống xung đột lịch cá nhân & Offer trùng:** Hệ thống tự động bỏ qua ứng viên trong hàng chờ nếu ứng viên đó đã có một lịch khám đang hoạt động (`booked` hoặc `confirmed`) trùng giờ với slot đang đề xuất, hoặc đang có một đề xuất (`pending offer`) khác chưa phản hồi. | Q8 |
| **BR-WL-07** | **Quyền can thiệp thủ công (Manual Override):** Nhân viên y tế có quyền tạm dừng quy trình tự động của một slot để gán chỉ định trực tiếp cho trường hợp cấp cứu/đặc biệt. | Q9 |
| **BR-WL-08** | **Chuyển đổi trạng thái khi chấp nhận:** Khi bệnh nhân bấm Đồng ý trong thời hạn: Slot chính thức chuyển sang `booked`, một lịch hẹn mới được tạo ở trạng thái `booked`, yêu cầu trong danh sách chờ của bệnh nhân được đánh dấu `fulfilled`. | Q3, Q7 |

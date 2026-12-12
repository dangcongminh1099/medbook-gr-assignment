# Acceptance Criteria — Dynamic Appointment Rescheduling & Waiting List Management

> **Dự án:** MedBook  
> **Giai đoạn:** Activity 1 — Bước 4: Xây dựng Acceptance Criteria  
> **Căn cứ:** `UserStories.md`, `BusinessRules.md`, `RequirementClarification.md`  
> **Định dạng chuẩn:** Given – When – Then  
> **Phạm vi:** 03 User Stories cốt lõi nhất của hệ thống (US-01, US-10 & US-02, US-03 & US-11)  

---

## 1. User Story 1: US-01 — Bệnh nhân đăng ký vào danh sách chờ

> **User Story:** Là bệnh nhân, Tôi muốn đăng ký vào danh sách chờ khám khi một bác sĩ hoặc chuyên khoa đã hết slot trống, Để có cơ hội được hệ thống xếp lịch sớm nhất khi có người khác hủy lịch.

### Bảng Acceptance Criteria — US-01

| AC ID | Loại tình huống | Kịch bản Acceptance Criteria (Given – When – Then) |
| :---: | :---: | :--- |
| **AC-01-01** | **Happy Path** | **Given:** Bệnh nhân đã đăng nhập vào hệ thống MedBook, đang xem lịch của Bác sĩ A vào Ngày D và tất cả các slot trong ngày này đều đã có trạng thái `booked`.<br>**When:** Bệnh nhân chọn "Đăng ký vào hàng chờ" cho Bác sĩ A vào Ngày D và nhấn nút "Xác nhận đăng ký".<br>**Then:** Hệ thống ghi nhận yêu cầu vào hàng chờ với trạng thái `waiting`, mức ưu tiên mặc định là `Normal`, thời gian tạo `created_at` được ghi nhận chính xác theo giờ hệ thống; Hiển thị thông báo "Đăng ký danh sách chờ thành công" và yêu cầu xuất hiện trong mục "Lịch chờ của tôi". |
| **AC-01-02** | **Alternative Flow**<br>*(Chọn bất kỳ bác sĩ nào)* | **Given:** Bệnh nhân muốn khám Chuyên khoa X vào Ngày D nhưng không chỉ định đích danh Bác sĩ nào.<br>**When:** Bệnh nhân chọn "Đăng ký chờ bất kỳ bác sĩ nào thuộc Chuyên khoa X" vào Ngày D.<br>**Then:** Hệ thống tạo yêu cầu với cờ `any_doctor = true`, gắn với `specialization_id` của Chuyên khoa X; Yêu cầu này sẽ đủ điều kiện khớp với slot trống của bất kỳ bác sĩ nào trong chuyên khoa đó. |
| **AC-01-03** | **Conflict**<br>*(Đã có lịch trùng giờ)* | **Given:** Bệnh nhân đã có một lịch khám đang hoạt động (trạng thái `booked` hoặc `confirmed`) vào lúc 09:00 - 09:30 Ngày D ở một chuyên khoa khác.<br>**When:** Bệnh nhân đăng ký vào danh sách chờ cho một khung giờ cũng trong khoảng 09:00 - 09:30 Ngày D.<br>**Then:** Hệ thống chặn hành động và hiển thị thông báo lỗi: *"Bạn đã có lịch khám khác trong khung giờ này, không thể đăng ký trùng lịch (Quy tắc BR-02)"*. |
| **AC-01-04** | **Exception**<br>*(Slot vẫn còn trống)* | **Given:** Bác sĩ A vào Ngày D vẫn còn ít nhất một slot ở trạng thái `available`.<br>**When:** Bệnh nhân tìm cách gửi yêu cầu đăng ký vào danh sách chờ của ngày đó.<br>**Then:** Hệ thống không cho phép đăng ký chờ, hiển thị thông báo: *"Khung giờ khám vẫn còn slot trống khả dụng, vui lòng chọn đặt lịch trực tiếp"*. |
| **AC-01-05** | **Exception**<br>*(Đăng ký trùng lặp)* | **Given:** Bệnh nhân đã có 1 yêu cầu ở trạng thái `waiting` cho Bác sĩ A vào Ngày D.<br>**When:** Bệnh nhân tiếp tục gửi yêu cầu đăng ký chờ lần thứ 2 cho cùng Bác sĩ A vào Ngày D.<br>**Then:** Hệ thống từ chối yêu cầu và hiển thị cảnh báo: *"Bạn đã có tên trong danh sách chờ của bác sĩ này vào ngày đã chọn"*. |

---

## 2. User Story 2: US-10 & US-02 — Tự động quét hàng chờ, chọn ứng viên và gửi đề xuất

> **User Story:** Là hệ thống MedBook, Tôi muốn tự động quét danh sách chờ và chọn ứng viên phù hợp nhất (theo ưu tiên y tế → thời gian đăng ký → không trùng lịch) ngay khi một slot chuyển sang `available`, Để gửi lời mời nhận slot kèm đồng hồ đếm ngược 15 phút mà không cần nhân viên can thiệp thủ công.

### Bảng Acceptance Criteria — US-10 & US-02

| AC ID | Loại tình huống | Kịch bản Acceptance Criteria (Given – When – Then) |
| :---: | :---: | :--- |
| **AC-10-01** | **Happy Path** | **Given:** Bệnh nhân B (mức ưu tiên `High`, đăng ký lúc 08:00) đang đứng đầu danh sách chờ của Bác sĩ A. Slot S (09:00 - 09:30 ngày mai) của Bác sĩ A vừa chuyển sang `available` (do bệnh nhân trước hủy lịch, cách giờ khám > 30 phút).<br>**When:** Hệ thống tự động kích hoạt tiến trình quét hàng chờ cho Slot S.<br>**Then:** Hệ thống tạm khóa Slot S sang trạng thái `reserved` (dùng transaction + row-lock), tạo một bản ghi đề xuất cho Bệnh nhân B với thời hạn phản hồi đúng 15 phút; Giao diện Web của Bệnh nhân B hiển thị pop-up đề xuất nhận slot kèm đồng hồ đếm ngược 15 phút. |
| **AC-10-02** | **Alternative Flow**<br>*(Cùng mức ưu tiên - FIFO)* | **Given:** Bệnh nhân B1 (ưu tiên `Normal`, đăng ký lúc 08:00) và Bệnh nhân B2 (ưu tiên `Normal`, đăng ký lúc 08:30) cùng chờ Bác sĩ A.<br>**When:** Slot S của Bác sĩ A trở nên khả dụng.<br>**Then:** Hệ thống chọn Bệnh nhân B1 để gửi đề xuất trước vì có thời gian đăng ký sớm hơn (áp dụng quy tắc FIFO theo BR-WL-03). |
| **AC-10-03** | **Conflict**<br>*(Bệnh nhân top 1 bận lịch khác)* | **Given:** Bệnh nhân B1 đứng đầu danh sách chờ nhưng đã có lịch khám khác trùng vào khung giờ của Slot S.<br>**When:** Hệ thống kiểm tra điều kiện ứng viên trước khi gửi đề xuất.<br>**Then:** Hệ thống tự động bỏ qua Bệnh nhân B1, ghi log *"Loại trừ do trùng lịch cá nhân (BR-WL-06)"*, và gửi đề xuất cho ứng viên hợp lệ kế tiếp (Bệnh nhân B2). |
| **AC-10-04** | **Exception**<br>*(Danh sách chờ rỗng)* | **Given:** Bác sĩ A có Slot S chuyển sang `available`, nhưng danh sách chờ của Bác sĩ A không có bệnh nhân nào.<br>**When:** Tiến trình quét hàng chờ thực thi.<br>**Then:** Hệ thống ghi log "Không có ứng viên trong hàng chờ", giữ nguyên trạng thái Slot S là `available` trên hệ thống để bệnh nhân vãng lai có thể đặt lịch tự do. |
| **AC-10-05** | **Exception**<br>*(Slot sát giờ khám < 30 phút)* | **Given:** Slot S bị hủy khi chỉ còn 20 phút nữa là đến giờ khám (< 30 phút Cut-off time).<br>**When:** Sự kiện hủy lịch hoàn tất.<br>**Then:** Hệ thống KHÔNG kích hoạt bộ đếm tự động 15 phút gửi cho bệnh nhân (tuân thủ BR-WL-02); Thay vào đó, hệ thống bắn cảnh báo khẩn cấp lên Dashboard của Nhân viên y tế để Staff gọi điện trực tiếp. |
| **AC-10-06** | **Alternative Flow**<br>*(Ưu tiên y tế cao hơn vượt lên trước FIFO)* | **Given:** Bệnh nhân B1 (`Normal`, đăng ký lúc 08:00) và Bệnh nhân B2 (`High`, đăng ký lúc 08:30) cùng chờ Bác sĩ A.<br>**When:** Slot S của Bác sĩ A chuyển sang `available`.<br>**Then:** Hệ thống chọn **Bệnh nhân B2** để gửi đề xuất trước vì mức độ ưu tiên y tế (`High > Normal`) được xét trước thời gian đăng ký theo `BR-WL-03`. |
| **AC-10-07** | **Alternative Flow**<br>*(Đích danh bác sĩ vs `any_doctor`)* | **Given:** Bệnh nhân B1 (`Normal`, chọn `any_doctor = true` cùng chuyên khoa, đăng ký lúc 08:00) và Bệnh nhân B2 (`Normal`, chọn đích danh Bác sĩ A, đăng ký lúc 08:30).<br>**When:** Slot S của Bác sĩ A chuyển sang `available`.<br>**Then:** Hệ thống chọn **Bệnh nhân B1** để gửi đề xuất trước vì khi cùng mức ưu tiên, hệ thống xếp hạng ngang nhau theo `FIFO` (không phân biệt đích danh hay `any_doctor` theo `BR-WL-03`). |
| **AC-10-08** | **Conflict**<br>*(Ứng viên đang có pending offer khác)* | **Given:** Bệnh nhân B1 (`any_doctor = true`) đang đứng đầu hàng chờ nhưng đang có một đề xuất (`pending offer`) khác từ Bác sĩ C chưa hết hạn 15 phút.<br>**When:** Slot S của Bác sĩ A chuyển sang `available` và hệ thống quét hàng chờ.<br>**Then:** Hệ thống bỏ qua Bệnh nhân B1 (tuân thủ `BR-WL-04` và `BR-WL-06`) và gửi đề xuất Slot S cho ứng viên hợp lệ kế tiếp. |
| **AC-10-06** | **Alternative Flow**<br>*(Ưu tiên y tế cao hơn thắng FIFO)* | **Given:** Bệnh nhân B1 (mức ưu tiên `Normal`, đăng ký lúc 08:00) và Bệnh nhân B2 (mức ưu tiên `High`, đăng ký lúc 09:00) cùng chờ Bác sĩ A.<br>**When:** Slot S của Bác sĩ A trở nên khả dụng.<br>**Then:** Hệ thống xét mức độ ưu tiên y tế trước thời gian đăng ký (tuân thủ BR-WL-03: `High > Medium > Normal`, sau đó mới xét FIFO), do đó chọn **Bệnh nhân B2** (`High`) để gửi đề xuất trước dù đăng ký muộn hơn. |

---

## 3. User Story 3: US-03 & US-11 — Phản hồi đề xuất (Đồng ý, Từ chối, Timeout) và Chuyển tiếp

> **User Story:** Là bệnh nhân nhận được đề xuất slot, Tôi muốn thực hiện xác nhận "Đồng ý" hoặc "Từ chối" ngay trên giao diện; và Là hệ thống, Tôi muốn tự động chuyển tiếp đề xuất sang bệnh nhân kế tiếp nếu hết 15 phút hoặc bị từ chối, Để lịch khám được lấp đầy nhanh nhất có thể.

### Bảng Acceptance Criteria — US-03 & US-11

| AC ID | Loại tình huống | Kịch bản Acceptance Criteria (Given – When – Then) |
| :---: | :---: | :--- |
| **AC-03-01** | **Happy Path**<br>*(Bệnh nhân bấm Đồng ý)* | **Given:** Bệnh nhân B đang nhận được đề xuất cho Slot S và thời gian phản hồi còn lại là 08 phút (> 0).<br>**When:** Bệnh nhân B nhấn nút "Đồng ý nhận lịch khám".<br>**Then:** Hệ thống thực thi giao dịch cơ sở dữ liệu: Chuyển Slot S sang `booked`, tạo lịch hẹn mới cho Bệnh nhân B ở trạng thái `booked`, cập nhật trạng thái chờ của Bệnh nhân B thành `fulfilled`; Gửi thông báo xác nhận thành công và hiển thị lịch mới trong "Lịch khám của tôi". |
| **AC-03-02** | **Alternative Flow**<br>*(Bệnh nhân bấm Từ chối)* | **Given:** Bệnh nhân B đang nhận được đề xuất cho Slot S.<br>**When:** Bệnh nhân B nhấn nút "Từ chối".<br>**Then:** Hệ thống ghi nhận trạng thái đề xuất là `rejected`, hủy tạm khóa Slot S; Ngay lập tức tự động quét danh sách chờ (**loại trừ các ứng viên đã có đề xuất `rejected` hoặc `expired` cho chính Slot S này**) và gửi đề xuất mới cho ứng viên có thứ hạng kế tiếp (Bệnh nhân C) kèm thời hạn 15 phút mới. |
| **AC-03-03** | **Timeout**<br>*(Không phản hồi quá 15 phút)* | **Given:** Bệnh nhân B nhận được đề xuất cho Slot S nhưng không thực hiện bất kỳ thao tác nào sau 15 phút (đồng hồ đếm ngược về 00:00).<br>**When:** Bộ đếm thời gian của hệ thống hết hạn (Trigger Timeout).<br>**Then:** Hệ thống tự động chuyển trạng thái đề xuất thành `expired`, tăng số lần timeout của Bệnh nhân B lên 1; Tự động quét danh sách chờ (**loại trừ các ứng viên đã có đề xuất `rejected` hoặc `expired` cho chính Slot S này**) để chuyển đề xuất Slot S sang ứng viên tiếp theo. |
| **AC-03-04** | **Timeout**<br>*(Bị quá hạn lần thứ 2 liên tiếp)* | **Given:** Bệnh nhân B đã từng bị 1 lần timeout trước đó, và tiếp tục để timeout lần thứ 2 đối với một đề xuất slot khác.<br>**When:** Hệ thống ghi nhận lần timeout thứ 2.<br>**Then:** Hệ thống cập nhật trạng thái của Bệnh nhân B trong danh sách chờ thành `inactive` (tuân thủ BR-WL-05) và gửi thông báo: *"Yêu cầu chờ của bạn tạm ngừng kích hoạt do 2 lần không phản hồi"*. |
| **AC-03-05** | **Conflict / Race Condition**<br>*(Tranh chấp thao tác)* | **Given:** Nhân viên y tế vừa thực hiện Manual Override để gán Slot S cho một ca cấp cứu, đúng lúc Bệnh nhân B bấm nút "Đồng ý" trên màn hình.<br>**When:** Yêu cầu của Bệnh nhân B gửi đến Server.<br>**Then:** Nhờ cơ chế Database Transaction và Row-lock, hệ thống từ chối cập nhật của Bệnh nhân B với mã HTTP 409 Conflict; Trả về thông báo lỗi thân thiện: *"Khung giờ này vừa được điều phối ưu tiên cho trường hợp khẩn cấp, hệ thống sẽ ưu tiên giữ chỗ cho bạn ở slot trống tiếp theo"*; Trạng thái chờ của Bệnh nhân B vẫn được giữ nguyên ở mức ưu tiên cao nhất. |

---

## 4. Human Checkpoint (Nghiệm thu Bước 4)

- [x] **Bao phủ đầy đủ các luồng nghiệp vụ:** Happy Path, Alternative Flow, Exception, Timeout, Conflict, Race Condition.
- [x] **Cấu trúc chuẩn Given – When – Then:** Mỗi kịch bản đều có điều kiện tiền đề, hành động kích hoạt và kết quả đầu ra quan sát/kiểm thử được.
- [x] **Nhất quán với Business Rules:** Tuân thủ 100% các quy tắc BR-01 đến BR-12 và BR-WL-01 đến BR-WL-08.
- [x] **Sẵn sàng chuyển bước:** Cung cấp đầy đủ căn cứ kiểm thử để chuyển sang Bước 5 (Requirement Review & Gap Analysis).

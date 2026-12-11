# Requirement Clarification — Dynamic Appointment Rescheduling & Waiting List Management

> **Vai trò:** Senior Business Analyst  
> **Task Goal:** Làm rõ các yêu cầu còn thiếu của chức năng Dynamic Appointment Rescheduling & Waiting List Management trước khi xây dựng User Stories.  
> **Nguyên tắc:** Không đề xuất giải pháp kỹ thuật. Không sinh User Stories. Không giả định Business Rules chưa được xác nhận.  

---

## 1. Phân tích Business Context liên quan đến bài toán mới
Từ tài liệu bối cảnh hệ thống MedBook (`BusinessProblem.md` và `context/boi-canh-chung/`):
* Hệ thống hiện chỉ hỗ trợ quy trình đặt/hủy lịch cơ bản giữa 2 vai trò (`patient`, `staff`). Bác sĩ là dữ liệu, không có đăng nhập.
* Khi slot khám bị hủy đột ngột, slot trở về `available`. Bệnh viện có nhiều bệnh nhân đang chờ khám nhưng không có cơ chế tự động kết nối. Nhân viên y tế phải làm thủ công: rà soát danh sách, gọi điện thoại/nhắn tin từng người, đối chiếu phản hồi, cập nhật lịch.
* Việc điều phối thủ công dẫn đến slot bị bỏ trống lãng phí, bệnh nhân chờ lâu, nhân viên quá tải và dễ sai sót.
* Bệnh viện muốn có tính năng: Tự động phát hiện slot trống $\rightarrow$ kết nối danh sách chờ $\rightarrow$ gửi đề xuất $\rightarrow$ chờ bệnh nhân phản hồi trong $X$ phút $\rightarrow$ chuyển tiếp nếu từ chối/timeout $\rightarrow$ thông báo và chống xung đột lịch.

---

## 2. Xác định các khoảng trống thông tin (Information Gaps)
So sánh giữa bối cảnh hiện có và yêu cầu chức năng mới, phát hiện các Information Gaps trọng yếu:
1. **Gap về tiêu chí lựa chọn bệnh nhân:** Yêu cầu nêu "mức độ ưu tiên y tế, thời gian chờ, sự phù hợp bác sĩ/chuyên khoa", nhưng chưa có thang đo ưu tiên y tế, chưa có quy tắc xử lý khi trùng độ ưu tiên (tie-breaking rule), và chưa rõ phạm vi chọn bác sĩ đích danh hay chuyên khoa.
2. **Gap về thời gian phản hồi:** Yêu cầu để ngỏ con số "$X$ phút". Chưa rõ thời gian này cố định hay thay đổi khi slot sát giờ khám.
3. **Gap về trạng thái và luồng sau Timeout / Từ chối:** Bệnh nhân từ chối hoặc hết hạn có bị gỡ khỏi hàng chờ vĩnh viễn không? Tối đa bao nhiêu lần timeout?
4. **Gap về trường hợp slot sát giờ khám (Cut-off Time):** Nếu slot trống trước giờ khám chỉ 15–30 phút, quy trình tự động chờ phản hồi có gây lãng phí slot không?
5. **Gap về kênh thông báo và hiển thị:** Chưa rõ phương thức gửi đề xuất và nhận phản hồi cho bệnh nhân trong môi trường demo của MedBook.
6. **Gap về xung đột lịch cá nhân:** Chưa có quy tắc xử lý khi một bệnh nhân trong hàng chờ đang có lịch khám khác trùng giờ.
7. **Gap về quyền hạn can thiệp của nhân viên (Manual Override):** Chưa rõ nhân viên y tế có quyền can thiệp chỉ định thủ công slot cho ca cấp cứu/đặc biệt hay không.

---

## 3. Bảng Requirement Clarification Log (Chi tiết câu hỏi làm rõ với Stakeholder)

| ID | Thiếu thông tin gì | Câu hỏi cần làm rõ | Vì sao thông tin này quan trọng | Stakeholder nào nên xác nhận | Câu trả lời / Quyết định của Stakeholder | Status |
| :---: | :--- | :--- | :--- | :---: | :--- | :---: |
| **Q1** | Thang đo và quyền gán mức độ ưu tiên y tế | Mức độ ưu tiên y tế gồm những cấp độ nào, và ai có thẩm quyền thiết lập khi bệnh nhân vào danh sách chờ? | Quyết định trực tiếp thuật toán xếp hạng; nếu để bệnh nhân tự khai sẽ có nguy cơ khai khống để được ưu tiên, còn nếu không có thang đo thì hệ thống không thể so sánh. | **Medical Staff / Bác sĩ** | Gồm 3 cấp độ: **Cao (High) / Trung bình (Medium) / Tiêu chuẩn (Normal)**. Do Nhân viên y tế (Medical Staff) thẩm định và thiết lập. | **Answered** |
| **Q2** | Thời hạn phản hồi ($X$ phút) | Bệnh nhân có chính xác bao nhiêu phút để phản hồi chấp nhận hoặc từ chối đề xuất slot trống? | Cần một hằng số thời gian rõ ràng để lập trình bộ đếm ngược (countdown timer) và tự động kích hoạt chuyển người tiếp theo khi hết giờ. | **Medical Staff / Ban quản lý BV** | Mặc định là **15 phút**. | **Answered** |
| **Q3** | Số phận bệnh nhân sau khi Từ chối hoặc Timeout | Bệnh nhân từ chối hoặc để quá hạn phản hồi thì trạng thái trong danh sách chờ được xử lý thế nào? Có bị xóa vĩnh viễn không? | Nếu xóa ngay thì thiệt thòi cho bệnh nhân chỉ vì bận một thời điểm; nếu không xử lý thì bệnh nhân không quan tâm sẽ làm nghẽn hàng chờ của các đợt tiếp theo. | **Product Owner / Medical Staff** | Không xóa vĩnh viễn ngay; hệ thống bỏ qua slot hiện tại và chuyển người tiếp theo. Cho phép tối đa 2 lần timeout liên tiếp trước khi chuyển trạng thái sang `inactive`. | **Answered** |
| **Q4** | Quy tắc xử lý khi trùng độ ưu tiên (Tie-breaking Rule) | Nếu có nhiều bệnh nhân cùng mức ưu tiên y tế thì ưu tiên theo tiêu chí nào tiếp theo? | Đảm bảo tính công bằng, minh bạch và thuật toán luôn ra được kết quả ứng viên duy nhất (deterministic). | **Medical Staff / BA** | Ưu tiên theo thời gian đăng ký vào danh sách chờ sớm hơn (**FIFO - First In, First Out** dựa trên `created_at`). | **Answered** |
| **Q5** | Phạm vi phù hợp Bác sĩ vs Chuyên khoa | Bệnh nhân đăng ký chờ Bác sĩ A, nếu có slot trống của Bác sĩ B cùng chuyên khoa thì có gửi đề xuất không? | Xác định biên độ khớp nối của hệ thống: quá hẹp thì khó lấp đầy slot trống, quá rộng thì bệnh nhân từ chối nhiều do không đúng bác sĩ mong muốn. | **Medical Staff / Bệnh nhân** | Mặc định chỉ khớp đúng Bác sĩ và Chuyên khoa đã đăng ký; chỉ mở rộng sang bác sĩ khác nếu bệnh nhân tích chọn "Bất kỳ bác sĩ nào cùng chuyên khoa". | **Answered** |
| **Q6** | Quy tắc xử lý slot trống sát giờ khám (Cut-off Time) | Nếu slot bị hủy cách giờ khám dưới 30 phút, hệ thống có chạy quy trình tự động chờ 15 phút không? | Nếu slot trống sát giờ mà vẫn chờ phản hồi 15 phút thì bệnh nhân nhận lời cũng không kịp di chuyển tới viện, slot chắc chắn bị lãng phí. | **Medical Staff** | Thiết lập thời gian chốt (Cut-off): Nếu slot trống cách giờ khám **< 30 phút**, không chạy quy trình tự động mà đẩy cảnh báo lên Dashboard cho Staff can thiệp trực tiếp. | **Answered** |
| **Q7** | Kênh gửi đề xuất trong bản Demo | Hệ thống thông báo và nhận phản hồi đề xuất của bệnh nhân qua kênh nào khi chưa có SMS/Voice Bot? | Ràng buộc kiến trúc (không thêm dependency/dịch vụ ngoài) đòi hỏi phải có kênh tương tác khả thi trong phạm vi ứng dụng web demo. | **Tech Lead / PO** | Hiển thị thông báo và banner tương tác trực tiếp trên giao diện Web của Patient (mục *Đề xuất lịch khám*). | **Answered** |
| **Q8** | Xử lý khi bệnh nhân bị trùng lịch cá nhân | Nếu bệnh nhân trong hàng chờ đang có một lịch hẹn khác đã xác nhận trùng giờ thì xử lý ra sao? | Đảm bảo tuân thủ Business Rule số 2 của MedBook (Một bệnh nhân không được đặt 2 lịch trùng giờ). | **Business Analyst / Tech Lead** | Hệ thống tự động loại trừ bệnh nhân này cho slot hiện tại (chuyển sang người kế tiếp) để tránh xung đột lịch khám. | **Answered** |
| **Q9** | Quyền can thiệp của nhân viên (Manual Override) | Nhân viên y tế có quyền can thiệp chỉ định thủ công slot cho ca khẩn cấp mà không theo thứ tự tự động không? | Thực tế bệnh viện luôn có các ca cấp cứu hoặc ngoại lệ cần sự can thiệp của con người hơn là máy móc. | **Hospital Admin / Medical Staff** | Có. Cho phép Nhân viên y tế ghi đè (Manual Override) để gán slot trực tiếp cho bệnh nhân có yêu cầu y tế đặc biệt hoặc khẩn cấp. | **Answered** |

---

## 4. Human Checkpoint (Nghiệm thu Bước 2)

- [x] **Review bảng câu hỏi:** Đầy đủ 9 câu hỏi làm rõ các khía cạnh quan trọng.
- [x] **Đúng cấu trúc yêu cầu của Prompt:**
  - [x] Nêu rõ *Thiếu thông tin gì*.
  - [x] Nêu rõ *Vì sao thông tin này quan trọng*.
  - [x] Nêu rõ *Stakeholder nào nên xác nhận*.
- [x] **Tuân thủ nguyên tắc:** Không sinh giải pháp kỹ thuật, không sinh User Story, mọi quyết định đều có Stakeholder phê duyệt.
- [x] **Sẵn sàng chuyển bước:** Cung cấp đầu vào rõ ràng cho Bước 3 (User Stories).

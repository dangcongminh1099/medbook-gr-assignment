# Requirement Clarification Log — Dynamic Appointment Rescheduling & Waiting List Management

> **Dự án:** MedBook  
> **Giai đoạn:** Activity 1 — Bước 2: Requirement Clarification  
> **Vai trò thực hiện:** Senior Business Analyst (AI) & Stakeholder / Product Owner (Human)  
> **Mục tiêu:** Xác định các khoảng trống thông tin (Information Gaps), làm rõ các điểm mơ hồ/thiếu sót trước khi xây dựng User Stories.  

---

## 1. Phân tích các khoảng trống thông tin (Information Gaps)

Sau khi phân tích Business Context và yêu cầu thô từ `context/yeu-cau-chuc-nang-moi.md`, các vấn đề còn bỏ ngỏ được phân loại thành 3 nhóm:

### 1.1. Điều còn mơ hồ (Ambiguities)
1. **"Mức độ ưu tiên y tế" (Medical Priority):** Chưa rõ gồm những thang đo nào (mấy cấp độ)? Ai là người có thẩm quyền gán mức ưu tiên này (Bệnh nhân tự khai hay Nhân viên y tế sàng lọc)?
2. **"X phút" phản hồi:** Khoảng thời gian cụ thể là bao lâu? Cố định hay thay đổi linh hoạt theo khoảng cách thời gian từ hiện tại tới giờ bắt đầu khám?
3. **"Sự phù hợp chuyên khoa / bác sĩ":** Nếu bệnh nhân đăng ký chờ đích danh Bác sĩ A, khi có slot trống của Bác sĩ B cùng chuyên khoa thì có được đề xuất không?

### 1.2. Điều còn thiếu (Missing Requirements)
1. **Trạng thái của bệnh nhân sau khi Từ chối hoặc Hết hạn (Timeout):** Bệnh nhân có bị xóa vĩnh viễn khỏi hàng chờ, hay bị hạ mức ưu tiên, hay giữ nguyên thứ hạng cho slot trống tiếp theo?
2. **Cơ chế gia nhập hàng chờ (Join Waiting List):** Bệnh nhân đăng ký vào hàng chờ khi nào? Một bệnh nhân được chờ tối đa bao nhiêu khung giờ/bác sĩ?
3. **Kênh thông báo & Giao diện đề xuất:** Trong phiên bản hiện tại (chưa có SMS/Voice Bot thực tế), thông báo hiển thị cho bệnh nhân và nhân viên ở đâu và như thế nào?
4. **Quyền hạn can thiệp của nhân viên y tế (Staff Override):** Nhân viên có quyền can thiệp chỉ định thủ công slot cho bệnh nhân cấp cứu vượt quyền thuật toán tự động không?

### 1.3. Các trường hợp biên & Ngoại lệ (Edge Cases)
1. **Nhiều bệnh nhân trùng điểm ưu tiên:** Khi có 2 bệnh nhân có cùng mức ưu tiên y tế và cùng thời gian chờ, hệ thống giải quyết thế nào?
2. **Slot trống xuất hiện quá sát giờ khám (ví dụ trước 15-30 phút):** Quy trình tự động có kích hoạt không, hay chuyển sang cho nhân viên xử lý khẩn cấp?
3. **Xung đột lịch cá nhân:** Nếu tại thời điểm slot trống xuất hiện, bệnh nhân trong hàng chờ đã có một lịch khám khác trùng giờ ở chuyên khoa khác thì xử lý thế nào?
4. **Tranh chấp đồng thời (Concurrency):** Hai slot cùng mở ra một lúc, hoặc bệnh nhân bấm đồng ý đúng tích tắc hết hạn (timeout).

---

## 2. Bảng Requirement Clarification Log (≥ 8 câu hỏi then chốt)

| ID | Thông tin còn thiếu | Câu hỏi cần làm rõ | Lý do quan trọng | Stakeholder chịu trách nhiệm | Phương án đề xuất (Default) | Quyết định của Stakeholder (Decision) | Trạng thái |
| :---: | :--- | :--- | :--- | :---: | :--- | :--- | :---: |
| **Q1** | Thang đo và quyền gán mức ưu tiên y tế | Mức độ ưu tiên y tế gồm những cấp nào và ai là người có quyền thiết lập khi bệnh nhân vào hàng chờ? | Ảnh hưởng trực tiếp đến thuật toán sắp xếp thứ tự ưu tiên nhận slot; tránh việc bệnh nhân tự khai man để được ưu tiên. | **Medical Staff / Bác sĩ** | Gồm 3 cấp: *Cao (High) / Trung bình (Medium) / Tiêu chuẩn (Normal)*. Do **Medical Staff** xác nhận/gán khi duyệt yêu cầu vào hàng chờ. | **Chấp nhận phương án đề xuất:** 3 cấp độ (High, Medium, Normal) do Staff phê duyệt. | **Answered** |
| **Q2** | Thời hạn phản hồi ($X$ phút) | Bệnh nhân có chính xác bao nhiêu phút để phản hồi chấp nhận hoặc từ chối đề xuất slot? | Cần thông số thời gian cụ thể để chạy đếm ngược (countdown) và tự động kích hoạt chuyển người tiếp theo khi hết hạn. | **Medical Staff / Bệnh viện** | Mặc định **15 phút**. Nếu slot khám diễn ra trong vòng 2 giờ tới thì giảm xuống còn **5 phút**. | **Chốt: 15 phút** cho các slot thông thường. | **Answered** |
| **Q3** | Số phận bệnh nhân sau khi Từ chối hoặc Timeout | Bệnh nhân từ chối hoặc để quá hạn phản hồi thì trạng thái trong danh sách chờ sẽ được xử lý ra sao? | Tránh việc một bệnh nhân không phản hồi làm nghẽn hàng chờ mãi mãi, hoặc bị mất quyền lợi bất công. | **Product Owner / Bệnh viện** | • **Từ chối (Reject):** Bị gỡ khỏi yêu cầu chờ slot này nhưng giữ yêu cầu chờ các ngày khác.<br>• **Quá hạn (Timeout):** Tự động chuyển người kế tiếp; sau 2 lần timeout liên tiếp thì chuyển sang trạng thái `inactive`. | **Chốt:** Người từ chối/quá hạn bị bỏ qua cho slot hiện tại, hệ thống chuyển ngay cho người kế tiếp; giữ lại hàng chờ tối đa 2 lần. | **Answered** |
| **Q4** | Tiêu chí phụ khi trùng độ ưu tiên (Tie-breaking Rule) | Nếu có từ 2 bệnh nhân trở lên có cùng mức độ ưu tiên y tế, hệ thống dựa vào tiêu chí nào để chọn ai nhận đề xuất trước? | Đảm bảo tính công bằng, minh bạch và thuật toán luôn ra được kết quả duy nhất (deterministic). | **Medical Staff / BA** | Ưu tiên người có **thời gian đăng ký vào hàng chờ sớm hơn** (FIFO: First In, First Out). | **Chốt:** Ưu tiên theo thời gian đăng ký vào hàng chờ (`created_at` sớm hơn). | **Answered** |
| **Q5** | Mức độ phù hợp bác sĩ vs chuyên khoa | Bệnh nhân đăng ký chờ Bác sĩ A, nếu có slot trống của Bác sĩ B cùng chuyên khoa thì có gửi đề xuất không? | Xác định phạm vi matching của thuật toán, tối đa hóa tỷ lệ lấp đầy slot trống. | **Medical Staff / Patient** | Cho phép bệnh nhân chọn 2 chế độ khi đăng ký chờ: (1) *Chỉ định đích danh bác sĩ*, hoặc (2) *Bác sĩ nào cũng được miễn cùng chuyên khoa*. | **Chốt:** Mặc định chỉ khớp đúng Bác sĩ và Chuyên khoa đã đăng ký; nếu chọn "Bất kỳ bác sĩ nào" thì mới mở rộng. | **Answered** |
| **Q6** | Xử lý khi slot trống sát giờ khám (Cut-off Time) | Nếu slot bị hủy cách giờ khám dưới 30 phút, hệ thống có chạy quy trình tự động chờ 15 phút nữa không? | Nếu slot trống sát giờ mà vẫn chờ phản hồi 15 phút thì chắc chắn slot sẽ bị bỏ phí vì bệnh nhân không kịp tới viện. | **Medical Staff** | Thiết lập thời gian chốt (Cut-off): Nếu slot trống cách thời điểm hiện tại **< 30 phút**, không chạy quy trình tự động mà thông báo ngay trên Dashboard của Staff để Staff gọi điện trực tiếp. | **Chốt:** Cut-off time là 30 phút. Dưới 30 phút chuyển Staff can thiệp trực tiếp. | **Answered** |
| **Q7** | Kênh thông báo đề xuất trong bản Demo | Hệ thống gửi đề xuất cho bệnh nhân qua kênh nào khi chưa có SMS/Voice Bot tích hợp? | Ràng buộc kỹ thuật (Nguyên tắc II: Không thêm thư viện/dịch vụ ngoài) cần cơ chế demo khả thi. | **Tech Lead / PO** | Sử dụng **Thông báo nội bộ trên Web App** (Banner / Pop-up thông báo khi Patient đăng nhập hoặc xem mục "Thông báo của tôi") kèm API polling hoặc cập nhật trạng thái. | **Chốt:** Hiển thị trực tiếp trên giao diện Web của Patient (mục *Đề xuất lịch khám*). | **Answered** |
| **Q8** | Xung đột lịch hẹn của bệnh nhân | Bệnh nhân đang chờ slot của Bác sĩ X nhưng đã có một lịch khám đã xác nhận khác trùng giờ, xử lý thế nào? | Tuân thủ Business Rule số 2: Một bệnh nhân không được đặt 2 lịch trùng giờ. | **BA / Tech Lead** | Khi khớp slot, hệ thống tự động kiểm tra: Nếu bệnh nhân đang có lịch trùng giờ, hệ thống sẽ bỏ qua bệnh nhân này và chuyển sang người kế tiếp (ghi log lý do bỏ qua). | **Chốt:** Tự động loại trừ bệnh nhân đang có lịch trùng giờ khỏi đợt đề xuất của slot đó. | **Answered** |
| **Q9** | Quyền can thiệp của nhân viên (Manual Override) | Nhân viên y tế có quyền hủy lời mời tự động hoặc chỉ định thủ công slot cho một ca đặc biệt không? | Đáp ứng các trường hợp cấp cứu hoặc quy trình nghiệp vụ ngoại lệ tại bệnh viện. | **Hospital Admin / Medical Staff** | Nhân viên y tế có quyền can thiệp (Manual Override): Tạm dừng đề xuất tự động của một slot để gán thủ công cho bệnh nhân khẩn cấp nếu cần. | **Chốt:** Cho phép Staff gán trực tiếp nếu có lý do y tế khẩn cấp. | **Answered** |

---

## 3. Human Checkpoint (Nghiệm thu Bước 2)

| Tiêu chí kiểm tra | Đánh giá của BA | Human xác nhận |
| :--- | :--- | :---: |
| **1. Review & Hoàn thiện bảng Log** | Đã bao phủ 9 câu hỏi then chốt thuộc đầy đủ các khía cạnh: Ưu tiên, Timeout, Tie-breaking, Edge cases, Constraints. | [x] Đạt |
| **2. Xác định Stakeholder & Quyết định** | Đã đưa ra các phương án mặc định an toàn và ghi nhận quyết định rõ ràng cho từng câu hỏi. | [x] Đạt |
| **3. Không còn giả định mập mờ** | Toàn bộ 4 điểm `[Cần xác nhận]` từ Bước 1 đã được giải quyết cụ thể tại Q1, Q2, Q3, Q7. | [x] Đạt |
| **4. Sẵn sàng sang Bước 3 (User Stories)** | Đầy đủ căn cứ nghiệp vụ để phân rã thành các User Story cho từng Actor. | [x] Đồng ý chuyển bước |

# User Story Backlog — Dynamic Appointment Rescheduling & Waiting List Management

> **Dự án:** MedBook  
> **Giai đoạn:** Activity 1 — Bước 3: Xây dựng User Stories  
> **Căn cứ xây dựng:** `BusinessProblem.md`, `RequirementClarification.md`, `BusinessRules.md`  
> **Cấu trúc chuẩn:** `Là [Actor] Tôi muốn [Hành động/Khả năng] Để [Mục tiêu/Giá trị nghiệp vụ]`  

---

## 1. Nguyên tắc xây dựng User Stories
1. **Rõ ràng Actor:** Phân loại theo từng nhóm người dùng hợp lệ của hệ thống (`Patient`, `Medical Staff`, `System` — tuân thủ BR-12: bác sĩ là dữ liệu danh mục, không đăng nhập).
2. **Tập trung vào nhu cầu và giá trị nghiệp vụ:** Không trộn lẫn chi tiết kỹ thuật (không nhắc tới database column, API method hay SQL query).
3. **Độc lập và có thể kiểm thử (INVEST):** Mỗi User Story chỉ mô tả một mục tiêu duy nhất, có thể phát triển và kiểm thử độc lập.
4. **Minh bạch hóa các phụ thuộc:** Đánh dấu rõ các User Story nào cần hoàn thành cho phiên bản MVP (Minimum Viable Product).

---

## 2. Bảng User Story Backlog

| ID | Actor | User Story (`Là... Tôi muốn... Để...`) | Business Value (Giá trị nghiệp vụ) | Assumption / Open Question | Đề xuất MVP |
| :---: | :---: | :--- | :--- | :---: | :---: |
| **US-01** | **Patient** | **Là** bệnh nhân,<br>**Tôi muốn** đăng ký vào danh sách chờ khám khi một bác sĩ hoặc chuyên khoa đã hết slot trống,<br>**Để** có cơ hội được hệ thống xếp lịch sớm nhất khi có người khác hủy lịch. | Tăng khả năng tiếp cận dịch vụ y tế của bệnh nhân, chuyển nhu cầu chờ đợi thành cơ hội khám thực tế. | Đã chốt tại Q5 (cho phép chọn đúng Bác sĩ hoặc bất kỳ bác sĩ cùng chuyên khoa). | **MVP (Must Have)** |
| **US-02** | **Patient** | **Là** bệnh nhân trong danh sách chờ,<br>**Tôi muốn** nhận được thông báo đề xuất khung giờ khám khả dụng kèm đồng hồ đếm ngược thời hạn phản hồi (15 phút),<br>**Để** tôi biết và quyết định có nhận lịch khám sớm này hay không. | Mang lại trải nghiệm chủ động, minh bạch về thời gian và cơ hội được khám sớm hơn dự kiến. | Đã chốt tại Q2 (15 phút) và Q7 (thông báo trên Web App). | **MVP (Must Have)** |
| **US-03** | **Patient** | **Là** bệnh nhân nhận được đề xuất slot,<br>**Tôi muốn** thực hiện xác nhận "Đồng ý" hoặc "Từ chối" đề xuất ngay trên giao diện,<br>**Để** hệ thống chính thức đặt lịch cho tôi hoặc nhường quyền ưu tiên cho người khác nếu tôi bận. | Bệnh nhân tự chủ quyết định; hệ thống nhận phản hồi tức thì để chốt slot ngay mà không cần gọi điện thoại. | Đã chốt tại Q3 và BR-WL-08. | **MVP (Must Have)** |
| **US-04** | **Patient** | **Là** bệnh nhân,<br>**Tôi muốn** xem danh sách các yêu cầu chờ khám của tôi và có thể hủy yêu cầu chờ bất cứ lúc nào,<br>**Để** tôi chủ động quản lý kế hoạch khám bệnh của mình khi không còn nhu cầu. | Tôn trọng quyền tự chủ của người bệnh, làm sạch dữ liệu hàng chờ, tránh gửi đề xuất thừa thãi. | Không còn câu hỏi mở. | **MVP (Must Have)** |
| **US-05** | **Medical Staff** | **Là** nhân viên y tế,<br>**Tôi muốn** xem danh sách chờ khám được phân loại theo ngày, chuyên khoa, bác sĩ và mức độ ưu tiên,<br>**Để** nắm bắt được nhu cầu khám bệnh chưa được đáp ứng của bệnh viện. | Giúp nhân viên y tế và bệnh viện có cái nhìn tổng quan về tình trạng quá tải và nhu cầu khám bệnh. | Không còn câu hỏi mở. | **MVP (Must Have)** |
| **US-06** | **Medical Staff** | **Là** nhân viên y tế,<br>**Tôi muốn** thẩm định và thiết lập mức độ ưu tiên y tế (*High / Medium / Normal*) cho từng bệnh nhân trong danh sách chờ,<br>**Để** đảm bảo những bệnh nhân có tình trạng khẩn cấp hoặc bệnh nặng được ưu tiên nhận slot sớm hơn. | Đảm bảo tính công bằng và an toàn y tế; ngăn chặn việc người bệnh tự ý khai khống để tranh slot. | Đã chốt tại Q1 và Q3. | **MVP (Must Have)** |
| **US-07** | **Medical Staff** | **Là** nhân viên y tế,<br>**Tôi muốn** có quyền can thiệp thủ công (Manual Override) để gán trực tiếp một slot trống cho bệnh nhân cấp cứu hoặc xử lý các slot bị hủy sát giờ khám (< 30 phút),<br>**Để** linh hoạt ứng phó với các tình huống y tế khẩn cấp và không để lãng phí khung giờ khám. | Đảm bảo vai trò điều phối tối cao của con người trong các ca cấp cứu và tối ưu hóa xử lý slot sát giờ. | Đã chốt tại Q6 và Q9. | **MVP (Must Have)** |
| **US-08** | **Medical Staff** | **Là** nhân viên y tế,<br>**Tôi muốn** xem lịch sử đề xuất slot và trạng thái phản hồi của từng bệnh nhân (Đang chờ, Đã nhận, Đã từ chối, Quá hạn),<br>**Để** theo dõi tiến độ lấp đầy slot và hỗ trợ giải quyết thắc mắc, khiếu nại của bệnh nhân. | Minh bạch hóa quy trình điều phối tự động, hỗ trợ đối soát khi có tranh chấp hoặc khiếu nại. | Đã chốt tại Q3 và Q4. | **Should Have** |
| **US-09** | **Medical Staff** | **Là** nhân viên y tế,<br>**Tôi muốn** xem và lọc danh sách bệnh nhân đã được xác nhận vào lịch khám của từng bác sĩ kèm ghi chú được điều phối từ hàng chờ,<br>**Để** thông báo kịp thời cho bác sĩ (BR-04) và hỗ trợ chuẩn bị hồ sơ bệnh án chu đáo. | Giúp bác sĩ nắm được lịch khám thực tế và các ca ưu tiên cao thông qua nhân viên y tế mà không cần tài khoản đăng nhập. | Kế thừa từ BR-04 và tuân thủ BR-12 (chỉ `patient` và `staff` đăng nhập). | **Should Have** |
| **US-10** | **System** | **Là** hệ thống MedBook,<br>**Tôi muốn** tự động quét danh sách chờ và chọn ứng viên phù hợp nhất (theo ưu tiên y tế $\rightarrow$ thời gian đăng ký $\rightarrow$ không trùng lịch) ngay khi một slot chuyển sang `available`,<br>**Để** gửi lời mời nhận slot ngay lập tức mà không cần nhân viên thao tác thủ công. | Tự động hóa hoàn toàn bước tìm kiếm ứng viên, rút ngắn thời gian điều phối từ hàng giờ xuống vài giây. | Đã chốt tại Q1, Q4, Q5, Q8 và BR-WL-03. | **MVP (Must Have)** |
| **US-11** | **System** | **Là** hệ thống MedBook,<br>**Tôi muốn** tự động kích hoạt bộ đếm thời gian 15 phút cho mỗi đề xuất và tự động chuyển tiếp đề xuất sang bệnh nhân kế tiếp nếu hết giờ hoặc bị từ chối,<br>**Để** slot trống tiếp tục được tìm người thay thế kịp thời, không bị "treo" lãng phí. | Tự động hóa luồng xử lý ngoại lệ/timeout, tối đa hóa tỷ lệ lấp đầy slot khám. | Đã chốt tại Q2, Q3 và BR-WL-04, BR-WL-05. | **MVP (Must Have)** |

---

## 3. Human Checkpoint (Nghiệm thu Bước 3)

| Tiêu chí kiểm tra | Đánh giá của Senior BA | Human phê duyệt |
| :--- | :--- | :---: |
| **1. Actor đã rõ ràng** | Đã phân nhóm cụ thể theo 3 Actors hợp lệ: `Patient`, `Medical Staff`, `System` (tuân thủ BR-12). | [x] Đạt |
| **2. Nhu cầu không bị trộn với giải pháp kỹ thuật** | Các User Story mô tả hoàn toàn bằng ngôn ngữ nghiệp vụ của người dùng, không chứa tên bảng hay mã code. | [x] Đạt |
| **3. Giá trị nghiệp vụ đã được thể hiện** | Mỗi User Story đều có mệnh đề `Để [Giá trị nghiệp vụ]` rõ ràng và đo lường được. | [x] Đạt |
| **4. Không chứa Business Rule chưa xác nhận** | 100% User Story đều bám sát các câu trả lời đã được phê duyệt ở `RequirementClarification.md` và `BusinessRules.md`. | [x] Đạt |
| **5. Có thể phát triển và kiểm thử độc lập** | Mỗi Story bao phủ một luồng hành vi độc lập, sẵn sàng để viết Acceptance Criteria Given-When-Then. | [x] Đạt |
| **6. Phù hợp với phạm vi phiên bản hiện tại (MVP)** | Đã phân tách rõ nhóm cốt lõi (Must Have) phục vụ trực tiếp mục tiêu lấp đầy slot trống và nhóm mở rộng (Should Have). | [x] Đạt |

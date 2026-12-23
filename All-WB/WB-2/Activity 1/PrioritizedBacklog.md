# Prioritized Backlog (MoSCoW) — Dynamic Appointment Rescheduling & Waiting List Management

> **Dự án:** MedBook  
> **Giai đoạn:** Activity 1 — Bước 6: Prioritization (Phân loại mức độ ưu tiên theo MoSCoW)  
> **Phương pháp áp dụng:** MoSCoW (Must Have, Should Have, Could Have, Won't Have)  
> **Mục tiêu:** Xác định phạm vi tính năng cốt lõi cho phiên bản đầu tiên (MVP - Minimum Viable Product).  

---

## 1. Tiêu chí phân loại MoSCoW

* **Must Have (Bắt buộc):** Các User Stories sống còn, thiếu chúng thì hệ thống không thể tự động hóa quy trình lấp đầy slot trống từ danh sách chờ. Bắt buộc phải có trong phiên bản MVP.
* **Should Have (Nên có):** Các User Stories quan trọng giúp nâng cao trải nghiệm người dùng hoặc hỗ trợ giám sát, nhưng hệ thống vẫn có thể vận hành cơ bản nếu tạm thời chưa có.
* **Could Have (Có thể có):** Các tính năng tiện ích bổ sung, triển khai khi còn thời gian và nguồn lực.
* **Won't Have (Chưa làm trong đợt này):** Các tính năng phức tạp hoặc vượt quá giới hạn tài nguyên của bài toán hiện tại, thống nhất dời sang các phiên bản sau.

---

## 2. Bảng Prioritized Backlog

| User Story ID | Nội dung tóm tắt User Story | AI đề xuất | Human quyết định | Lý do & Căn cứ nghiệp vụ |
| :---: | :--- | :---: | :---: | :--- |
| **US-01** | Bệnh nhân đăng ký vào danh sách chờ khi hết slot. | **Must Have** | **Must Have** | Cửa ngõ đầu vào để thu thập nhu cầu bệnh nhân; không có story này thì không có dữ liệu hàng chờ. |
| **US-02** | Bệnh nhân nhận thông báo đề xuất slot kèm đếm ngược 15 phút. | **Must Have** | **Must Have** | Đảm bảo tính minh bạch và thông báo cơ hội khám sớm cho bệnh nhân. |
| **US-03** | Bệnh nhân xác nhận "Đồng ý" hoặc "Từ chối" đề xuất slot. | **Must Have** | **Must Have** | Điểm chốt giao dịch cốt lõi để chuyển slot sang trạng thái `booked` mà không cần nhân viên gọi điện. |
| **US-04** | Bệnh nhân xem và tự hủy yêu cầu chờ của mình khi hết nhu cầu. | **Must Have** | **Must Have** | Tôn trọng quyền tự chủ của bệnh nhân, giúp làm sạch hàng chờ và tránh gửi đề xuất lãng phí. |
| **US-05** | Nhân viên y tế xem và lọc danh sách chờ theo ngày/chuyên khoa/bác sĩ. | **Must Have** | **Must Have** | Công cụ giám sát bắt buộc để nhân viên y tế nắm được nhu cầu khám thực tế. |
| **US-06** | Nhân viên y tế thẩm định và gán mức ưu tiên y tế (*High/Medium/Normal*). | **Must Have** | **Must Have** | Đảm bảo an toàn y tế và tính công bằng, ngăn chặn việc bệnh nhân tự ý khai khống để tranh slot. |
| **US-07** | Nhân viên y tế can thiệp thủ công (Manual Override) cho ca cấp cứu / slot sát giờ < 30p. | **Must Have** | **Must Have** | Đáp ứng tình huống cấp cứu và xử lý slot bị hủy sát giờ khám (tuân thủ BR-WL-02 và BR-WL-07). |
| **US-08** | Nhân viên y tế xem lịch sử đề xuất slot và trạng thái phản hồi. | **Should Have** | **Should Have** | Hữu ích để đối soát và xử lý khiếu nại, nhưng không chặn luồng chạy tự động của MVP. |
| **US-09** | Bác sĩ xem danh sách bệnh nhân được điều phối từ hàng chờ. | **Should Have** | **Should Have** | Hiện tại Bác sĩ chỉ là thực thể dữ liệu (BR-12), thông tin lịch đã hiển thị chung trong danh sách khám của ngày. |
| **US-10** | Hệ thống tự động quét hàng chờ và gửi đề xuất ngay khi slot thành `available`. | **Must Have** | **Must Have** | Động cơ tự động hóa chính của toàn bộ hệ thống, giải quyết triệt để nỗi đau điều phối thủ công. |
| **US-11** | Hệ thống tự động kích hoạt đếm ngược 15 phút và chuyển tiếp người sau khi timeout/reject. | **Must Have** | **Must Have** | Đảm bảo slot không bị "treo" lãng phí khi bệnh nhân không phản hồi, tự động lấp đầy slot trống liên tục. |
| **US-EXT-01** | Tích hợp cổng thanh toán trực tuyến / đặt cọc giữ chỗ trong hàng chờ. | **Won't Have** | **Won't Have** | Nằm ngoài phạm vi của phiên bản demo; làm tăng độ phức tạp không cần thiết. |
| **US-EXT-02** | Ứng dụng AI Machine Learning dự đoán xác suất hủy lịch của bệnh nhân. | **Won't Have** | **Won't Have** | Chưa có đủ tập dữ liệu huấn luyện và vượt quá phạm vi kiến trúc của hệ thống hiện tại. |
| **US-EXT-03** | Tích hợp tổng đài gọi tự động (AI Voice Bot) hoặc SMS Brandname bên thứ 3. | **Won't Have** | **Won't Have** | Vi phạm Nguyên tắc II (Không thêm runtime dependency ngoài `express`/`pg`) của dự án MedBook. |

---

## 3. Câu hỏi thảo luận (Human - AI Alignment)

### 1. AI và Human có lựa chọn mức ưu tiên khác nhau không?
* **Trả lời:** Không có sự khác biệt lớn ở các luồng cốt lõi. Cả AI và Human đều thống nhất chọn **US-01, US-02, US-03, US-07, US-10, US-11** làm **Must Have** vì đây là chuỗi giá trị khép kín tạo nên chức năng tự động điều phối.
* Điểm cần cân nhắc duy nhất là **US-06 (Staff gán mức ưu tiên y tế)**: AI đề xuất có thể hạ xuống *Should Have* nếu cho phép mặc định toàn bộ là *Normal*, nhưng Human quyết định giữ ở **Must Have** vì đối với môi trường y tế bệnh viện, phân loại khẩn cấp là yếu tố an toàn sống còn.

### 2. Nếu có, nguyên nhân khác biệt là gì?
* **Nguyên nhân:** AI thường tối ưu theo góc nhìn kỹ thuật phần mềm (giảm thiểu số lượng API và màn hình cần code trước), trong khi Human (đặc biệt là người có chuyên môn nghiệp vụ y tế) ưu tiên tính an toàn người bệnh và đạo đức y khoa lên hàng đầu.

### 3. Quyết định ưu tiên nào phụ thuộc vào giá trị nghiệp vụ mà AI khó tự xác định?
* **Trả lời:** Quyết định về **US-07 (Manual Override)** và **US-06 (Phân cấp ưu tiên y tế)**. AI có xu hướng muốn tự động hóa 100% bằng thuật toán, nhưng trong thực tế bệnh viện, quyền can thiệp tối cao của con người (bác sĩ/y tá) đối với ca cấp cứu là nguyên tắc nghiệp vụ bắt buộc không thể thay thế bằng máy móc.

### 4. Có User Story nào AI đánh giá cao nhưng nhóm cho rằng chưa nên triển khai không?
* **Trả lời:** Story về **US-08 (Dashboard lịch sử đề xuất chi tiết)**. AI ban đầu có thể đánh giá cao vì tính năng này cung cấp observability tốt, nhưng nhóm quyết định đưa vào **Should Have** để tập trung toàn bộ nguồn lực hoàn thiện luồng tự động nhận/hủy slot (US-03, US-10, US-11) thật ổn định trước.

---

## 4. Human Checkpoint (Nghiệm thu Bước 6 & Hoàn thành Activity 1)

- [x] **Xác định rõ phạm vi MVP (Must Have):** Gồm 8 User Stories cốt lõi đảm bảo một chu trình nghiệp vụ hoàn chỉnh từ đăng ký $\rightarrow$ quét hàng chờ $\rightarrow$ gửi đề xuất $\rightarrow$ chốt slot $\rightarrow$ xử lý timeout.
- [x] **Đã phân loại rõ ràng theo MoSCoW:** Không có sự nhập nhằng giữa các mức độ ưu tiên.
- [x] **Hoàn thành trọn bộ Requirement Package:** 
  1. `BusinessProblem.md` (Bước 1)
  2. `RequirementClarification.md` (Bước 2)
  3. `BusinessRules.md` (Tổng hợp quy tắc)
  4. `UserStories.md` (Bước 3)
  5. `AcceptanceCriteria.md` (Bước 4)
  6. `RequirementReview.md` (Bước 5)
  7. `PrioritizedBacklog.md` (Bước 6)
- [x] **Sẵn sàng cho Activity 2:** Bộ tài liệu đã đạt chuẩn đầu vào cho hoạt động Thiết kế Kiến trúc & Thiết kế Hệ thống (AI-Driven Architecture & System Design).

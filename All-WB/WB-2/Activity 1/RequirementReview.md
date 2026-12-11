# Requirement Review & Gap Analysis Report

> **Dự án:** MedBook  
> **Giai đoạn:** Activity 1 — Bước 5: Requirement Review & Gap Analysis  
> **Vai trò thực hiện:** Senior Business Analyst & Software Architect  
> **Tài liệu rà soát:** `BusinessProblem.md`, `BusinessRules.md`, `RequirementClarification.md`, `UserStories.md`, `AcceptanceCriteria.md`  

---

## 1. Mục tiêu và Phạm vi đánh giá
Đánh giá chất lượng toàn diện của **Requirement Package** trước khi chuyển giao sang giai đoạn Thiết kế kiến trúc (Activity 2) và Triển khai (Implementation), nhằm:
* Phát hiện sớm các yêu cầu còn thiếu (Missing), mơ hồ (Ambiguous) hoặc mâu thuẫn (Conflicting).
* Rà soát các ca biên (Edge cases) và rủi ro về An toàn dữ liệu, Concurrency, Bảo mật (Security) và Tính công bằng (Fairness).
* Đảm bảo tính tương thích tuyệt đối với 8 nguyên tắc bất biến của hệ thống MedBook hiện tại (16 endpoints, 14 test cũ, Express 4 + pg thuần).

---

## 2. Bảng Requirement Review Report

| ID | Loại vấn đề & Mô tả chi tiết | Mức độ ảnh hưởng | Đề xuất xử lý kỹ thuật / nghiệp vụ | Human cần quyết định |
| :---: | :--- | :---: | :--- | :---: |
| **R-01** | **Missing Requirement (Thiếu cơ chế làm sạch hàng chờ):**<br>Hiện chưa có quy tắc tự động xóa hoặc lưu trữ (archive) các yêu cầu chờ khám của những ngày đã trôi qua trong quá khứ. Nếu để lâu, danh sách chờ sẽ bị phình to dữ liệu rác. | **Medium** | Thêm quy tắc nghiệp vụ: Các yêu cầu trong danh sách chờ có ngày khám nhỏ hơn ngày hiện tại (`date < CURRENT_DATE`) mà chưa được gán slot sẽ tự động chuyển sang trạng thái `expired` vào lúc 00:00 hàng ngày. | [x] Đã phê duyệt |
| **R-02** | **Privacy & Security (Quyền riêng tư dữ liệu hàng chờ):**<br>Bệnh nhân trong danh sách chờ có thể nhìn thấy danh sách những người khác đang chờ cùng mình không? Có nguy cơ lộ thông tin bệnh án/mức độ ưu tiên y tế không? | **High** | Tuân thủ nghiêm ngặt nguyên tắc kiểm tra quyền sở hữu tại Service: Patient chỉ được phép xem duy nhất yêu cầu của chính mình (`WHERE patient_id = $1`); Chỉ có Medical Staff mới có quyền xem toàn bộ danh sách chờ của viện. | [x] Đã phê duyệt |
| **R-03** | **Concurrency & Race Condition (Xung đột thời gian thực):**<br>Trường hợp bệnh nhân bấm "Đồng ý" đúng mili-giây thứ 15:00 khi hệ thống đang kích hoạt trigger Timeout để chuyển cho người tiếp theo, hoặc trường hợp 2 Staff cùng thao tác điều phối. | **High** | Bắt buộc sử dụng PostgreSQL Database Transaction với `SELECT ... FOR UPDATE` trên dòng của slot và đề xuất đó. Ai commit trước sẽ thành công; bên commit sau sẽ nhận lỗi 409 Conflict và hệ thống hiển thị thông báo nhẹ nhàng cho người dùng. | [x] Đã phê duyệt |
| **R-04** | **Fairness & Auditability (Tính công bằng & Chống tiêu cực):**<br>Medical Staff có quyền chỉnh mức ưu tiên y tế (`High/Medium/Normal`) và can thiệp thủ công (Manual Override). Nếu không có nhật ký ghi vết, có thể xảy ra tiêu cực "chen ngang hàng chờ". | **Medium** | Bắt buộc tạo bảng lưu lịch sử can thiệp (`waiting_list_audit_logs`) ghi nhận: Ai đổi, đổi lúc nào, từ mức nào sang mức nào, và lý do can thiệp là gì. | [x] Đã phê duyệt |
| **R-05** | **Edge Case (Bác sĩ đột ngột nghỉ ốm / hủy lịch làm việc):**<br>Nếu bác sĩ bất ngờ nghỉ ốm và toàn bộ các slot trong ngày bị hủy, hàng chờ của bác sĩ đó trong ngày hôm đó sẽ xử lý như thế nào? | **Medium** | Khi Staff hủy ca làm việc của Bác sĩ: Hệ thống tự động chuyển toàn bộ các yêu cầu chờ của ngày đó thành `cancelled_by_hospital` và gửi thông báo cho bệnh nhân; không kích hoạt quy trình quét hàng chờ. | [x] Đã phê duyệt |
| **R-06** | **Non-functional / Performance (Cơ chế đếm ngược Timeout):**<br>Hệ thống dùng cơ chế nào để biết hết 15 phút nếu bệnh nhân không thao tác trên Web (vì nguyên tắc II cấm cài thêm Redis hoặc thư viện hàng đợi ngoài)? | **High** | Không cài thêm Message Queue/Redis (tuân thủ nguyên tắc II). Sử dụng truy vấn SQL kiểm tra điều kiện thời gian: Khi có bất kỳ request nào liên quan đến slot hoặc kiểm tra định kỳ bằng background worker thuần Node.js (`setInterval` nhẹ kiểm tra `NOW() > proposed_at + INTERVAL '15 minutes'`). | [x] Đã phê duyệt |

---

## 3. Đánh giá tính tương thích với Hệ thống hiện có (System Compatibility)

| Thành phần kiểm tra | Đánh giá tính tương thích | Kết luận |
| :--- | :--- | :---: |
| **16 API Endpoints cũ** | Toàn bộ tính năng mới chỉ bổ sung endpoint mới (ví dụ `/api/waiting-list`, `/api/proposals`), không sửa đổi request/response của 16 endpoint cũ. | **Tương thích 100% (Nguyên tắc I)** |
| **14 Integration Tests cũ** | Các trường hợp đặt/hủy lịch truyền thống không bị ảnh hưởng, đảm bảo 14 test cũ luôn pass xanh. | **Tương thích 100% (Nguyên tắc I)** |
| **Runtime Dependencies** | Giải pháp hoàn toàn chạy trên Node.js 20 thuần + PostgreSQL 16 qua driver `pg`, không cài thêm bất kỳ package npm mới nào. | **Tương thích 100% (Nguyên tắc II)** |
| **Kiến trúc phân lớp** | Toàn bộ nghiệp vụ kiểm tra quyền, timeout và matching nằm ở tầng Service; SQL thuần tham số hóa ở Repository. | **Tương thích 100% (Nguyên tắc III & IV)** |

---

## 4. Human Checkpoint (Nghiệm thu Bước 5)

- [x] **Không còn yêu cầu mơ hồ hoặc mâu thuẫn:** Tất cả 6 rủi ro/khoảng trống tiềm ẩn (R-01 đến R-06) đã có giải pháp kỹ thuật cụ thể.
- [x] **Rủi ro An toàn, Bảo mật & Công bằng đã được kiểm soát:** Đã có phương án phân quyền tại Service, Transaction khóa dòng chống Race Condition và Audit Log chống gian lận.
- [x] **Requirement Package đã hoàn chỉnh và sẵn sàng:** Đầy đủ điều kiện để chốt Backlog và bước sang Thiết kế kiến trúc (Activity 2).

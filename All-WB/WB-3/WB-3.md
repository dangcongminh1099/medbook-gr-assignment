**Workshop 3**

**AI-Driven Software Development and Testing & Quality Assurance**

_Workshop: Human-AI Collaboration for Development and Testing - 90 phút_

# **Hiện trạng hệ thống**

#### Các chức năng cơ bản của hệ thống

Hệ thống MedBook hiện tại đang hỗ trợ :

- Quản lý bệnh nhân
- Quản lý bác sĩ
- Đặt lịch khám
- Huỷ lịch
- Đổi lịch
- Quản lý lịch làm việc của bác sĩ
- Thông báo lịch khám

#### Quy trình nghiệp vụ hiện tại

Mô tả quy trình hiện tại như sau:

1. Bệnh nhân tìm bác sĩ
2. Chọn ngày khám
3. Đặt lịch
4. Hệ thống kiểm tra
5. Xác nhận
6. Thông báo

Nếu huỷ lịch:

1. Bệnh nhân thực hiện huỷ lịch
2. Slot trống
3. Nhân viên gọi điện
4. Tìm bệnh nhân khác
5. Đổi lịch
6. Thông báo

#### Actors

Patient, Medical Staff, Admin

#### **Business Rules**

1. Một lịch khám chỉ thuộc 1 bác sĩ
2. Một bệnh nhân không được đặt hai lịch trùng giờ
3. Một slot tối đa một bệnh nhân
4. Lịch đã xác nhận phải thông báo cho bác sĩ
5. Nhân viên có thể đổi lịch
6. Bệnh nhân chỉ có thể huỷ lịch
7. Chỉ đặt được slot đang ở trạng thái "available"; slot đã đặt sẽ bị từ chối (lỗi 409)
8. Đặt lịch thành công: appointment = "booked", slot chuyển sang "booked". Huỷ lịch: appointment = "cancelled", slot trở lại "available"
9. Bệnh nhân chỉ được huỷ lịch của chính mình; nhân viên được huỷ lịch của bất kỳ bệnh nhân nào
10. Chỉ nhân viên mới xác nhận lịch (booked → confirmed); không thao tác trên lịch đã "cancelled" (trạng thái cuối)
11. Không mở lại (available) slot đang còn lịch hẹn hoạt động; muốn giải phóng slot phải huỷ lịch
12. Hệ thống chỉ có 2 vai trò: bệnh nhân (patient) và nhân viên (staff); bác sĩ là dữ liệu, không đăng nhập

#### **Các Usecase hiện có**

**Bệnh nhân (patient):**

1. Đăng nhập demo bằng tài khoản seed
2. Tìm kiếm bác sĩ theo tên hoặc chuyên khoa; xem danh sách chuyên khoa
3. Xem slot còn trống của bác sĩ theo ngày
4. Đặt lịch khám (trực tiếp - in_person hoặc online)
5. Xem "Lịch của tôi" và trạng thái từng lịch
6. Huỷ lịch hẹn của mình
7. Xem metrics dashboard: số lịch của tôi, lịch chờ xác nhận, slot còn trống

**Nhân viên (staff):**

1. Đăng nhập demo bằng tài khoản seed
2. Xem danh sách lịch hẹn theo ngày
3. Xác nhận lịch (booked → confirmed)
4. Huỷ lịch của bất kỳ bệnh nhân
5. Quản lý slot: xem theo ngày, thêm slot mới, mở lại slot hoặc đánh dấu bận
6. Xem metrics dashboard: lịch hẹn trong ngày, slot còn trống, số bác sĩ

#### **Database và APIs hiện có:**

**Database - 6 bảng PostgreSQL:**

1. patients - hồ sơ bệnh nhân (name, phone)
2. users - tài khoản đăng nhập (email, demo_password, role: patient/staff, patient_id)
3. specializations - chuyên khoa (name)
4. doctors - bác sĩ (name, title, room, specialization_id)
5. slots - khung giờ khám (doctor_id, date, start_time, end_time, status: available/booked)
6. appointments - lịch hẹn (patient_id, slot_id, status: booked/confirmed/cancelled, type: in_person/online, created_at)
7. Ràng buộc chính: partial unique index "one_active_appointment_per_slot" - mỗi slot chỉ có 1 lịch đang hoạt động

**APIs REST (prefix /api):**

1. Auth demo: GET /demo-users, POST /demo-login, GET /me
2. Bác sĩ & slot: GET /specializations, GET /doctors, GET /doctors/:id/slots, GET /slots/available, GET /slots (staff), POST /slots (staff), PUT /slots/:id (staff)
3. Lịch hẹn: POST /appointments (patient), GET /my-appointments (patient), GET /appointments (staff), POST /appointments/:id/confirm (staff), POST /appointments/:id/cancel (patient & staff)

# **Business Problem**

Bệnh viện hiện đang vận hành hệ thống quản lý lịch khám và hỗ trợ bệnh nhân với các chức năng cơ bản như tìm kiếm bác sĩ, đặt lịch, thay đổi hoặc hủy lịch khám và theo dõi trạng thái lịch hẹn. Trong các giai đoạn cao điểm, lịch khám thường xuyên thay đổi do:

- Bệnh nhân hủy lịch
- Bác sĩ thay đổi lịch làm việc
- Bệnh viện điều chỉnh kế hoạch khám

Các thay đổi này tạo ra nhiều khung giờ khám trống trong khi vẫn còn nhiều bệnh nhân đang chờ khám.

Khi xuất hiện một khung giờ khám trống, nhân viên bệnh viện phải:

- rà soát danh sách chờ
- so sánh từng bệnh nhân
- liên hệ từng người
- xử lý phản hồi
- cập nhật lịch khám

Quá trình này được thực hiện thủ công và mất nhiều thời gian. Dẫn tới hệ quả:

- Khung giờ khám bị bỏ trống
- Bệnh nhân phải chờ lâu
- Khối lượng công việc của nhân viên tăng
- Dễ xảy ra sai sót khi điều phối
- Chất lượng dịch vụ không ổn định

# **Business Goal**

Bệnh viện mong muốn xây dựng chức năng: **Dynamic Appointment Rescheduling & Waiting List Management** để:

- Tự động xác định bệnh nhân phù hợp
- Đề xuất khung giờ khám phù hợp
- Giảm thời gian điều phối
- Tăng tỷ lệ sử dụng lịch khám
- Cải thiện trải nghiệm bệnh nhân

# **Specification Package**

Specification Package thu được ở Day 2 là một AI-Ready Specification Package — tài liệu Markdown (.md) tự chứa (self-contained), kết tinh của Activity 1 (Requirement Engineering) và Activity 2 (Architecture & System Design). Đây là input đầu vào duy nhất cho toàn bộ Day 3.

**Định dạng & vị trí:** Markdown (.md). Toàn văn được đóng gói kèm workbook tại spec/waitlist-feature.md. Khi coding ở Bước 3, đặt file này vào repo tại doc/specs/waitlist-feature.md, sau đó chỉ cần prompt: "Đọc doc/specs/waitlist-feature.md và implement theo mục 6".

**Cấu trúc của Specification Package (bản .md):**

1\. Context & Scope — bối cảnh hệ thống, In/Out Scope, ràng buộc bắt buộc, đính chính so với codebase thật (MedBook chưa có Notification Service và chưa có API đổi lịch).

2\. Frozen Business Rules (BR-01 → BR-08) — các quy tắc đã CHỐT cho MVP, kèm chi tiết kỹ thuật và lý do; AI Developer không được tự thay đổi.

3\. User Stories & Acceptance Criteria — US-01 → US-07 và AC theo Given–When–Then (Happy Path / Alternative / Exception / Timeout / Conflict).

4\. Data Model — khối DDL SQL sẵn sàng đưa vào migration, kèm các quyết định mô hình dữ liệu.

5\. API Contract — bảng endpoint (method, path, role, request, response, error codes) kèm ví dụ payload.

6\. Component → File Mapping & Convention — mỗi component trỏ tới file thật trong repo, kèm quy ước code bắt buộc.

7\. Non-Functional Requirements (NFR-01 → NFR-08) — có ngưỡng đo được.

8\. Open Questions (OQ-01 → OQ-06) — vấn đề chưa chốt, cố ý nằm ngoài phạm vi implement.

\+ Handoff Checklist — 12 tiêu chí AI-Ready xác nhận tài liệu đủ để bàn giao cho Day 3.

**Nguyên tắc ưu tiên:** khi Specification Package mâu thuẫn với các mô tả trước đó, Specification Package là bản có hiệu lực — nó ghi lại KẾT QUẢ đã chốt (không còn "Cần xác nhận").

## Activity 1 – AI-Assisted Development (35p)

Cài đặt và triển khai chức năng mới của **MedBook**

#### Mục tiêu

Sau activity này, học viên có thể:

- Chuyển **AI-Ready Specification Package** thành **Development Context** phục vụ coding.
- Cung cấp đúng ngữ cảnh để AI sinh mã nguồn chất lượng.
- Sử dụng AI để hỗ trợ hiện thực hóa service, API và business logic.
- Sử dụng AI để sinh Unit Tests và Technical Documentation.
- Đánh giá và cải thiện mã nguồn do AI tạo ra trước khi đưa vào review.
- Phân biệt rõ trách nhiệm giữa AI và Developer trong quá trình coding.
- Xây dựng một **AI-Assisted Development Package** làm đầu vào cho hoạt động kiểm thử và code review

#### Vai trò của AI trong Activity

Trong activity này, AI đóng vai trò như AI-Assisted Developer. AI có thể hỗ trợ:

- Phân tích Specification Context.
- Xây dựng Development Context.
- Liên kết Requirement với Architecture và Source Code.
- Đề xuất Implementation Strategy.
- Sinh Service Implementation.
- Sinh API Definition.
- Sinh Unit Tests.
- Sinh Technical Documentation.
- Giải thích mã nguồn.
- Đề xuất Refactoring.

Trong activity này, Developer chịu trách nhiệm:

- Xác nhận Development Context.
- Kiểm tra các giả định của AI.
- Quyết định Implementation Strategy.
- Đánh giá Business Logic.
- Review mã nguồn AI sinh ra.
- Chấp nhận hoặc từ chối các đề xuất của AI.
- Hoàn thiện Development Package trước khi chuyển sang Testing.

**Nguyên tắc:** AI hỗ trợ hiện thực hóa giải pháp – Human chịu trách nhiệm về tính đúng đắn, khả năng bảo trì và chất lượng của mã nguồn (Human-in-the-loop).

#### Nhiệm vụ

**Bước 0: Task Planning và Decomposition**

**Mục tiêu:** Sử dụng AI để phân rã **AI-Ready Specification Package** thành các coding tasks có thể thực hiện độc lập, giúp nhóm lựa chọn một phạm vi triển khai phù hợp cho activity. Sau bước này, Developer và AI cùng thống nhất:

- Feature sẽ được chia thành những coding tasks nào?
- Thứ tự triển khai các task ra sao?
- Task nào sẽ được lựa chọn để hiện thực trong workshop?

**Nguyên tắc:** AI không hiện thực toàn bộ feature trong một lần. Mỗi lần chỉ tập trung vào **một coding task** với đầy đủ ngữ cảnh cần thiết.

**Prompt gợi ý**

_Bạn là một Technical Lead đang lập kế hoạch phát triển chức năng_ **_Dynamic Appointment Rescheduling & Waiting List Management_** _cho hệ thống MedBook._

_Dựa trên:_

- _AI-Ready Specification Package_
- _Architecture Blueprint_

_Hãy phân rã feature thành các_ **_coding tasks_** _có thể triển khai độc lập._

_Không sinh mã nguồn._

_Đối với mỗi task, hãy xác định:_

- _Mục tiêu của task_
- _User Story và Acceptance Criteria liên quan_
- _Thành phần chính bị ảnh hưởng (UI, API, Service, Database...)_
- _Các task phụ thuộc (nếu có)_
- _Mức độ ưu tiên_
- _Ước lượng độ phức tạp (Low / Medium / High)_

_Cuối cùng, đề xuất_ **_một coding task phù hợp nhất_** _để thực hiện trong phạm vi workshop và giải thích lý do lựa chọn._

Output mong đợi:

- Danh sách Coding Tasks
- Dependency giữa các task
- Coding Task được lựa chọn

# Human Review

- Sau khi AI hoàn thành, nhóm cần review:
- Feature đã được phân rã thành các task hợp lý chưa?
- Mỗi task có phạm vi rõ ràng và có thể triển khai độc lập không?
- Các dependency giữa các task đã chính xác chưa?
- Coding Task được chọn có phù hợp với thời lượng workshop không?
- Task có bám sát User Story và Acceptance Criteria không?
- Có task nào vượt ngoài phạm vi feature không?
- Nhóm đã thống nhất Coding Task sẽ triển khai chưa?

**Bước 1: Xây dựng Development Context**

### Mục tiêu: Sử dụng AI để trích xuất từ **AI-Ready Specification Package** và hệ thống hiện có những thông tin cần thiết cho **coding task đã được lựa chọn ở Bước 0**

Task Context giúp Developer và AI cùng hiểu rõ:

- Task cần hiện thực hành vi nào.
- Những thành phần nào của hệ thống có liên quan.
- Cần tái sử dụng hoặc thay đổi những gì.
- Những Business Rules, Acceptance Criteria và ràng buộc kỹ thuật nào phải được tuân thủ.
- Những thông tin nào còn thiếu và cần Human xác nhận trước khi coding.

**Nguyên tắc:** Chỉ đưa vào Task Context những thông tin liên quan trực tiếp đến coding task. Không tóm tắt toàn bộ Specification Package hoặc toàn bộ hệ thống. Task Context cần trả lời được các câu hỏi sau

- Coding task này thuộc User Story và Acceptance Criteria nào?
- Những Business Rules nào cần được hiện thực trong task?
- Những module, màn hình hoặc UI component nào liên quan?
- Những service, API hoặc utility nào có thể tái sử dụng hoặc cần thay đổi?
- Những data entity, DTO hoặc trạng thái dữ liệu nào bị ảnh hưởng?
- Những file hoặc thành phần source code hiện có nào cần được xem xét?
- Những coding conventions và technical constraints nào cần tuân thủ?
- Những dependency, rủi ro kỹ thuật hoặc thông tin chưa rõ nào có thể ảnh hưởng đến việc coding?

### Input

- Coding task đã được lựa chọn ở Bước 0
- AI-Ready Specification Package
- Architecture Blueprint
- Existing Source Code
- Existing APIs
- Existing Data Model
- Coding Standards

AI cần sử dụng coding task làm tiêu chí để **truy xuất và chắt lọc context**, không đưa toàn bộ các tài liệu trên vào output.

### **Prompt gợi ý**

_Bạn là một Senior Full-Stack Software Engineer chuẩn bị hiện thực hóa một coding task của chức năng_ **_Dynamic Appointment Rescheduling & Waiting List Management_** _trên hệ thống MedBook._

#### Coding task

- _Task ID: \[Task ID\]_
- _Task name: \[Tên task\]_
- _Task objective: \[Mục tiêu của task\]_
- _Related User Story: \[User Story liên quan\]_

_Dựa trên:_

- _AI-Ready Specification Package_
- _Architecture Blueprint_
- _Existing Source Code_
- _Existing APIs_
- _Existing Data Model_
- _Coding Standards_

_Hãy xây dựng_ **_Task Context_** _cho coding task trên._

_Không sinh mã nguồn và không lập kế hoạch coding ở bước này._

_Chỉ truy xuất và trình bày những thông tin liên quan trực tiếp đến task, bao gồm:_

- _Requirement, User Story và Acceptance Criteria liên quan_
- _Business Rules cần hiện thực_
- _Module, màn hình hoặc UI component liên quan_
- _Service, API hoặc utility có thể tái sử dụng hoặc cần thay đổi_
- _Data entity, DTO và trạng thái dữ liệu liên quan_
- _Source code hoặc file hiện có cần xem xét_
- _Coding conventions và technical constraints_
- _Dependencies và technical risks_
- _Assumptions, thông tin còn thiếu hoặc câu hỏi cần Human xác nhận_

_Với mỗi nội dung, hãy chỉ rõ:_

1. _Thông tin hoặc thành phần liên quan._
2. _Mối liên hệ với coding task._
3. _Cách dự kiến sử dụng, tái sử dụng hoặc thay đổi._
4. _Requirement, Business Rule hoặc Acceptance Criteria làm căn cứ._

_Yêu cầu:_

- _Không đưa vào các thông tin không liên quan trực tiếp đến task._
- _Không tự tạo thêm Business Rule, API contract hoặc giả định mới._
- _Không đề xuất thay đổi ngoài phạm vi của coding task._
- _Nội dung chưa có đủ căn cứ phải được đánh dấu_ **_Cần xác nhận_**_._
- _Nếu không tìm thấy thông tin cần thiết trong các tài liệu đầu vào, phải nêu rõ thông tin còn thiếu thay vì tự suy luận._

### **Output mong đợi**

File: Day03/activity1-development/development-context.md

### **Human Review**

Sau khi AI trả kết quả, nhóm cần review:

□ Task Context có bám đúng coding task đã lựa chọn không?

□ Có thông tin nào không liên quan hoặc làm context trở nên quá rộng không?

□ User Story, Acceptance Criteria và Business Rules liên quan đã được xác định đầy đủ chưa?

□ AI có xác định đúng module, UI component, service và API liên quan không?

□ Các thành phần hiện có có được ưu tiên tái sử dụng hợp lý không?

□ Data entity, DTO và trạng thái dữ liệu có nhất quán với Business Rules và API Contract không?

□ AI có đề xuất thay đổi nào vượt ngoài phạm vi coding task không?

□ Coding conventions và technical constraints có phù hợp với source code hiện tại không?

□ Dependencies và technical risks quan trọng đã được nhận diện chưa?

□ Có assumption nào do AI tự tạo ra mà chưa được Human xác nhận không?

□ Các thông tin còn thiếu hoặc câu hỏi mở đã được đánh dấu rõ chưa?

□ Task Context đã đủ và đúng để chuyển sang xây dựng Implementation Blueprint chưa?

**Bước 2:** **AI-Assisted Coding**

**Mục tiêu:** Sử dụng AI để hiện thực **coding task** đã lựa chọn dựa trên **Development Context** đã được Human xác nhận. Trong bước này, AI hỗ trợ Developer sinh mã nguồn, giải thích các quyết định kỹ thuật và hiện thực các Business Rules liên quan. Human chịu trách nhiệm xem xét, đánh giá và quyết định chấp nhận hoặc điều chỉnh mã nguồn trước khi chuyển sang kiểm thử.

**Prompt gợi ý:**

## Prompt gợi ý

Bạn là một Senior Full-Stack Software Engineer đang hiện thực hóa một coding task của chức năng **Dynamic Appointment Rescheduling & Waiting List Management** trên hệ thống MedBook.

Dựa trên:

- Development Context
- Existing Source Code
- Coding Standards

Hãy hiện thực coding task đã lựa chọn.

Trước khi sinh mã nguồn, hãy tóm tắt ngắn gọn:

- Những thành phần sẽ được thay đổi hoặc tái sử dụng.
- Những Business Rules sẽ được hiện thực.
- Những giả định hoặc thông tin cần Human xác nhận (nếu có).

Sau đó:

- Sinh mã nguồn cho coding task.
- Tóm tắt các thay đổi đã thực hiện.
- Liệt kê những nội dung chưa được hiện thực (nếu có).

Không mở rộng phạm vi ngoài Development Context.

**Output** Gồm 2 phần: Source Code và coding-log.md

Source Code là phần code liên quan đến task đã lựa chọn.

coding-log.md bao gồm:

- Coding task đã thực hiện
- Các file hoặc thành phần đã thay đổi
- Business Rules đã hiện thực
- Các giả định (nếu có)
- Những nội dung còn lại cần thực hiện

**Human review**

## Những câu hỏi cần kiểm soát được

- Coding task đã được hiện thực đầy đủ chưa?
- AI có tái sử dụng đúng các thành phần hiện có không?
- Business Rules và Acceptance Criteria đã được hiện thực đúng chưa?
- AI có đưa ra giả định hoặc thay đổi nào ngoài Development Context không?
- Mã nguồn đã sẵn sàng để chuyển sang Unit Testing chưa?

## Bước 3: AI-Assisted Unit Testing

### **Mục tiêu:** Sử dụng AI để xây dựng Unit Tests cho các thành phần vừa được hiện thực, giúp xác minh Business Rules và các hành vi quan trọng của coding task trước khi chuyển sang Code Review. Trong bước này, AI hỗ trợ sinh Unit Tests và giải thích phạm vi kiểm thử. Human chịu trách nhiệm đánh giá chất lượng của các test cases và quyết định chúng đã đủ để kiểm chứng chức năng hay chưa

**Nguyên tắc:** Unit Test tập trung kiểm tra hành vi (behavior) của coding task, không kiểm tra chi tiết cài đặt (implementation details).

### **Prompt gợi ý**

_Bạn là một Senior Software Engineer và Test Engineer._

_Dựa trên:_

- _Development Context_
- _Source Code vừa được hiện thực_
- _Business Rules_
- _Acceptance Criteria_
- _Coding Standards_

_Hãy xây dựng Unit Tests cho coding task đã lựa chọn._

_Đối với mỗi test, hãy chỉ rõ:_

- _Scenario được kiểm thử_
- _Business Rule hoặc Acceptance Criteria liên quan_
- _Expected behavior_
- _Dependency cần mock (nếu có)_

_Sau đó:_

- _Sinh Unit Test source code._
- _Tóm tắt phạm vi kiểm thử._
- _Chỉ ra những trường hợp chưa được bao phủ hoặc khó kiểm thử._

_Không tạo Unit Tests ngoài phạm vi của coding task._

### **Output**

- Unit Test Source Code
- unit-test-report.md

Trong đó **unit-test-report.md** bao gồm:

- Các scenarios đã kiểm thử
- Business Rules và Acceptance Criteria đã bao phủ
- Các dependency được mock
- Những trường hợp chưa được kiểm thử
- Các giả định hoặc hạn chế (nếu có)

### **Human Review**

Sau khi AI hoàn thành, nhóm cần thảo luận:

- Các Unit Tests đã kiểm chứng đúng hành vi của coding task chưa?
- Business Rules quan trọng đã được bao phủ chưa?
- Có test nào phụ thuộc vào implementation thay vì behavior không?
- Có trường hợp quan trọng nào chưa được kiểm thử?
- Nhóm đã sẵn sàng chuyển sang Code Review chưa?

**Bước 4: AI-Assisted Code Review**

### **Mục tiêu:** Sử dụng AI để review mã nguồn và Unit Tests của coding task, phát hiện các vấn đề quan trọng và đề xuất hướng cải thiện

Human chịu trách nhiệm đánh giá các đề xuất của AI, quyết định vấn đề nào cần xử lý và xác nhận phiên bản code cuối cùng trước khi bàn giao sang QA.

**Nguyên tắc:** AI chỉ đề xuất. Mọi thay đổi mã nguồn cần được Human xem xét và chấp nhận.

### Nội dung review

Nhóm có thể sử dụng AI để xem xét các khía cạnh sau:

- Functional correctness
- Business Rule compliance
- Tính nhất quán giữa các thành phần liên quan
- Maintainability và readability
- Reliability và error handling
- Security
- Chất lượng và mức độ bao phủ của Unit Tests

Không nhất thiết phải đánh giá tất cả các tiêu chí với mức độ chi tiết như nhau. Nhóm nên ưu tiên các rủi ro quan trọng nhất đối với coding task đã thực hiện.

### Những câu hỏi cần trả lời

- Code có thực hiện đúng coding task, Business Rules và Acceptance Criteria không?
- Có vấn đề nào có thể gây lỗi, khó bảo trì hoặc ảnh hưởng đến chức năng hiện có không?
- Unit Tests có đủ để phát hiện các lỗi quan trọng không?
- Đề xuất nào của AI nên được chấp nhận, điều chỉnh hoặc từ chối?
- Sau khi cải thiện, code đã sẵn sàng để bàn giao sang QA chưa?

### **Prompt gợi ý**

_Bạn là một Senior Full-Stack Software Engineer đang review mã nguồn và Unit Tests của một coding task thuộc chức năng_ **_Dynamic Appointment Rescheduling & Waiting List Management_** _trên hệ thống MedBook._

_Dựa trên:_

- _Development Context_
- _Source Code_
- _Unit Tests_
- _Business Rules và Acceptance Criteria liên quan_
- _Coding Standards_

_Hãy review code và tập trung vào các vấn đề có ảnh hưởng đáng kể đến:_

- _Functional correctness_
- _Business Rule compliance_
- _Maintainability_
- _Reliability_
- _Security_
- _Unit Test quality_

_Với mỗi vấn đề, hãy trình bày:_

- _Vấn đề và vị trí liên quan_
- _Mức độ: Critical / Major / Minor_
- _Tác động_
- _Đề xuất cải thiện_

_Không sửa mã nguồn cho đến khi Human xác nhận._

### **Human Review**

Human không bắt buộc phải chấp nhận mọi đề xuất của AI. Những đề xuất không phù hợp với yêu cầu, kiến trúc hoặc phạm vi coding task có thể được điều chỉnh hoặc từ chối.

- AI phát hiện được vấn đề nào có giá trị nhất?
- Có đề xuất nào của AI không phù hợp? Vì sao?
- Human đã phải đưa ra những quyết định nào?
- Code và Unit Tests đã đủ sẵn sàng để bàn giao sang QA chưa?

### **Cải thiện mã nguồn**

Sau khi Human xác nhận, yêu cầu AI chỉ xử lý các issue đã được chấp nhận.

Sau khi sửa:

- Review lại các thay đổi quan trọng.
- Chạy lại Unit Tests.
- Xác nhận không phát sinh regression rõ ràng.

### **Output**

- Source Code và Unit Tests đã cập nhật
- review-report.md

review-report.md có thể bao gồm:

- Các issue quan trọng được phát hiện
- Human Decision
- Các issue đã xử lý
- Các issue chưa xử lý
- Kết quả chạy lại Unit Tests
- Rủi ro còn lại

## Bước 5: Development Quality Gate

### **Mục tiêu:** Đánh giá xem coding task đã đáp ứng các tiêu chí chất lượng tối thiểu để được bàn giao sang giai đoạn Quality Assurance hay chưa

AI hỗ trợ tổng hợp bằng chứng từ các artifact đã tạo trong quá trình phát triển. Human chịu trách nhiệm xem xét các bằng chứng, đánh giá rủi ro và đưa ra quyết định cuối cùng.

**Nguyên tắc:** AI hỗ trợ đánh giá và tổng hợp bằng chứng; Human quyết định task có đủ điều kiện chuyển sang QA hay không.

### Những câu hỏi cần trả lời

- Coding task có được thực hiện đúng phạm vi đã lựa chọn không?
- Business Rules và Acceptance Criteria liên quan đã được hiện thực chưa?
- Unit Tests đã được thực thi và đạt yêu cầu chưa?
- Code Review đã hoàn thành chưa?
- Có Critical Issue hoặc rủi ro nào ngăn cản việc bàn giao sang QA không?
- Những hạn chế hoặc vấn đề nào QA cần biết trước khi kiểm thử?

### **Prompt gợi ý**

_Bạn là Technical Lead của dự án MedBook._

_Dựa trên:_

- _Task Plan_
- _Development Context_
- _Source Code và Coding Log_
- _Unit Tests và Unit Test Report_
- _Code Review Report_

_Hãy đánh giá mức độ sẵn sàng của coding task trước khi bàn giao sang Quality Assurance._

_Đối với từng tiêu chí sau, hãy đánh giá_ **_Đạt / Chưa đạt_** _và nêu bằng chứng:_

1. _Coding task được thực hiện đúng phạm vi._
2. _Business Rules và Acceptance Criteria liên quan đã được hiện thực._
3. _Unit Tests đã được thực thi và đạt yêu cầu._
4. _Code Review đã hoàn thành._
5. _Không còn Critical Issue chưa được xử lý._
6. _Các hạn chế, giả định và rủi ro còn lại đã được ghi nhận._

_Cuối cùng, hãy:_

- _Tóm tắt những gì đã được hoàn thành._
- _Chỉ ra các rủi ro hoặc vấn đề còn tồn tại._
- _Đề xuất một trong hai kết quả:_
  - **_PASS – Ready for QA_**
  - **_FAIL – Not Ready for QA_**

_Nếu kết quả là_ **_FAIL_**_, hãy chỉ ra những công việc cần hoàn thành trước khi bàn giao._

### **Human Review**

Sau khi AI tổng hợp kết quả, nhóm xem xét và đưa ra quyết định cuối cùng:

- **PASS – Ready for QA**
- **FAIL – Return to Development**

Human có thể không đồng ý với đề xuất của AI nếu bằng chứng chưa đầy đủ hoặc rủi ro chưa được đánh giá đúng.

### **Output**

development-handoff.md

Nội dung có thể bao gồm:

- Coding task đã thực hiện
- Các thành phần chính đã thay đổi
- Business Rules và Acceptance Criteria đã hiện thực
- Kết quả Unit Tests
- Kết quả Code Review
- Known Issues và rủi ro còn lại
- Kết luận của AI
- Quyết định cuối cùng của Human

## Deliverables

Mỗi nhóm trình bày kết quả trong 5 phút:

1. **Task thực hiện:** User Story được phân rã thành những task nào và nhóm đã chọn task nào?
2. **Implementation Summary:** Những component hoặc file chính nào được tạo mới hoặc thay đổi?
3. **Verification:** Unit Tests và Code Review phát hiện điều gì?
4. **Human–AI Collaboration:** AI làm tốt gì và Human phải điều chỉnh hoặc quyết định điều gì?
5. **Quality Gate Decision:** Task đã sẵn sàng chuyển sang QA chưa? Vì sao?

## Actitivy 2 – AI-Assisted Software Quality Assurance and Release Readiness

Mục tiêu: Sau khi hoàn thành Activity này, học viên sẽ có thể:

- Sử dụng AI để sinh và đánh giá các kịch bản **Integration Testing, API Testing và End-to-End Testing**.
- Phân tích kết quả kiểm thử nhằm xác định các rủi ro còn tồn tại và nguyên nhân gốc rễ.
- Đánh giá mức độ sẵn sàng của một feature trước khi chuyển sang giai đoạn phát hành (Release Readiness).
- Xác định vai trò của AI và Human trong quá trình đảm bảo chất lượng phần mềm.

Input của Activity 2: Trong Activity 2, mỗi nhóm sẽ đóng vai trò **Quality Assurance Team** và tiếp nhận **Development Package** do nhóm phát triển bàn giao sau khi hoàn thành Activity 1.

Development Package là tập hợp các artifact mô tả phạm vi chức năng đã được hiện thực, kết quả phát triển và các bằng chứng chất lượng ban đầu. Đây sẽ là nguồn ngữ cảnh chính để AI và QA xây dựng chiến lược kiểm thử, phân tích kết quả và đánh giá mức độ sẵn sàng trước khi phát hành.

- Development Package bao gồm:
- task-plan.md
- development-context.md
- coding-log.md
- unit-test-report.md
- review-report.md
- api-specification.md
- development-handoff.md

**Bước 1: Xây dựng QA-Context**

## Mục tiêu: Sử dụng AI để xây dựng ****QA Context**** từ Business Context và Development Package nhằm giúp nhóm QA hiểu rõ phạm vi kiểm thử, các hành vi cần xác minh và các rủi ro cần ưu tiên trước khi bắt đầu Quality Assurance

**Nguyên tắc:** QA Context chỉ tổng hợp những thông tin cần thiết cho hoạt động kiểm thử. Không tóm tắt toàn bộ tài liệu hoặc toàn bộ hệ thống.

## QA Context cần trả lời được các câu hỏi sau

- Phần chức năng nào sẽ được kiểm thử?
- Những Business Rules và Acceptance Criteria nào cần được xác minh?
- Những thành phần nào của hệ thống nằm trong phạm vi kiểm thử?
- Những luồng nghiệp vụ hoặc Integration Points nào cần được ưu tiên?
- Những rủi ro nào cần được lưu ý trong quá trình kiểm thử?
- Loại kiểm thử nào phù hợp với phạm vi và rủi ro của feature?

## Input

### Business Context

- Functional Requirements
- Business Rules
- Use Cases
- Acceptance Criteria

### Development Package

- development-handoff.md
- api-specification.md
- unit-test-report.md
- coding-log.md
- Source Code (các thành phần liên quan)

## Prompt gợi ý

Bạn là một **QA Lead** chịu trách nhiệm chuẩn bị hoạt động kiểm thử cho một feature trước khi bắt đầu Quality Assurance.

Dựa trên **Business Context** và **Development Package**, hãy xây dựng **QA Context** cho feature.

Trong đó, hãy xác định:

- Phạm vi kiểm thử.
- Các thành phần cần kiểm thử.
- Business Rules và Acceptance Criteria cần xác minh.
- Các luồng nghiệp vụ và Integration Points quan trọng.
- Các rủi ro cần ưu tiên.
- Đề xuất loại kiểm thử phù hợp (API Testing, Integration Testing và/hoặc End-to-End Testing).

Không thiết kế test cases ở bước này.

Nếu thiếu thông tin cần thiết, hãy đánh dấu **Cần xác nhận** thay vì tự đưa ra giả định.

## Output mong đợi

Day03/activity2-qa/qa-context.md

Gợi ý cấu trúc:

- Feature Summary
- QA Scope
- Components Under Test
- Critical Business Rules
- Acceptance Criteria to Verify
- High-Risk Areas
- Recommended Testing Strategy
- Open Questions

## Human Review

Sau khi AI xây dựng QA Context, nhóm:

- Review QA Context.
- Xác nhận phạm vi kiểm thử và các rủi ro cần ưu tiên.
- **Lựa chọn một hoặc nhiều loại kiểm thử phù hợp (API Testing, Integration Testing và/hoặc End-to-End Testing) để thực hiện trong bước tiếp theo.**

# Bước 2: AI-Assisted Test Design & Execution

## Mục tiêu: Sử dụng AI để thiết kế, xây dựng và hỗ trợ thực hiện các kịch bản kiểm thử phù hợp với phạm vi đã xác định trong ****QA Context****

Nhóm có thể lựa chọn một hoặc nhiều loại kiểm thử phù hợp như:

- API Testing
- Integration Testing
- End-to-End Testing

**Nguyên tắc:** Chỉ thiết kế và thực hiện các kịch bản kiểm thử trong phạm vi QA Context. Không kiểm thử các chức năng nằm ngoài phạm vi feature.

## Những câu hỏi cần trả lời

- Những hành vi nào cần được kiểm thử?
- Business Rules và Acceptance Criteria nào cần được xác minh?
- Test data và điều kiện thực thi là gì?
- Kết quả mong đợi của từng kịch bản là gì?
- Những lỗi hoặc rủi ro nào được phát hiện sau khi thực thi?

## Input

### QA Context

- qa-context.md

### Business Context

- Functional Requirements
- Business Rules
- Use Cases
- Acceptance Criteria

### Development Package

- development-handoff.md
- api-specification.md
- Source Code (liên quan)

## Prompt gợi ý

_Bạn là một_ **_Senior QA Engineer_** _chịu trách nhiệm kiểm thử feature._

_Dựa trên_ **_QA Context_**_, hãy thiết kế và hỗ trợ thực hiện loại kiểm thử đã được lựa chọn._

_Đối với mỗi test scenario, hãy xác định:_

- _Mục tiêu kiểm thử._
- _Business Rule hoặc Acceptance Criteria liên quan._
- _Test data hoặc preconditions._
- _Expected Result._

_Nếu phù hợp, hãy sinh mã nguồn kiểm thử theo framework của dự án._

_Sau khi thực thi (hoặc nhận kết quả thực thi từ Human), hãy:_

- _Tổng hợp kết quả._
- _Chỉ ra các test pass hoặc fail._
- _Ghi nhận các lỗi hoặc hành vi bất thường được phát hiện._

_Không thiết kế các kịch bản ngoài phạm vi QA Context._

## Output mong đợi

Tùy theo loại kiểm thử được lựa chọn:

- Test Scenarios
- Test Source Code (nếu có)
- test-execution-report.md

Trong đó **test-execution-report.md** bao gồm:

- Danh sách test scenarios
- Kết quả thực thi (Pass/Fail)
- Các defects hoặc hành vi bất thường được phát hiện
- Những Acceptance Criteria đã được xác minh
- Những nội dung chưa được kiểm thử

## Human Review

Sau khi AI hoàn thành, nhóm:

- Review các test scenarios và test source code.
- Thực thi kiểm thử trên môi trường phù hợp.
- Xác nhận kết quả thực thi.
- Ghi nhận các defects (nếu có).
- Quyết định có cần chuyển sang bước phân tích lỗi hay không.

# Bước 3: AI-Assisted Test Analysis

## Mục tiêu: Sử dụng AI để phân tích kết quả kiểm thử, xác định các defects (nếu có), đánh giá mức độ ảnh hưởng và đề xuất các hành động tiếp theo trước khi đưa ra quyết định chất lượng

**Nguyên tắc:** AI hỗ trợ phân tích kết quả kiểm thử và đề xuất nguyên nhân có thể xảy ra. Human chịu trách nhiệm xác nhận defects, đánh giá nguyên nhân và quyết định hướng xử lý.

## Những câu hỏi cần trả lời

- Những test nào đã Pass hoặc Fail?
- Có defect nào được phát hiện không?
- Defect ảnh hưởng đến Business Rules hoặc Acceptance Criteria nào?
- Nguyên nhân có thể là gì?
- Có cần bổ sung Regression Tests sau khi sửa lỗi không?

## Input

### QA Artifacts

- test-execution-report.md

### Business Context

- Functional Requirements
- Business Rules
- Acceptance Criteria

### Development Package

- development-handoff.md
- Source Code (liên quan)

## Prompt gợi ý

_Bạn là một_ **_QA Lead_** _chịu trách nhiệm phân tích kết quả kiểm thử của feature._

_Dựa trên:_

- _Test Execution Report_
- _Business Context_
- _Development Package_

_Hãy phân tích kết quả kiểm thử._

_Nếu phát hiện defects, hãy:_

- _Phân loại mức độ ảnh hưởng (Critical, High, Medium hoặc Low)._
- _Xác định Business Rule hoặc Acceptance Criteria bị ảnh hưởng._
- _Đề xuất nguyên nhân có thể xảy ra._
- _Đề xuất hướng xử lý và Regression Tests cần thực hiện sau khi sửa._

_Nếu không phát hiện defects, hãy tóm tắt các bằng chứng cho thấy feature đã đáp ứng phạm vi kiểm thử._

_Không đưa ra kết luận Release Readiness ở bước này._

## Output mong đợi

Day03/activity2-qa/test-analysis-report.md

Gợi ý cấu trúc:

- Test Execution Summary
- Defects Identified (nếu có)
- Impact Assessment
- Possible Root Causes
- Regression Testing Recommendations
- Open Issues

## Human Decision

Sau khi AI hoàn thành, nhóm:

- Review kết quả phân tích.
- Xác nhận defects và mức độ ảnh hưởng.
- Xác nhận nguyên nhân hoặc hướng xử lý.
- Quyết định feature có đủ điều kiện để chuyển sang bước đánh giá cuối cùng hay không.

# Bước 4: QA Assessment

## Mục tiêu: Sử dụng AI để tổng hợp các bằng chứng kiểm thử và hỗ trợ nhóm QA đánh giá mức độ sẵn sàng của ****phần chức năng đã kiểm thử****

Human chịu trách nhiệm xem xét các bằng chứng, đánh giá rủi ro còn lại và đưa ra quyết định cuối cùng.

**Nguyên tắc:** AI hỗ trợ tổng hợp và phân tích bằng chứng kiểm thử. Human chịu trách nhiệm đưa ra quyết định chất lượng.

## Những câu hỏi cần trả lời

- Các Business Rules và Acceptance Criteria đã được xác minh đến mức nào?
- Những loại kiểm thử nào đã được thực hiện?
- Những rủi ro hoặc hạn chế nào còn tồn tại?
- Những nội dung nào chưa được kiểm thử?
- Feature đã sẵn sàng cho giai đoạn tiếp theo chưa?

## Input

### QA Artifacts

- qa-context.md
- test-execution-report.md
- test-analysis-report.md

### Development Package

- development-handoff.md

## Prompt gợi ý

_Bạn là một_ **_QA Lead_** _chịu trách nhiệm đánh giá kết quả Quality Assurance của feature._

_Dựa trên:_

- _QA Context_
- _Test Execution Report_
- _Test Analysis Report_
- _Development Handoff_

_Hãy tổng hợp kết quả kiểm thử và đánh giá chất lượng của feature._

_Đối với từng Business Rule hoặc Acceptance Criteria đã được kiểm thử, hãy chỉ rõ:_

- _Đã được xác minh hay chưa._
- _Bằng chứng kiểm thử liên quan._
- _Những rủi ro hoặc hạn chế còn tồn tại._

_Cuối cùng, hãy đưa ra một trong các khuyến nghị sau:_

- **_Ready for Next Stage_**
- **_Ready with Known Risks_**
- **_Not Ready_**

_Giải thích rõ căn cứ cho khuyến nghị và các vấn đề cần được xử lý tiếp theo (nếu có)._

## Output mong đợi

```
Day03/activity2-qa/qa-assessment.md
```

Gợi ý cấu trúc:

1. QA Summary
2. Test Coverage Summary
3. Acceptance Criteria Verification
4. Remaining Risks
5. Recommendations
6. QA Assessment

## Human Decision

Sau khi AI hoàn thành, nhóm:

- Review QA Assessment.
- Đánh giá các rủi ro còn lại.
- Xác nhận mức độ đáp ứng Acceptance Criteria.
- Đưa ra quyết định cuối cùng về mức độ sẵn sàng của feature.

## Deliverables

Mỗi nhóm trình bày kết quả trong 5 phút với các nội dung:

- QA Strategy: Nhóm đã lựa chọn loại kiểm thử nào? Vì sao?
- QA Findings: Những kết quả hoặc defects quan trọng được phát hiện.
- Human-AI Collaboration: AI hỗ trợ tốt nhất ở bước nào? Human phải đưa ra những quyết định nào?
- QA Assessment: Nhóm đánh giá mức độ sẵn sàng của feature như thế nào? Vì sao?
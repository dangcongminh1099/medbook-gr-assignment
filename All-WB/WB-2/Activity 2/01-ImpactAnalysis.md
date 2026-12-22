# Impact Analysis — Dynamic Appointment Rescheduling & Waiting List Management

> **Dự án:** MedBook  
> **Giai đoạn:** Activity 2 — Bước 1: Impact Analysis (Phân tích tác động)  
> **Vai trò thực hiện:** Software Architect  
> **Đầu vào (Knowledge Sources):**  
> 1. *Requirement Context (Activity 1):* `BusinessProblem.md`, `BusinessRules.md`, `UserStories.md`, `AcceptanceCriteria.md`, `RequirementReview.md`, `PrioritizedBacklog.md`.  
> 2. *Current System Context (MedBook Baseline):* Node.js 20, Express 4, PostgreSQL 16 (6 bảng: `patients`, `users`, `specializations`, `doctors`, `slots`, `appointments`), 16 REST APIs, 14 integration tests.  

---

## 1. Xây dựng Task-specific Context

Trước khi phân tích tác động, các thông tin liên quan trực tiếp đến chức năng mới được trích xuất và cô đọng thành **Task-specific Context**:

### 1.1. User Stories & Acceptance Criteria liên quan trực tiếp
* **US-01 / AC-01.x:** Bệnh nhân đăng ký vào danh sách chờ khám khi hết slot (chọn đích danh Bác sĩ hoặc chuyên khoa, chặn trùng lịch cá nhân, chặn khi slot vẫn còn trống).
* **US-02 & US-10 / AC-10.x:** Tự động kích hoạt khi có slot trống $\rightarrow$ Xếp hạng ứng viên (Ưu tiên y tế > FIFO `created_at` > loại trừ trùng lịch) $\rightarrow$ Khóa tạm slot (`reserved`) và gửi đề xuất kèm đếm ngược 15 phút.
* **US-03 & US-11 / AC-03.x:** Bệnh nhân phản hồi đề xuất (Đồng ý $\rightarrow$ tạo lịch `booked`; Từ chối hoặc Timeout 15 phút $\rightarrow$ chuyển tiếp ứng viên tiếp theo).
* **US-06 & US-07:** Nhân viên y tế thẩm định/gán mức ưu tiên y tế (*High/Medium/Normal*), và quyền can thiệp thủ công (Manual Override) gán slot cấp cứu hoặc xử lý slot sát giờ (< 30 phút).

### 1.2. Business Rules ràng buộc
* **Kế thừa:** BR-02 (Không đặt 2 lịch trùng giờ), BR-03 (1 slot tối đa 1 lịch hoạt động), BR-07 (Chỉ đặt slot `available`), BR-08 (Hủy lịch giải phóng slot), BR-09 (Chỉ hủy lịch của chính mình; Staff hủy của bất kỳ ai), BR-12 (Chỉ có 2 vai trò đăng nhập `patient` và `staff`, Bác sĩ là dữ liệu).
* **Quy tắc mới:** BR-WL-01 (Kích hoạt khi slot `available` và $\ge 30$ phút trước giờ khám), BR-WL-02 (Slot sát giờ < 30 phút chuyển Staff can thiệp trực tiếp), BR-WL-03 (Thuật toán xếp hạng High > Medium > Normal > FIFO), BR-WL-04 (Timeout 15 phút, slot tạm khóa không cho người ngoài đặt), BR-WL-05 (Chuyển tiếp khi từ chối/timeout; 2 lần timeout chuyển `inactive`), BR-WL-06 (Chống xung đột lịch cá nhân), BR-WL-07 (Manual Override).

### 1.3. Ràng buộc kỹ thuật & kiến trúc (8 Nguyên tắc bất biến)
* **Nguyên tắc I:** Tuyệt đối không sửa đổi 16 API endpoints cũ và 14 tests hiện có (`tests/api.test.js`) phải luôn xanh.
* **Nguyên tắc II:** Tuyệt đối không thêm dependency runtime (chỉ dùng `express` và `pg`). Không dùng Redis, BullMQ, Celery hay ORM.
* **Nguyên tắc III & IV:** Kiến trúc phân lớp nghiêm ngặt (Route $\rightarrow$ Service $\rightarrow$ Repository, Service không gọi Service khác); 100% SQL thuần tham số hóa chống SQL Injection.
* **Nguyên tắc V:** Đổi trạng thái slot và đề xuất phải nằm trong Database Transaction với Row-level Lock (`SELECT ... FOR UPDATE`).
* **Bảo mật & Quyền riêng tư:** Kiểm tra quyền sở hữu dữ liệu người dùng (`WHERE patient_id = $1`) bắt buộc nằm ở tầng Service.

---

## 2. Phân tích tác động chi tiết (Impact Analysis)

### 2.1. Phân loại mức độ tác động lên các thành phần hệ thống

#### A. Thành phần hiện có được Tái sử dụng (Reuse)
1. **Middleware xác thực & phân quyền:** `demoAuth.js` (nhận diện `x-demo-user-id`) và `requireRole.js` (kiểm tra vai trò `patient` / `staff`) $\rightarrow$ *Tái sử dụng 100% không sửa đổi*.
2. **Quản lý Bác sĩ & Chuyên khoa:** `doctorRepository.js`, `doctors.routes.js`, các bảng `doctors`, `specializations` $\rightarrow$ *Tái sử dụng 100% để hiển thị danh mục và kiểm tra chuyên khoa phù hợp*.
3. **Quản lý Người dùng & Bệnh nhân:** `userRepository.js`, bảng `patients`, bảng `users` $\rightarrow$ *Tái sử dụng để liên kết `patient_id`*.
4. **Cơ chế kiểm tra trùng lịch:** Logic kiểm tra một bệnh nhân không có 2 lịch trùng giờ trong `appointmentRepository` $\rightarrow$ *Tái sử dụng để lọc ứng viên trong hàng chờ (BR-WL-06)*.

#### B. Thành phần hiện có cần Mở rộng hoặc Sửa đổi (Extend / Modify)
1. **Bảng `slots` (Database Entity):**
   * *Hiện tại:* `status in ('available', 'booked')`.
   * *Mở rộng (Extend):* Cần hỗ trợ trạng thái tạm giữ chỗ khi đang gửi đề xuất 15 phút $\rightarrow$ Mở rộng enum `status` thêm giá trị `'reserved'` (`check (status in ('available', 'booked', 'reserved'))`).
2. **`slotRepository.js` & `slotService.js`:**
   * *Mở rộng (Extend):* Bổ sung hàm cập nhật trạng thái slot sang `'reserved'` kèm row-lock (`SELECT FOR UPDATE` — chỉ giữ lock trong Transaction vài ms lúc đổi trạng thái, không giữ DB lock trong thời gian dài), và giải phóng slot từ `'reserved'` về `'available'` khi từ chối hoặc hết hạn timeout.
3. **`appointmentService.js` (Luồng Hủy lịch):**
   * *Mở rộng (Extend):* Hiện tại khi hủy lịch (`cancelAppointment`), service chỉ cập nhật appointment sang `cancelled` và slot sang `available`. Cần mở rộng: Sau khi hủy lịch thành công, nếu slot cách giờ khám $\ge 30$ phút $\rightarrow$ kích hoạt quy trình quét và kết nối với danh sách chờ.

#### C. Thành phần Mới cần bổ sung (New Components)
1. **Database Tables mới:**
   * **`waiting_list`:** Lưu danh sách đăng ký chờ (`id`, `patient_id`, `doctor_id` (nullable), `specialization_id`, `preferred_date`, `priority` (High/Medium/Normal), `status` (waiting/offered/fulfilled/cancelled/inactive), `timeout_count`, `created_at`).
   * **`slot_offers` (Đề xuất slot):** Quản lý vòng đời đề xuất 15 phút (`id`, `slot_id`, `waiting_list_id`, `patient_id`, `status` (pending/accepted/rejected/expired/overridden), `expires_at`, `created_at`).
   * **`waiting_list_audit_logs`:** Ghi vết khi Staff đổi mức ưu tiên hoặc can thiệp Manual Override (R-04).
2. **Repositories mới:**
   * **`waitingListRepository.js`:** Chứa toàn bộ câu lệnh SQL thuần tham số hóa để thêm, sửa, tìm kiếm ứng viên theo thuật toán ưu tiên (High > Medium > Normal > FIFO `created_at`), khóa dòng và cập nhật trạng thái hàng chờ.
   * **`slotOfferRepository.js`:** Chứa SQL thao tác với bảng `slot_offers` (tạo offer, đổi status, kiểm tra offer quá hạn).
3. **Services mới:**
   * **`waitingListService.js`:** Chứa toàn bộ nghiệp vụ đăng ký chờ, thẩm định ưu tiên y tế của Staff, thuật toán matching tìm bệnh nhân phù hợp khi có slot trống, xử lý bệnh nhân chấp nhận/từ chối đề xuất, và kiểm tra timeout.
4. **Routes / Endpoints mới (REST APIs):**
   * `POST /api/waiting-list`: Bệnh nhân đăng ký vào hàng chờ (US-01).
   * `GET /api/waiting-list/my`: Bệnh nhân xem các yêu cầu chờ của mình (US-04).
   * `DELETE /api/waiting-list/:id`: Bệnh nhân hủy yêu cầu chờ (US-04).
   * `GET /api/waiting-list`: Staff xem danh sách chờ phân loại theo ngày/bác sĩ/ưu tiên (US-05).
   * `PATCH /api/waiting-list/:id/priority`: Staff cập nhật mức độ ưu tiên y tế (US-06).
   * `GET /api/proposals/my`: Bệnh nhân xem đề xuất slot đang mở kèm thời gian còn lại (US-02).
   * `POST /api/proposals/:id/accept`: Bệnh nhân chấp nhận đề xuất (US-03).
   * `POST /api/proposals/:id/reject`: Bệnh nhân từ chối đề xuất (US-03).
   * `POST /api/waiting-list/manual-override`: Staff can thiệp gán trực tiếp (US-07).

---

## 3. Bảng Ma trận Phân tích Tác động (Impact Analysis Matrix)

| Requirement / AC | Module / Component bị tác động | Loại thay đổi | API & Dữ liệu liên quan | Mức độ tác động | Ghi chú kỹ thuật & Truy vết |
| :--- | :--- | :---: | :--- | :---: | :--- |
| **US-01 / AC-01.x**<br>*(Đăng ký hàng chờ)* | • `waitingListRepository`<br>• `waitingListService`<br>• `waitingList.routes` | **New** | • API mới: `POST /api/waiting-list`<br>• Table mới: `waiting_list`<br>• Table tái sử dụng: `slots`, `doctors` | **Medium** | Kiểm tra slot đã hết trống chưa; kiểm tra BR-02 (không trùng lịch cá nhân); gán ưu tiên mặc định `Normal`. |
| **US-02 / AC-10.x**<br>*(Xem đề xuất & đếm ngược)* | • `slotOfferRepository`<br>• `waitingListService`<br>• `proposals.routes` | **New** | • API mới: `GET /api/proposals/my`<br>• Table mới: `slot_offers` | **Low** | Trả về thời gian hết hạn `expires_at` để frontend hiển thị đồng hồ đếm ngược 15 phút. |
| **US-03 / AC-03.x**<br>*(Chấp nhận / Từ chối)* | • `waitingListService`<br>• `slotOfferRepository`<br>• `slotRepository`<br>• `appointmentRepository` | **New** (Service/Route)<br>**Extend** (Slot state) | • API mới: `POST /api/proposals/:id/accept`, `/reject`<br>• Table: `slots` (chuyển `booked`), `appointments` (tạo mới `booked`), `slot_offers`, `waiting_list` | **High** | Phải bọc trong 1 Transaction với Row-lock (`SELECT FOR UPDATE`); nếu thành công chuyển slot sang `booked`, nếu từ chối kích hoạt chuyển tiếp người sau. |
| **US-04**<br>*(Xem/Hủy chờ)* | • `waitingListService`<br>• `waitingListRepository` | **New** | • API mới: `GET /api/waiting-list/my`, `DELETE /api/waiting-list/:id` | **Low** | Kiểm tra quyền sở hữu tại Service (`patient_id = currentUser.patient_id`). |
| **US-05, US-06**<br>*(Staff quản lý & gán ưu tiên)* | • `waitingListService`<br>• `waitingListRepository`<br>• `auditLogRepository` | **New** | • API mới: `GET /api/waiting-list`, `PATCH /api/waiting-list/:id/priority`<br>• Table: `waiting_list`, `waiting_list_audit_logs` | **Medium** | Kiểm tra role `staff`; ghi audit log khi đổi mức ưu tiên (R-04). |
| **US-07 / BR-WL-02, 07**<br>*(Staff Manual Override)* | • `waitingListService`<br>• `slotRepository`<br>• `appointmentRepository` | **New** (API)<br>**Extend** (Slot) | • API mới: `POST /api/waiting-list/manual-override`<br>• Table: `slots`, `appointments`, `slot_offers` | **High** | Cho phép gán trực tiếp cho ca cấp cứu hoặc xử lý slot < 30 phút; hủy bỏ đề xuất tự động đang chờ nếu có. |
| **US-10 / AC-10.x**<br>*(Tự động quét & gửi đề xuất)* | • `appointmentService`<br>• `waitingListService`<br>• `slotRepository` | **Extend** (`appointmentService`)<br>**New** (Matching logic) | • Luồng hủy lịch cũ: `POST /api/appointments/:id/cancel`<br>• Table: `slots` (chuyển sang `reserved`), `waiting_list`, `slot_offers` | **High** | Điểm tích hợp quan trọng nhất: Khi hủy lịch thành công, trigger logic quét hàng chờ. Không phá vỡ response của API hủy lịch cũ. |
| **US-11 / AC-03.x**<br>*(Xử lý Timeout 15p)* | • `waitingListService`<br>• `slotOfferRepository` | **New** | • Background Worker hoặc Lazy Trigger khi kiểm tra slot<br>• Table: `slot_offers` (chuyển `expired`), `waiting_list` | **Medium** | Không dùng Redis/Celery (Nguyên tắc II). Dùng SQL truy vấn `NOW() > expires_at` kèm row-lock. |

---

## 4. Business Flow & Integration Points (Các điểm tích hợp nghiệp vụ)

1. **Integration Point 1: Luồng Hủy lịch $\rightarrow$ Kích hoạt Hàng chờ (Trigger on Cancel)**
   * *Vị trí:* `appointmentService.cancelAppointment()`.
   * *Cách thức:* Sau khi câu lệnh SQL hủy lịch thành công và slot chuyển về `available`, service gọi hàm điều phối `waitingListService.processAvailableSlot(slotId)`. Nếu slot cách giờ khám < 30 phút, dừng lại để Staff xử lý thủ công (BR-WL-02).
2. **Integration Point 2: Chấp nhận đề xuất $\rightarrow$ Tạo lịch hẹn chính thức (Accept Offer $\rightarrow$ Book Appointment)**
   * *Vị trí:* `waitingListService.acceptProposal(proposalId, patientId)`.
   * *Cách thức:* Trong cùng một Database Transaction, slot được chuyển từ `'reserved'` $\rightarrow$ `'booked'`, gọi `appointmentRepository.createAppointment()` tạo lịch hẹn `booked`, và đánh dấu `waiting_list.status = 'fulfilled'`. Bảo vệ tuyệt đối bằng partial unique index `one_active_appointment_per_slot`.

---

## 5. Rủi ro, Ràng buộc & Các câu hỏi mở cần lưu ý

1. **Rủi ro Concurrency (Tranh chấp đồng thời - R-03):** Nếu bệnh nhân bấm chấp nhận đúng lúc hết 15 phút và hệ thống đang chuyển người khác $\rightarrow$ Bắt buộc dùng `SELECT ... FOR UPDATE` trên dòng của `slot_offers` và `slots`.
2. **Ràng buộc hiệu năng Timeout:** Vì không được cài thêm Redis/Message Queue (Nguyên tắc II), cơ chế kiểm tra timeout 15 phút sẽ cần một giải pháp nhẹ (ví dụ: timer trong Node.js hoặc trigger kiểm tra khi truy vấn).
3. **Độ an toàn của 14 Integration Tests cũ:** Các bảng và API mới phải được thêm độc lập; bảng `slots` chỉ mở rộng thêm trạng thái `reserved` mà không làm thay đổi các test case kiểm tra `available` và `booked`.

---

## 6. Human Checkpoint (Nghiệm thu Bước 1)

| Tiêu chí kiểm tra | Đánh giá của Software Architect | Human xác nhận |
| :--- | :--- | :---: |
| **1. Task-specific Context đầy đủ & chính xác?** | Đã cô đọng đầy đủ User Stories, AC, Business Rules, DB schema, 8 nguyên tắc bất biến. | [x] Đạt |
| **2. Phân loại Reuse / Extend / New hợp lý?** | Tái sử dụng tối đa auth/doctor/patient; chỉ extend bảng `slots` (thêm `reserved`) và `appointmentService`; tạo mới riêng module `waiting_list`. | [x] Đạt |
| **3. Không phá vỡ 16 API & 14 test cũ?** | 100% thay đổi chỉ thêm mới API và bảng mới, giữ nguyên contract cũ. | [x] Đạt |
| **4. Sẵn sàng sang Bước 2 (Architecture Exploration)?** | Đầy đủ dữ liệu để xây dựng 03 phương án kiến trúc khác nhau ở Bước 2. | [x] Đồng ý chuyển bước |


---

## Ghi chú nguyên tắc tích hợp Brownfield (từ kiểm chứng bản gốc)

* **Hiện trạng hệ thống cũ:** Hệ thống MedBook gốc cho phép bấm "Giữ chỗ" ngay cả khi giờ hiện tại đã quá giờ khám của slot.
* **Nguyên tắc triển khai:** Đây là chức năng mới, **ưu tiên thêm mới, không sửa các logic đặt lịch cũ** để bảo toàn 100% hành vi hiện có và 14 regression tests sẵn có.
* **Áp dụng cho phần mới:** Chỉ áp dụng điều kiện lọc slot tương lai (và còn đủ thời gian tối thiểu trước giờ khám) bên trong luồng **Waiting List & Offer Engine** mới.


---

## Bổ sung: Tác động tầng Frontend (`medbook/public/`)

- **Extend:** `medbook/public/index.html` — Nhúng module `waitingListWidget.js` để hiển thị giao diện Danh sách chờ & Đề xuất slot cho Patient và Quản lý hàng chờ & Manual Override cho Staff.
- **New:** `medbook/public/js/waitingListWidget.js` — Tận dụng CSS class có sẵn (`styles.css`), sử dụng `<select>` dropdown load dữ liệu thật từ `/api/specializations`, `/api/doctors`, `/api/slots`, `/api/waiting-list` (tuyệt đối không yêu cầu người dùng nhập ID nội bộ).

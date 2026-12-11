# Architecture Evaluation & Decision (ADR) — Dynamic Appointment Rescheduling & Waiting List Management

> **Dự án:** MedBook  
> **Giai đoạn:** Activity 2 — Bước 3: Architecture Evaluation and Decision  
> **Vai trò thực hiện:** Software Architect & Independent Architecture Reviewer & Lead Human Architect  
> **Đầu vào (Inputs):**  
> 1. *Impact Analysis Matrix:* từ `01-ImpactAnalysis.md` (Bước 1).  
> 2. *Requirement Context:* từ Activity 1 (`UserStories.md`, `AcceptanceCriteria.md`, `BusinessRules.md`).  
> 3. *03 Architecture Alternatives:* từ `02-ArchitectureAlternatives.md` (Bước 2: Option A, B, C).  

---

## 1. Đánh giá chi tiết 03 Phương án Kiến trúc (Software Architect Perspective)

Dựa trên các ràng buộc thực tế của dự án MedBook (Node.js 20, PostgreSQL 16, Express 4, không thêm dependency runtime ngoài `express`/`pg`, 16 APIs và 14 test cũ phải luôn xanh), các tiêu chí đánh giá trọng yếu được xác định:

### 1.1. Phân tích chi tiết từng phương án

#### Phương án A: Monolithic Synchronous with Lazy Evaluation
* **Điểm mạnh:**
  * Cực kỳ đơn giản về mặt triển khai: Không cần cấu hình background process, không tốn tài nguyên quản lý luồng chạy ngầm.
  * Tận dụng tối đa mã nguồn hiện có của `appointmentService.js` và `slotService.js`.
  * Dễ debug và kiểm thử cục bộ.
* **Hạn chế & Rủi ro:**
  * **Trễ xử lý Timeout (Major Flaw):** Vì dùng "Lazy Evaluation", nếu trong 1–2 giờ không có người dùng nào truy cập vào web (ví dụ ban đêm hoặc sáng sớm), các đề xuất quá hạn 15 phút sẽ bị "treo". Slot trống không thể chuyển tiếp cho bệnh nhân tiếp theo, vi phạm trực tiếp mục tiêu lấp đầy slot trống sát giờ khám (Business Goal & US-11).
  * Làm tăng thời gian phản hồi (latency) của API hủy lịch `POST /api/appointments/:id/cancel` do phải gánh thêm nghiệp vụ quét hàng chờ trong cùng 1 transaction.
* **Trade-off:** Đánh đổi tính tự động hóa và độ chính xác thời gian thực để lấy sự đơn giản trong triển khai.

#### Phương án B: Modular Service with In-Process Scheduled Background Worker
* **Điểm mạnh:**
  * **Độ tin cậy thời gian thực cao:** Tiến trình Timer nội bộ (`setInterval` chạy mỗi 30–60s) chủ động phát hiện và xử lý các đề xuất quá hạn 15 phút (`expires_at < NOW()`), tự động chuyển tiếp người sau mà không phụ thuộc vào thao tác người dùng (đáp ứng 100% US-11 và BR-WL-04, BR-WL-05).
  * **Tuân thủ 100% Nguyên tắc II:** Không cần cài thêm Redis, RabbitMQ hay BullMQ; sử dụng hoàn toàn hàm timer chuẩn của Node.js kết hợp với truy vấn SQL thuần của PostgreSQL có khóa dòng (`SELECT ... FOR UPDATE SKIP LOCKED`).
  * **Cấu trúc phân lớp sạch sẽ:** Module `waiting_list` được tách riêng (Route $\rightarrow$ Service $\rightarrow$ Repository), không làm phình to code cũ của `AppointmentService`.
* **Hạn chế & Rủi ro:**
  * Cần xử lý cẩn thận việc dọn dẹp Timer (`clearInterval`) khi server shutdown để tránh memory leak.
  * Khi mở rộng chạy nhiều máy chủ (Horizontal Scaling), các Worker có thể tranh chấp quét cùng 1 đề xuất $\rightarrow$ Bắt buộc phải dùng `FOR UPDATE SKIP LOCKED` ở tầng Database.
* **Trade-off:** Chấp nhận viết thêm một tiến trình Timer nhỏ bên trong ứng dụng Node.js để đổi lấy sự tự động hóa 100% và bảo đảm tính toàn vẹn dữ liệu.

#### Phương án C: In-Process Event-Driven Architecture (Observer Pattern)
* **Điểm mạnh:**
  * Mức độ phân tách (Loose Coupling) cao nhất: Luồng hủy lịch chỉ emit event `APPOINTMENT_CANCELLED` rồi trả về kết quả HTTP ngay lập tức, không bị nghẽn (Non-blocking).
  * Dễ dàng mở rộng thêm các tính năng sau này (như thêm Listener gửi Email, SMS, Webhook mà không sửa code cũ).
* **Hạn chế & Rủi ro:**
  * **Rủi ro mất sự kiện (In-memory Loss):** Do Nguyên tắc II cấm cài Message Broker bền vững (như Kafka hay RabbitMQ), `EventEmitter` chạy thuần trên RAM. Nếu server bị crash hoặc restart đúng lúc vừa phát event, sự kiện bị mất vĩnh viễn $\rightarrow$ slot khả dụng nhưng hàng chờ không được kích hoạt.
  * Việc phân tách bất đồng bộ khiến việc quản lý Database Transaction xuyên suốt trở nên khó khăn, khó truy vết và debug khi có lỗi xảy ra.
* **Trade-off:** Đổi lấy sự tách rời lỏng lẻo của kiến trúc nhưng phải chấp nhận rủi ro mất mát dữ liệu khi hệ thống gặp sự cố.

---

## 2. Màn Phản biện Độc lập (Independent Architecture Reviewer Challenge)

> **Góc nhìn Reviewer độc lập (Red Teaming / Phản biện gay gắt đề xuất của AI):**

1. **Phản biện Phương án B:**
   * *Reviewer chất vấn:* "AI khen Phương án B hết lời, nhưng có tính đến việc chạy `setInterval` 30 giây một lần sẽ liên tục gửi câu lệnh `SELECT` xuống PostgreSQL không? Nếu bảng `slot_offers` phình to hàng chục ngàn dòng thì việc quét liên tục này có làm nghẽn Database không?"
   * *Giải trình của Architect:* Bảng `slot_offers` chỉ quét các dòng có `status = 'pending'`. Trong thực tế một bệnh viện, số lượng đề xuất đang chờ phản hồi tại một thời điểm chỉ khoảng vài chục dòng. Khi đánh Index trên `(status, expires_at)`, câu lệnh quét này tốn dưới 2 mili-giây, hoàn toàn không gây tải cho PostgreSQL.
2. **Phản biện Phương án A:**
   * *Reviewer chất vấn:* "Phương án A bị AI chê vì Lazy Evaluation. Nhưng MedBook chỉ là bài toán Demo học phần. Liệu nhóm có đang 'Over-engineering' khi cố tình làm Worker phức tạp trong khi sinh viên chỉ cần bấm vài click để demo tính năng?"
   * *Giải trình của Architect:* Tiêu chí kiểm thử của bài tập (Acceptance Criteria AC-03-03 và AC-03-04) yêu cầu rõ ràng: *Sau 15 phút không phản hồi, hệ thống phải tự động chuyển tiếp sang người kế tiếp*. Nếu người chấm bài để yên màn hình 15 phút mà hệ thống không tự chuyển, bài làm sẽ bị đánh giá là không đạt tiêu chuẩn tự động hóa của Requirement.
3. **Phản biện Phương án C:**
   * *Reviewer chất vấn:* "Tại sao không dùng Phương án C kết hợp lưu Event vào một bảng Outbox trong PostgreSQL?"
   * *Giải trình của Architect:* Mô hình Transactional Outbox Pattern giải quyết được rủi ro mất event, nhưng sẽ làm tăng độ phức tạp triển khai lên gấp 3 lần (cần viết Outbox table, Poller, Event dispatcher), không phù hợp với quy mô và thời lượng của bài tập.

---

## 3. Bảng Ma trận Đánh đổi (Trade-off Matrix)

*Thang điểm: 1 (Kém nhất) đến 5 (Tốt nhất).*  
*Trọng số (Weight): Từ 1 (Ít quan trọng) đến 3 (Sống còn).*

| Tiêu chí đánh giá | Trọng số | Phương án A (Monolith Sync) | Phương án B (Modular + Worker) | Phương án C (Event-Driven) |
| :--- | :---: | :---: | :---: | :---: |
| **1. Phù hợp kiến trúc MedBook hiện tại** | 3 | 4 (12) | **5 (15)** | 3 (9) |
| **2. Độ đơn giản khi triển khai (Simplicity)** | 2 | **5 (10)** | 4 (8) | 3 (6) |
| **3. Khả năng bảo trì (Maintainability)** | 2 | 3 (6) | **5 (10)** | 4 (8) |
| **4. Khả năng mở rộng (Scalability)** | 1 | 2 (2) | 4 (4) | **5 (5)** |
| **5. Độ tin cậy & Nhất quán dữ liệu (Data Consistency)** | 3 | 3 (9) | **5 (15)** | 2 (6) |
| **6. Tuân thủ 8 nguyên tắc bất biến (No runtime dep)** | 3 | **5 (15)** | **5 (15)** | 4 (12) |
| **7. Chi phí vận hành & Tài nguyên (Overhead)** | 1 | **5 (5)** | 4 (4) | 4 (4) |
| **8. Khả năng Rollback / An toàn kiểm thử** | 2 | 4 (8) | **5 (10)** | 3 (6) |
| **9. Mức độ phù hợp với năng lực triển khai** | 2 | **5 (10)** | 4 (8) | 3 (6) |
| **10. Tự động hóa Timeout 15p (US-11)** | 3 | 2 (6) | **5 (15)** | 4 (12) |
| **TỔNG ĐIỂM CÓ TRỌNG SỐ (Max: 110)** | — | **83 / 110** | **104 / 110** | **74 / 110** |

---

## 4. Quyết định Kiến trúc Chính thức (Architecture Decision Record - ADR)

| Mục nội dung | Quyết định của Software Architect & Nhóm thực hiện |
| :--- | :--- |
| **Phương án AI đề xuất cao nhất** | **Phương án B: Modular Service with In-Process Scheduled Background Worker** (Đạt 104/110 điểm). |
| **Phương án nhóm lựa chọn (Decision)** | **Phương án B: Modular Service with In-Process Scheduled Background Worker**. |
| **Lý do lựa chọn (Rationale)** | 1. **Đáp ứng 100% nghiệp vụ tự động hóa:** Xử lý chính xác thời hạn phản hồi 15 phút (US-11) nhờ Worker định kỳ, không bị phụ thuộc vào thao tác người dùng như Phương án A.<br>2. **Tuân thủ tuyệt đối ràng buộc kỹ thuật (Nguyên tắc II):** Sử dụng hoàn toàn timer thuần của Node.js (`setInterval`) và PostgreSQL thuần (`pg`), không thêm bất kỳ package bên ngoài nào.<br>3. **An toàn giao dịch:** Toàn bộ thao tác chuyển trạng thái slot và đề xuất được bảo vệ trong Database Transaction với `SELECT ... FOR UPDATE`, đảm bảo không xảy ra race condition.<br>4. **Không làm vỡ hệ thống cũ:** Tách module `waiting_list` độc lập, bảo vệ 16 API endpoints và 14 test cũ luôn xanh. |
| **Trade-offs chấp nhận đánh đổi** | Chấp nhận tốn thêm một phần nhỏ tài nguyên CPU để chạy timer ngầm quét bảng `slot_offers` mỗi 30–60 giây, và chấp nhận viết thêm một khối mã quản lý tiến trình Worker trong Node.js. |
| **Rủi ro còn lại & Biện pháp kiểm soát** | • **Rủi ro tranh chấp khi mở rộng server:** Kiểm soát bằng cách dùng câu lệnh SQL `SELECT ... FOR UPDATE SKIP LOCKED` khi Worker quét bảng.<br>• **Rủi ro Memory Leak:** Đăng ký hook dọn dẹp `clearInterval(timer)` khi tiến trình nhận tín hiệu `SIGINT` / `SIGTERM`. |

---

## 5. Human Checkpoint (Nghiệm thu Bước 3)

- [x] **Rà soát kết quả đánh giá:** Đã phân tích đầy đủ ưu/nhược điểm và trade-offs của cả 3 phương án A, B, C.
- [x] **Trải qua phản biện độc lập:** Đã giải trình thỏa đáng các câu hỏi hóc búa của Independent Reviewer.
- [x] **Chấm điểm minh bạch qua Ma trận Trade-off:** Phương án B chiến thắng thuyết phục với 104 điểm.
- [x] **Chốt quyết định kiến trúc (ADR):** Chính thức chọn **Phương án B** làm nền tảng để chi tiết hóa ở Bước 4.
- [x] **Sẵn sàng chuyển sang Bước 4:** Đầy đủ cơ sở để vẽ chi tiết 03 Views (Structural View, Interaction View, Data & State View).

# Architecture Alternatives — Dynamic Appointment Rescheduling & Waiting List Management

> **Dự án:** MedBook  
> **Giai đoạn:** Activity 2 — Bước 2: Architecture Exploration (Khám phá phương án kiến trúc)  
> **Vai trò thực hiện:** Software Architect  
> **Đầu vào (Inputs):**  
> 1. *Task-specific Context & Impact Analysis Matrix:* từ file `01-ImpactAnalysis.md` (Bước 1).  
> 2. *Current System Context:* Node.js 20, Express 4, PostgreSQL 16 (6 bảng, 16 APIs, 14 tests cũ, 8 nguyên tắc bất biến).  
> **Mục tiêu:** Đề xuất 03 phương án kiến trúc khác nhau về cách tổ chức và phối hợp các thành phần, phân tích trade-offs và rủi ro trước khi đưa ra quyết định ở Bước 3.  

---

## 1. Tổng quan 03 Phương án Kiến trúc (Architecture Alternatives)

Nhằm mở rộng không gian thiết kế và không bị gò bó vào một cách làm duy nhất, 3 phương án được xây dựng dựa trên 3 triết lý tổ chức hệ thống khác nhau:

* **Phương án A (Monolithic Synchronous with Lazy Evaluation):** Tích hợp trực tiếp, xử lý đồng bộ và kiểm tra Timeout theo cơ chế Lazy.
* **Phương án B (Modular Service with In-Process Scheduled Background Worker):** Tách module nghiệp vụ độc lập kết hợp với tiến trình Worker nội bộ định kỳ xử lý Timeout.
* **Phương án C (In-Process Event-Driven Architecture):** Hướng sự kiện nội bộ qua `EventEmitter` của Node.js để phân tách hoàn toàn (loose coupling) các module.

---

## 2. Chi tiết từng Phương án Kiến trúc

### 2.1. Phương án A: Monolithic Synchronous with Lazy Evaluation
* **Ý tưởng kiến trúc chính:**
  * Mở rộng trực tiếp các service hiện có (`appointmentService.js`, `slotService.js`) thay vì tạo module phức tạp.
  * Khi bệnh nhân hủy lịch (`cancelAppointment`), hệ thống thực hiện đồng bộ trong cùng một request: hủy lịch $\rightarrow$ mở slot $\rightarrow$ gọi truy vấn tìm ứng viên trong `waiting_list` $\rightarrow$ chuyển slot sang `reserved` $\rightarrow$ tạo đề xuất trong `slot_offers`.
  * **Cơ chế xử lý Timeout 15 phút (Lazy Evaluation):** Không chạy timer ngầm. Thay vào đó, mỗi khi có request liên quan (như bệnh nhân gọi `GET /api/proposals/my` hoặc Staff xem danh sách), hệ thống sẽ chạy một truy vấn kiểm tra: nếu `NOW() > expires_at` thì mới cập nhật trạng thái `expired` và đẩy cho người kế tiếp.
* **Thành phần Reuse:**
  * Toàn bộ 16 APIs và 6 bảng DB cũ, middleware `demoAuth`, `requireRole`.
* **Thành phần Extend / New:**
  * Extend: `appointmentService.js`, `slotService.js`, bảng `slots` (thêm trạng thái `reserved`).
  * New: Bảng `waiting_list`, `slot_offers`, các API endpoints mới cho bệnh nhân và nhân viên.
* **Cách tích hợp:** Gọi hàm trực tiếp bên trong `appointmentService.cancelAppointment()`.
* **Ưu điểm:**
  * Đơn giản nhất về mặt triển khai, không cần quản lý tiến trình nền (background process), không tốn RAM.
  * Dễ viết test, dễ debug, tuyệt đối an toàn khi chạy trên 1 tiến trình Node.js đơn lẻ.
* **Hạn chế:**
  * Tăng thời gian phản hồi (latency) của API hủy lịch vì phải làm nhiều việc trong 1 transaction.
  * **Điểm yếu chết người của Lazy Evaluation:** Nếu trong suốt 1–2 tiếng không có người dùng nào truy cập vào Web, các đề xuất quá hạn 15 phút sẽ bị "treo", không tự động chuyển tiếp kịp thời, dẫn tới slot bị bỏ phí sát giờ khám.
* **Trade-off & Rủi ro:** Đổi lấy sự đơn giản trong triển khai nhưng phải chấp nhận rủi ro vi phạm mục tiêu tự động hóa lấp đầy slot trống liên tục.

---

### 2.2. Phương án B: Modular Service with In-Process Scheduled Background Worker (Đề xuất cân bằng)
* **Ý tưởng kiến trúc chính:**
  * Tách riêng một module nghiệp vụ độc lập: `waitingListService.js` và `waitingListRepository.js` (tuân thủ nguyên tắc phân lớp và Single Responsibility).
  * Khi hủy lịch thành công, `appointmentService` chỉ kích hoạt hàm điều phối `waitingListService.processAvailableSlot(slotId)`.
  * **Cơ chế xử lý Timeout (Scheduled Worker nội bộ):** Sử dụng hàm định kỳ tích hợp sẵn của Node.js (`setInterval` chạy mỗi 30–60 giây) đóng vai trò là một Background Worker nội bộ. Worker này quét bảng `slot_offers`:
    ```sql
    SELECT * FROM slot_offers WHERE status = 'pending' AND expires_at < NOW() FOR UPDATE SKIP LOCKED;
    ```
    Nếu phát hiện đề xuất quá hạn $\rightarrow$ chuyển `status = 'expired'`, tăng số lần timeout của bệnh nhân, và tự động gọi logic ghép slot cho ứng viên kế tiếp.
* **Thành phần Reuse:**
  * Toàn bộ auth, danh mục bác sĩ, DB pool, partial unique index `one_active_appointment_per_slot`.
* **Thành phần Extend / New:**
  * Extend: `appointmentService.js` (gắn hook điều phối), bảng `slots` (thêm trạng thái `reserved`).
  * New: Module `waiting_list` độc lập (Route, Service, Repository), bảng `waiting_list`, `slot_offers`, tiến trình Worker `timeoutWorker.js`.
* **Cách tích hợp:** `appointmentService` gọi `waitingListService` sau khi commit transaction hủy lịch; Worker chạy độc lập trong cùng tiến trình Node.js.
* **Ưu điểm:**
  * Xử lý timeout tự động, chủ động 100% theo thời gian thực mà không phụ thuộc vào việc người dùng có bấm web hay không.
  * Tuân thủ 100% **Nguyên tắc II** (không cần cài thêm Redis, BullMQ hay Celery bên ngoài; chỉ dùng hàm timer thuần của Node.js và truy vấn SQL thuần của PostgreSQL).
  * Mã nguồn có cấu trúc module sạch sẽ, dễ bảo trì và dễ mở rộng.
* **Hạn chế:**
  * Cần xử lý cẩn thận việc quản lý vòng đời ứng dụng (Clear interval khi server shutdown để tránh memory leak).
  * Nếu sau này triển khai chạy nhiều server (Multi-instance / Horizontal Scaling), các Worker có thể tranh chấp quét cùng 1 đề xuất (cần bảo vệ bằng `FOR UPDATE SKIP LOCKED`).
* **Trade-off & Rủi ro:** Đòi hỏi viết thêm một tiến trình timer nhỏ trong ứng dụng, nhưng đảm bảo 100% tính đúng đắn của nghiệp vụ Timeout 15 phút.

---

### 2.3. Phương án C: In-Process Event-Driven Architecture (Observer Pattern)
* **Ý tưởng kiến trúc chính:**
  * Triệt để phân tách (Decouple) các module bằng mô hình hướng sự kiện nội bộ, sử dụng class `EventEmitter` có sẵn của Node.js.
  * Khi lịch hẹn bị hủy, `appointmentService` chỉ phát ra một event:
    `eventBus.emit('APPOINTMENT_CANCELLED', { slotId, doctorId, date })`.
  * `appointmentService` hoàn toàn không cần biết ai xử lý tiếp theo, kết thúc transaction và trả về ngay kết quả HTTP 200 cho client (đáp ứng nguyên tắc Service không phụ thuộc lẫn nhau).
  * Một Listener độc lập (`waitingListSubscriber.js`) đăng ký lắng nghe event `APPOINTMENT_CANCELLED` để thực hiện việc quét hàng chờ và tạo offer.
  * Tương tự, sự kiện timeout hoặc chấp nhận slot cũng được phát qua EventBus nội bộ.
* **Thành phần Reuse:**
  * Toàn bộ các bảng và API cũ; các repository truy vấn dữ liệu.
* **Thành phần Extend / New:**
  * Extend: Bảng `slots` (thêm `reserved`).
  * New: Module EventBus nội bộ (`eventBus.js`), `waitingListSubscriber.js`, các bảng và API mới của waiting list.
* **Cách tích hợp:** Tích hợp gián tiếp thông qua Events; không có liên kết trực tiếp giữa các Service.
* **Ưu điểm:**
  * Mức độ phân tách (Loose Coupling) cao nhất; `appointmentService` không bị phụ thuộc vào module hàng chờ.
  * Thời gian phản hồi của API hủy lịch là nhanh nhất (Non-blocking).
  * Rất dễ dàng mở rộng thêm các tính năng khác trong tương lai (ví dụ: sau này muốn thêm gửi Email, Webhook thì chỉ cần viết thêm Listener mới mà không sửa code cũ).
* **Hạn chế:**
  * **Rủi ro mất sự kiện (In-memory Event Loss):** Vì là `EventEmitter` trong RAM (không có Message Broker bền vững như Kafka/RabbitMQ do Nguyên tắc II cấm), nếu ứng dụng bị crash hoặc restart đúng lúc vừa emit event thì sự kiện bị mất vĩnh viễn $\rightarrow$ slot bị bỏ trống mà không ai biết.
  * Luồng thực thi bị bất đồng bộ, việc quản lý Database Transaction xuyên suốt từ lúc hủy lịch sang lúc gán slot trở nên phức tạp và khó debug khi xảy ra lỗi.
* **Trade-off & Rủi ro:** Đạt được tính mở rộng và phân tách cao, nhưng tăng rủi ro về tính nhất quán dữ liệu (Data Consistency) khi có sự cố hệ thống.

---

## 3. Bảng So sánh 03 Phương án Kiến trúc (Architecture Alternatives Table)

| Tiêu chí | Phương án A (Monolithic Synchronous) | Phương án B (Modular + Scheduled Worker) | Phương án C (Event-Driven Observer) |
| :--- | :--- | :--- | :--- |
| **Ý tưởng chính** | Xử lý đồng bộ trong cùng luồng; kiểm tra Timeout theo cơ chế Lazy khi có request. | Tách module riêng biệt; dùng tiến trình Timer nền nhẹ của Node.js quét timeout chủ động. | Dùng Node.js `EventEmitter` để bắn sự kiện khi hủy lịch; các Subscriber xử lý bất đồng bộ. |
| **Reuse (Tái sử dụng)** | 16 APIs cũ, 6 bảng DB, auth middleware, logic kiểm tra trùng lịch. | 16 APIs cũ, 6 bảng DB, auth middleware, partial unique index `one_active_appointment_per_slot`. | 16 APIs cũ, 6 bảng DB, auth middleware, các repository hiện có. |
| **Extend / New** | • Extend: `appointmentService`, bảng `slots`.<br>• New: Bảng `waiting_list`, `slot_offers`, routes mới. | • Extend: `appointmentService`, bảng `slots`.<br>• New: `waitingListService`, `timeoutWorker`, bảng `waiting_list`, `slot_offers`. | • Extend: Bảng `slots`.<br>• New: `eventBus`, `waitingListSubscriber`, bảng `waiting_list`, `slot_offers`. |
| **Integration Approach** | Tích hợp trực tiếp (Direct Call) trong hàm `cancelAppointment`. | Tích hợp hook sau khi commit; Worker quét DB độc lập định kỳ 30-60s. | Tích hợp lỏng lẻo (Event-driven) qua Node.js `EventEmitter`. |
| **Requirement giải quyết** | Giải quyết được US-01, 02, 03. **Yếu ở US-11 (Timeout có thể bị trễ do cơ chế lazy)**. | **Giải quyết trọn vẹn 100%**: US-01, 02, 03, 06, 07, US-10, US-11; tuân thủ BR-WL-01 đến 08. | Giải quyết được US-01, 02, 03, 10, 11 nhưng tiềm ẩn rủi ro mất mát luồng khi crash. |
| **Ưu điểm** | Đơn giản nhất, code ít nhất, dễ debug, không có tiến trình chạy ngầm. | Cân bằng hoàn hảo: Modular sạch sẽ, timeout chuẩn xác theo thời gian thực, tuân thủ 100% không thêm thư viện ngoài. | Loose coupling cao nhất, API phản hồi cực nhanh, dễ mở rộng subscriber mới. |
| **Hạn chế** | Làm chậm API hủy lịch; slot có thể bị treo nếu không có ai truy cập web (Lazy check). | Cần quản lý vòng đời Timer trong Node.js; cần khóa dòng chống tranh chấp khi scale multi-instance. | Event lưu trong RAM dễ bị mất khi server restart/crash; khó trace lỗi do bất đồng bộ. |
| **Trade-off & Rủi ro** | Chấp nhận rủi ro slot bị trễ timeout để đổi lấy code đơn giản. | Đánh đổi một chút công sức viết Worker để đảm bảo tính tự động hóa và toàn vẹn dữ liệu. | Đánh đổi tính nhất quán dữ liệu và độ tin cậy để lấy sự phân tách lỏng lẻo. |

---

## 4. Human Checkpoint (Nghiệm thu Bước 2)

| Tiêu chí kiểm tra | Đánh giá của Software Architect | Human xác nhận |
| :--- | :--- | :---: |
| **1. 03 phương án có thực sự khác nhau về kiến trúc?** | Khác biệt rõ rệt về tổ chức luồng: A (Đồng bộ + Lazy) vs B (Modular + Scheduled Worker) vs C (Event-driven bất đồng bộ). | [x] Đạt |
| **2. Mỗi phương án có giải quyết được Requirement cốt lõi?** | Cả 3 đều bao phủ US-01, US-02, US-03, US-10. Phương án B xử lý US-11 (Timeout) triệt để và an toàn nhất. | [x] Đạt |
| **3. Có tận dụng khả năng Reuse không?** | Cả 3 phương án đều tái sử dụng 100% 16 API cũ, 6 bảng DB, không phá vỡ 14 test cũ. | [x] Đạt |
| **4. Có phương án nào đòi hỏi vượt quá ràng buộc không?** | Cả 3 phương án đều tuân thủ nghiêm ngặt **Nguyên tắc II** (chỉ dùng Express + pg, không dùng Redis/Kafka ngoài). | [x] Đạt |
| **5. Sẵn sàng chuyển sang Bước 3 (Evaluation & Decision)?** | Đầy đủ dữ liệu so sánh và trade-off để nhóm lập Ma trận chấm điểm và ra quyết định ở Bước 3. | [x] Đồng ý chuyển bước |

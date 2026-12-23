# Architecture Design Review & Requirement Traceability

> **Dự án:** MedBook  
> **Giai đoạn:** Activity 2 — Bước 5: Architecture Design Review (Rà soát Thiết kế Kiến trúc)  
> **Vai trò thực hiện:** Independent Software Architecture Reviewer & Lead Software Architect  
> **Tài liệu rà soát:** `01-ImpactAnalysis.md`, `02-ArchitectureAlternatives.md`, `03-ArchitectureDecision.md`, `04-ArchitectureBlueprint.md` đối chiếu với toàn bộ Requirement Package từ Activity 1.  

---

# PHẦN 1: BƯỚC 5.1 — SECURITY, CONCURRENCY & RELIABILITY REVIEW

Đánh giá tính an toàn, bảo mật, độ tin cậy và khả năng phục hồi của bản thiết kế Phương án B theo 4 góc nhìn chuyên sâu:

## 1. Phân tích 03 Tình huống Bắt buộc (Mandatory Scenarios)

### Tình huống 1: Hai bệnh nhân chấp nhận cùng một slot gần như đồng thời (Race Condition)
* **Bối cảnh phát sinh:** Nhân viên y tế sử dụng Manual Override để gán Slot S cho một ca cấp cứu, đúng cùng một phần trăm giây khi Bệnh nhân B nhấn "Đồng ý nhận lịch khám" trên Web. Cả hai yêu cầu đều được gửi tới server gần như song song.
* **Tác động nếu không xử lý:** Xảy ra tình trạng đặt trùng lịch (Double Booking), hai bệnh nhân cùng đến phòng khám một giờ, vi phạm Business Rule BR-02 và BR-03, gây xung đột nghiêm trọng tại bệnh viện.
* **Giải pháp trong Thiết kế (Mitigation):**
  * **Lớp phòng thủ 1 (Transaction + Row-level Lock):** Khi xử lý chấp nhận slot, câu lệnh SQL bắt buộc sử dụng:
    ```sql
    SELECT * FROM slots WHERE id = $1 FOR UPDATE;
    ```
    Yêu cầu nào đến trước sẽ giữ khóa (lock) dòng slot đó. Yêu cầu đến sau phải chờ cho đến khi transaction trước commit xong.
  * **Lớp phòng thủ 2 (Ràng buộc trạng thái):** Transaction thứ hai sau khi có khóa sẽ kiểm tra lại `status`: vì slot đã bị đổi sang `booked`, transaction thứ hai lập tức rollback và trả về mã lỗi `HTTP 409 Conflict`.
  * **Lớp phòng thủ 3 (Database Constraint):** Partial unique index `one_active_appointment_per_slot` trên bảng `appointments(slot_id)` đảm bảo cơ sở dữ liệu sẽ từ chối vật lý nếu có 2 dòng appointment cùng slot ở trạng thái hoạt động.
  * **Trải nghiệm người dùng:** Bệnh nhân B nhận thông báo lịch sự: *"Khung giờ này vừa được điều phối cho trường hợp khẩn cấp, hệ thống sẽ ưu tiên giữ chỗ cho bạn ở slot tiếp theo"*, trạng thái chờ của Bệnh nhân B vẫn được giữ nguyên ở mức ưu tiên cao nhất.
* **Human cần quyết định:** [x] Đã phê duyệt phương án bọc Transaction và thông báo lỗi thân thiện.

---

### Tình huống 2: Notification gửi thất bại nhưng đề xuất (Offer) vẫn đang đếm thời gian
* **Bối cảnh phát sinh:** Hệ thống đã tạo một bản ghi đề xuất trong bảng `slot_offers` với thời hạn 15 phút. Tuy nhiên, kết nối mạng chập chờn hoặc trình duyệt của bệnh nhân bị đóng, khiến bệnh nhân không nhìn thấy thông báo.
* **Tác động nếu không xử lý:** Bệnh nhân bị mất cơ hội oan uổng; sau 15 phút bị tính 1 lần timeout; slot bị treo lãng phí 15 phút.
* **Giải pháp trong Thiết kế (Mitigation):**
  * **Cơ chế Polling & Trạng thái bền vững trong Database:** Thông báo không chỉ là tin nhắn đẩy một lần (push). Toàn bộ đề xuất được lưu bền vững trong bảng `slot_offers`. Khi bệnh nhân mở app hoặc chuyển trang, API `GET /api/proposals/my` sẽ luôn trả về đề xuất đang mở kèm đồng hồ đếm ngược `expires_at`.
  * **Chính sách khoan dung (Tolerance Policy theo BR-WL-05):** Hệ thống quy định bệnh nhân phải bị **02 lần timeout liên tiếp** thì mới bị chuyển sang trạng thái `inactive`. Một lần không phản hồi do lỗi mạng chỉ đơn giản là chuyển slot cho người sau chứ không xóa bệnh nhân khỏi hàng chờ.
  * **Phân biệt Lỗi kỹ thuật vs Chủ ý không phản hồi:** Nếu client gửi log báo lỗi render giao diện, hệ thống không tăng biến đếm `timeout_count`.
* **Human cần quyết định:** [x] Chấp nhận phương án lưu bền vững trong DB và cho phép tối đa 2 lần timeout.

---

### Tình huống 3: Bệnh nhân chấp nhận đề xuất sau khi đề xuất đã hết hạn (Timeout)
* **Bối cảnh phát sinh:** Bệnh nhân mở màn hình đề xuất, mải suy nghĩ và bấm nút "Đồng ý" ở phút thứ 15:02 (khi `expires_at` đã trôi qua được vài giây). Trong lúc đó, `timeoutWorker` có thể vừa quét hoặc chuẩn bị quét dòng này.
* **Tác động nếu không xử lý:** Bệnh nhân vẫn được đặt lịch thành công dù đã quá hạn, làm sai lệch logic điều phối hoặc gây xung đột với người kế tiếp.
* **Giải pháp trong Thiết kế (Mitigation):**
  * **Kiểm tra điều kiện thời gian có điều kiện (Atomic Conditional Check):** Khi bệnh nhân gọi `POST /api/proposals/:id/accept`, câu lệnh cập nhật bắt buộc phải có điều kiện thời gian:
    ```sql
    UPDATE slot_offers 
    SET status = 'accepted' 
    WHERE id = $1 AND status = 'pending' AND expires_at > NOW() 
    RETURNING *;
    ```
  * Nếu kết quả trả về 0 dòng (nghĩa là đã quá hạn `expires_at <= NOW()` hoặc `timeoutWorker` đã đổi sang `expired`), Service lập tức từ chối yêu cầu và trả về lỗi: *"Đề xuất khám đã hết thời hạn 15 phút và đã được chuyển tiếp cho bệnh nhân khác"*.
  * **Idempotency:** Đảm bảo dù `timeoutWorker` và bệnh nhân có gửi câu lệnh cùng lúc thì chỉ có 1 bên thành công, không bao giờ bị trạng thái lấp lửng.
* **Human cần quyết định:** [x] Đã phê duyệt ràng buộc kiểm tra `expires_at > NOW()` trong SQL update.

---

## 2. Bảng Rà soát Rủi ro Kiến trúc (Top Risk Review Table)

| ID | Tình huống rủi ro & Tác động | Góc nhìn phân tích | Mức độ ảnh hưởng | Biện pháp giảm thiểu (Mitigation đề xuất) | Human cần quyết định? |
| :---: | :--- | :---: | :---: | :--- | :---: |
| **SEC-01** | **IDOR / Lộ dữ liệu bệnh nhân trong hàng chờ:**<br>Bệnh nhân tò mò sửa `id` trên URL để xem thông tin hàng chờ hoặc chấp nhận đề xuất của người khác. | Security & Privacy | **High** | Bắt buộc kiểm tra quyền sở hữu tại Service layer: `WHERE patient_id = currentUser.patient_id`. Người dùng chỉ xem và thao tác được trên đúng bản ghi của mình. | [x] Bắt buộc tuân thủ |
| **SEC-02** | **Gian lận mức ưu tiên y tế:**<br>Nhân viên y tế tùy tiện nâng mức ưu tiên của người thân lên `High` để chen ngang hàng chờ. | Business Risk & Fairness | **Medium** | Bắt buộc ghi vết kiểm toán vào bảng `waiting_list_audit_logs` (ghi rõ ai sửa, lúc nào, từ mức nào sang mức nào, lý do gì). | [x] Đã phê duyệt |
| **REL-01** | **Server bị Crash / Khởi động lại khi Worker đang chạy:**<br>Tiến trình Node.js bị tắt đột ngột làm mất timer trong RAM. | Failure Handling & Recovery | **Medium** | Toàn bộ trạng thái lưu trong PostgreSQL, không lưu trên RAM. Khi server khởi động lại (`server.js`), `timeoutWorker` chạy lại tick đầu tiên sẽ quét ngay lập tức toàn bộ các offer bị quá hạn trong thời gian server chết. | [x] Đã phê duyệt |
| **CON-01** | **Hai Worker quét trùng khi mở rộng nhiều Server (Horizontal Scaling):**<br>Nếu triển khai 2 container MedBook chạy song song, cả 2 worker cùng quét trúng 1 offer quá hạn. | Concurrency | **Low** (hiện tại)<br>**High** (tương lai) | Áp dụng cú pháp chuẩn PostgreSQL: `SELECT ... FOR UPDATE SKIP LOCKED`. Worker nào khóa được dòng trước sẽ xử lý, worker kia tự động bỏ qua dòng đó. | [x] Đã tích hợp sẵn |

---

# PHẦN 2: BƯỚC 5.2 — REQUIREMENT TRACEABILITY REVIEW

Đánh giá mức độ đáp ứng của bản thiết kế đối với toàn bộ các yêu cầu ban đầu từ Activity 1, đảm bảo tính truy vết 2 chiều (Bidirectional Traceability) từ **Requirement $\rightarrow$ Design** và ngược lại.

## 1. Ma trận Truy vết Yêu cầu (Requirement Traceability Matrix - RTM)

| Requirement ID | Nội dung yêu cầu nghiệp vụ | Component thiết kế chịu trách nhiệm | Trạng thái đáp ứng | Bằng chứng thiết kế & Cơ chế kỹ thuật |
| :---: | :--- | :--- | :---: | :--- |
| **US-01** | Bệnh nhân đăng ký vào hàng chờ khi hết slot. | • `waitingList.routes.js`<br>• `waitingListService.js`<br>• `waitingListRepository.js` | **Đã đáp ứng (100%)** | Endpoint `POST /api/waiting-list`, bảng `waiting_list` lưu trữ với trạng thái `waiting`, ưu tiên `Normal`. |
| **US-02** | Nhận thông báo đề xuất slot kèm đếm ngược 15 phút. | • `proposals.routes.js`<br>• `slotOfferRepository.js` | **Đã đáp ứng (100%)** | Endpoint `GET /api/proposals/my`, trả về `expires_at = NOW() + 15m` để UI hiển thị đồng hồ đếm ngược. |
| **US-03** | Bệnh nhân xác nhận Đồng ý / Từ chối đề xuất. | • `proposals.routes.js`<br>• `waitingListService.js`<br>• `slotRepository.js` | **Đã đáp ứng (100%)** | Endpoint `POST /proposals/:id/accept` và `/reject`. Đồng ý: chuyển slot `booked` trong Transaction. Từ chối: chuyển tiếp người sau. |
| **US-04** | Bệnh nhân xem và tự hủy yêu cầu chờ của mình. | • `waitingList.routes.js`<br>• `waitingListService.js` | **Đã đáp ứng (100%)** | Endpoint `GET /my` và `DELETE /:id`, kiểm tra quyền sở hữu `patient_id` tại Service layer. |
| **US-05** | Nhân viên y tế xem và lọc danh sách chờ. | • `waitingList.routes.js`<br>• `waitingListRepository.js` | **Đã đáp ứng (100%)** | Endpoint `GET /api/waiting-list` (yêu cầu role `staff`), hỗ trợ lọc theo ngày, bác sĩ, chuyên khoa, trạng thái. |
| **US-06** | Nhân viên y tế gán mức ưu tiên y tế (High/Med/Normal). | • `waitingList.routes.js`<br>• `waitingListService.js`<br>• `auditLogRepository.js` | **Đã đáp ứng (100%)** | Endpoint `PATCH /api/waiting-list/:id/priority`, cập nhật bảng `waiting_list` và ghi log vào `waiting_list_audit_logs`. |
| **US-07** | Nhân viên y tế can thiệp thủ công (Manual Override) / Slot sát giờ < 30p. | • `waitingList.routes.js`<br>• `waitingListService.js`<br>• `slotRepository.js` | **Đã đáp ứng (100%)** | Endpoint `POST /api/waiting-list/manual-override`, gán trực tiếp slot cho ca cấp cứu, hủy offer tự động đang chờ nếu có. |
| **US-08** | Nhân viên y tế xem lịch sử đề xuất slot. | • `proposals.routes.js`<br>• `slotOfferRepository.js` | **Đã đáp ứng (100%)** | Toàn bộ lịch sử lưu trong bảng `slot_offers` với các trạng thái (`accepted`, `rejected`, `expired`, `overridden`). |
| **US-09** | Bác sĩ xem danh sách bệnh nhân được điều phối. | • `doctorRepository.js`<br>• `appointmentRepository.js` | **Đã đáp ứng (100%)** | Tái sử dụng API danh sách lịch khám của bác sĩ; lịch mới được gán cờ `booked` như lịch thông thường. |
| **US-10** | Tự động quét hàng chờ và gửi đề xuất khi slot `available`. | • `appointmentService.js`<br>• `waitingListService.js`<br>• `slotRepository.js` | **Đã đáp ứng (100%)** | Trigger sau khi `cancelAppointment`, kiểm tra Cut-off $\ge 30$p, khóa slot sang `reserved` và tạo `slot_offers`. |
| **US-11** | Tự động đếm thời gian 15p và chuyển tiếp khi timeout/từ chối. | • `timeoutWorker.js`<br>• `waitingListService.js` | **Đã đáp ứng (100%)** | Tiến trình Timer định kỳ 30s quét các offer quá hạn 15p, chuyển `expired`, tăng `timeout_count` và gọi ứng viên tiếp theo. |
| **BR-WL-01** | Điều kiện kích hoạt $\ge 30$ phút trước giờ khám. | • `waitingListService.js` | **Đã đáp ứng (100%)** | Kiểm tra `slot.date + slot.start_time - NOW() >= 30m` trước khi tìm ứng viên. |
| **BR-WL-02** | Xử lý slot sát giờ (< 30p) chuyển Staff can thiệp trực tiếp. | • `waitingListService.js` | **Đã đáp ứng (100%)** | Nếu $< 30$p thì không tạo offer tự động mà giữ slot cho Staff gán thủ công. |
| **BR-WL-03** | Thuật toán xếp hạng: High > Med > Normal > FIFO `created_at`. | • `waitingListRepository.js` | **Đã đáp ứng (100%)** | Mệnh đề SQL: `ORDER BY CASE priority WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END, created_at ASC`. |
| **BR-WL-04** | Timeout 15 phút, slot tạm khóa `reserved`. | • `slots.status` / `slot_offers` | **Đã đáp ứng (100%)** | Cột `slots.status = 'reserved'` và `slot_offers.expires_at = NOW() + 15m`. |
| **BR-WL-05** | Chuyển tiếp người sau; 2 lần timeout chuyển `inactive`. | • `waitingListService.js` | **Đã đáp ứng (100%)** | Logic kiểm tra `timeout_count >= 2` thì cập nhật `status = 'inactive'`. |
| **BR-WL-06** | Chống xung đột trùng lịch cá nhân của bệnh nhân. | • `waitingListRepository.js` | **Đã đáp ứng (100%)** | Subquery loại trừ bệnh nhân đã có lịch hẹn trùng giờ trong bảng `appointments`. |
| **BR-WL-07** | Quyền can thiệp thủ công (Manual Override) của Staff. | • `waitingListService.js` | **Đã đáp ứng (100%)** | Có API riêng cho Staff ghi đè với quyền admin/staff. |

---

## 2. Kết luận Kiểm tra Tính hoàn chỉnh của Thiết kế

* **Missing Requirements (Yêu cầu bị thiếu):** **0** (Không có yêu cầu nào bị bỏ sót).
* **Missing Acceptance Criteria (Tiêu chí bị thiếu):** **0** (Toàn bộ 15 kịch bản AC Given-When-Then đều được hỗ trợ bởi các hàm và API tương ứng).
* **Missing Business Rules (Quy tắc bị thiếu):** **0** (Cả 12 rules cũ và 8 rules mới đều được hiện thực hóa ở tầng DB hoặc Service).
* **Unused Components (Thành phần dư thừa không có mục đích):** **0** (Mọi bảng, API, Service được tạo ra đều phục vụ trực tiếp cho ít nhất 1 User Story).
* **Tính tương thích hệ thống cũ:** Giữ nguyên 100% hợp đồng của 16 API endpoints cũ; 14 test tích hợp cũ được bảo toàn; không thêm bất kỳ package bên ngoài nào (tuân thủ 100% Express 4 + PostgreSQL 16 thuần).

---

## 3. Human Checkpoint (Nghiệm thu Bước 5 & Hoàn thành Activity 2)

| Tiêu chí kiểm tra | Đánh giá của Senior Architect | Human xác nhận |
| :--- | :--- | :---: |
| **1. 03 tình huống bắt buộc đã được xử lý triệt để?** | Đã phân tích đa lớp cho: Race condition (Transaction + Lock), Lỗi mạng (Bền vững DB), Quá hạn (Atomic check SQL). | [x] Đạt |
| **2. Ma trận truy vết RTM đạt 100% độ phủ?** | 100% User Stories, AC và Business Rules đều có Component và SQL tương ứng chịu trách nhiệm. | [x] Đạt |
| **3. Không có component/code nào bị dư thừa?** | Toàn bộ thiết kế tinh gọn, bám sát phương án B, không Over-engineering. | [x] Đạt |
| **4. Tài liệu đã đạt chuẩn AI-Ready Specification?** | Cung cấp đầy đủ DDL, API specs, luồng tuần tự để AI Developer có thể bắt tay vào code ngay mà không cần đoán mò. | [x] Đạt |

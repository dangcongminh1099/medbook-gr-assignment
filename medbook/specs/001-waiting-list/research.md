# Research & Architectural Options: Waiting List (`001-waiting-list`)

Tài liệu này đánh giá **3 phương án kiến trúc** cho tính năng Quản lý linh hoạt danh sách chờ, đối chiếu trực tiếp với [constitution.md](file:///d:/ths-assignment/medbook-gr-assignment/medbook/.specify/memory/constitution.md) (Node 20, Express 4, PG 16, không thêm dependency runtime, `Route → Service → Repository`, `FOR UPDATE`, `UNIQUE INDEX`).

---

## Phương án 1: Modular Service + PostgreSQL Lock + `setInterval` nhẹ (Đề xuất chọn)

- **Mô tả**: Giữ nguyên kiến trúc 3 tầng `Route → Service → Repository` của MedBook. Dùng `FOR UPDATE` + `UNIQUE INDEX` trong PostgreSQL để đảm bảo an toàn đồng thời; dùng `setInterval` tích hợp sẵn trong Node.js (không thêm thư viện) để quét các offer hết hạn `X` phút và tự động chuyển tiếp; giao diện dùng `fetch` làm mới sau thao tác + poll nhẹ khi mở tab.
- **Ưu điểm**:
  - Tuân thủ 100% Constitution (không thêm dependency ngoài `express` và `pg`, không cần Redis/RabbitMQ/WebSocket).
  - Đơn giản, dễ giảng dạy, dễ bảo trì, chạy bằng một lệnh `docker compose up`.
  - Xử lý đồng thời và chống đăng ký trùng chắc chắn ở tầng DB (`FOR UPDATE` + `UNIQUE INDEX`).
- **Nhược điểm / Trade-off**:
  - `setInterval` chạy trong process Node.js nên nếu chạy nhiều instance (multi-pod) sẽ cần khóa/điều phối (nhưng trong phạm vi MedBook 1 instance demo thì không bị ảnh hưởng).
  - Độ trễ thu hồi/chuyển tiếp offer phụ thuộc chu kỳ `setInterval` (ví dụ 30 giây).

---

## Phương án 2: Lazy Evaluation (Không dùng `setInterval`, chỉ kiểm tra khi có request)

- **Mô tả**: Không chạy bất kỳ vòng lặp nền nào. Mọi kiểm tra hết hạn `expires_at <= NOW()` và chuyển tiếp offer chỉ thực hiện khi có người dùng (Patient hoặc Staff) gọi API đọc/thao tác.
- **Ưu điểm**:
  - Cực kỳ đơn giản, không có state/timer chạy nền trong Node.js.
  - Không bao giờ gặp vấn đề multi-instance.
- **Nhược điểm / Trade-off**:
  - Nếu hết `15` phút mà không có ai mở trang web hoặc gọi API, offer sẽ **không tự động chuyển tiếp** cho bệnh nhân tiếp theo đúng hạn — trải nghiệm thực tế kém hơn nếu bệnh nhân thứ hai đang chờ.

---

## Phương án 3: Event-Driven với Message Queue / Redis / WebSocket

- **Mô tả**: Dùng Redis (BullMQ) để lập lịch delay job `15` phút cho từng offer và dùng WebSocket (`socket.io` / `ws`) để đẩy thông báo real-time lên trình duyệt ngay lập tức.
- **Ưu điểm**:
  - Real-time tuyệt đối (0 độ trễ), dễ mở rộng đa instance (horizontal scaling).
- **Nhược điểm / Trade-off**:
  - **Vi phạm Nguyên tắc II của Constitution** (thêm dependency runtime ngoài `express` và `pg` và thêm dịch vụ hạ tầng Redis).
  - Tăng độ phức tạp triển khai, phá vỡ cam kết chạy đơn giản bằng `docker compose up`.

---

## Kết luận & Khuyến nghị

**Chọn Phương án 1 (Modular Service + PostgreSQL Lock + `setInterval` nhẹ)**:
- Đáp ứng đầy đủ yêu cầu nghiệp vụ (tự động chuyển tiếp khi hết `X` phút, thu hồi thông báo hết hạn, an toàn đồng thời).
- Giữ đúng tinh thần đơn giản, minh bạch, không thêm bất kỳ dependency nào ngoài `express` và `pg`.

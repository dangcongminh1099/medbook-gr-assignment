# Yêu cầu chức năng mới — Giữ chỗ tạm thời và tự động hết hạn (Booking Reservation & Expiration)

> Đây là **đầu vào thô** đã được làm rõ bước đầu ở mức tổng quan (chưa phải đặc tả chi tiết), dùng làm đầu vào cho các bước phân tích **Business Context**, **Architecture Context** và **Spec-Kit**. *(Bản chi tiết tham chiếu ở `01-functional-requirements.md`.)*

## Bối cảnh

MedBook là nền tảng web quản lý lịch khám bệnh viện, đã có các luồng đặt/hủy/xác nhận lịch và tính năng **Quản lý danh sách chờ & Offer Engine** (xem `context/boi-canh-chung/`).

Phía bệnh nhân đã có: tìm bác sĩ theo chuyên khoa/tên; xem slot còn trống; đặt lịch khám 1 bước (trực tiếp hoặc online); hủy lịch hẹn; xem danh sách chờ và phản hồi đề xuất từ danh sách chờ (có thời hạn 15 phút).

Phía nhân viên đã có: quản lý slot (thêm, chặn/mở lại); xem và xác nhận/hủy lịch hẹn; thêm bệnh nhân vào danh sách chờ và theo dõi hoạt động đề xuất.

## Vấn đề

Luồng đặt lịch chủ động của bệnh nhân hiện tại là **đặt 1 bước** (`POST /api/appointments` → tạo ngay lịch `booked` và khóa slot). Hệ thống chưa có cơ chế **giữ chỗ tạm thời có thời hạn** trước khi bệnh nhân hoàn tất xác nhận đặt lịch:

- Bệnh nhân đang thao tác điền thông tin/xác nhận có thể bị người khác đặt mất slot giữa chừng.
- Nếu bệnh nhân bỏ dở hoặc đặt giữ chỗ rồi quên, không có cơ chế tự động hủy giữ chỗ và giải phóng slot sau X phút.
- Khi nhiều bệnh nhân cùng thao tác trên một slot (hoặc vừa hết hạn vừa xác nhận), cần xử lý đồng thời nhất quán để không tạo trùng lịch hay lỗi hệ thống.

## Yêu cầu mới

Bệnh viện muốn bổ sung tính năng **Booking Reservation and Expiration**:

- **Giữ chỗ tạm thời:** Cho phép bệnh nhân giữ chỗ tạm thời một slot còn trống trong một khoảng thời gian giới hạn (TTL) trước khi xác nhận đặt lịch chính thức.
- **Tự động hết hạn & giải phóng:** Khi quá thời hạn giữ chỗ mà chưa xác nhận, hệ thống tự động hủy giữ chỗ và giải phóng slot về trạng thái khả dụng.
- **Xử lý đặt lịch đồng thời:** Đảm bảo đúng đắn khi nhiều yêu cầu diễn ra cùng lúc (nhiều người giữ cùng slot, xác nhận sát giờ hết hạn, hết hạn đồng thời với người khác đặt mới, nhân viên thao tác trên slot đang giữ).
- **Hiển thị & kiểm soát:** Bệnh nhân thấy trạng thái giữ chỗ và thời gian còn lại; nhân viên theo dõi được các slot đang giữ chỗ.

## Điểm cần làm rõ ở bước tiếp theo

- **Business context:** Thời hạn giữ chỗ (TTL) bao nhiêu, có cho gia hạn không, tối đa mấy chỗ giữ/bệnh nhân, "Expiration" có áp dụng cho lịch `booked` chờ nhân viên xác nhận không, quyền nhân viên khi chặn slot đang được giữ.
- **Architecture context:** Cách lưu trạng thái giữ chỗ (`slots.status` hay bảng riêng), cơ chế hết hạn (tận dụng/mở rộng sweeper của `offerService` hay tách riêng), xử lý múi giờ (`HT-GAP-23`), và giữ tương thích hợp đồng `POST /api/appointments` (Nguyên tắc I).

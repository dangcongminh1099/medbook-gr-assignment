# MedBook Constitution

## Core Principles

### I. Không phá hợp đồng đang chạy
16 endpoint hiện có PHẢI giữ nguyên request, response và mã lỗi. Thay đổi chỉ được **thêm** endpoint mới, không sửa endpoint cũ. 14 test tích hợp hiện có (`tests/api.test.js`) PHẢI luôn xanh; một phần việc không giữ được 14 test này xanh thì coi như chưa xong, bất kể phần mới đã đúng đến đâu.
*Lý do:* Đây là bản demo dạy học, không có môi trường thử riêng; hỏng hệ thống đang chạy là hỏng buổi học. (Nguồn: `K-10`, `HT-API-01…16`)

### II. Không thêm dependency runtime
Chỉ dùng `express` và `pg`. Thêm bất kỳ thư viện runtime nào — kể cả để tiện — là thay đổi một quyết định kiến trúc, phải được ghi lại và giải thích rõ, không được tự quyết ở mức một phần việc nhỏ.
*Lý do:* Dự án cam kết chạy bằng một lệnh `docker compose up`, không có bước build, không có ma trận tương thích để bảo trì. (Nguồn: `K-08`, `K-09`)

### III. Kiến trúc phân lớp, không nhảy tầng
Route chỉ nhận và trả HTTP rồi gọi service; route KHÔNG viết SQL hay chứa luật nghiệp vụ. Service chứa luật nghiệp vụ và giao dịch; service KHÔNG đụng đối tượng request/response. Repository chỉ chứa SQL tham số hóa; repository KHÔNG quyết định mã HTTP hay chứa luật nghiệp vụ. Service KHÔNG được gọi service khác — chỉ gọi xuống repository, để tránh vòng phụ thuộc.
*Lý do:* Bốn endpoint hiện có gọi thẳng repository từ route là một sai lệch đã biết, không phải mẫu để nhân rộng. (Nguồn: `K-06`, `HT-GAP-20`)

### IV. SQL thuần, tham số hóa, không ORM
Mọi câu lệnh SQL PHẢI dùng tham số (`$1, $2, …`). Nối chuỗi giá trị người dùng vào SQL bị từ chối ngay khi rà soát, không có ngoại lệ. Không đưa ORM hay query builder vào dự án.
*Lý do:* Đơn giản, minh bạch cho mục đích giảng dạy, và tránh lớp trừu tượng che giấu lỗi tiêm SQL. (Nguồn: `K-01`)

### V. Đổi trạng thái đồng thời phải an toàn
Mọi thao tác đổi `slots.status` PHẢI nằm trong một giao dịch, dùng khóa dòng (`FOR UPDATE`) trước khi đọc và ghi. Mọi phép chuyển trạng thái đơn lẻ khác PHẢI dùng câu lệnh cập nhật có điều kiện (đổi khi đúng trạng thái nguồn, trả về dòng đã đổi), không đọc-rồi-ghi. Ràng buộc nghiệp vụ sống còn PHẢI có một chỉ mục duy nhất (`UNIQUE INDEX`) ở cơ sở dữ liệu làm lớp phòng thủ cuối — không chỉ dựa vào kiểm tra ở tầng service.
*Lý do:* Việc sửa slot hiện tại kiểm tra rồi ghi ở hai câu lệnh riêng, không giao dịch, để lại một khe hở đồng thời thật; không được lặp lại lỗi này ở phần việc mới. (Nguồn: `K-04`, `HT-GAP-10`)

### VI. Không quy tắc nghiệp vụ nào thiếu mã và nguồn quyết định
Mọi quy tắc nghiệp vụ PHẢI có một mã ổn định, một nguồn quyết định (ai, khi nào, dựa trên gì), và một thành phần chịu trách nhiệm duy nhất. Mã chỉ cấp một lần; loại bỏ thì đánh dấu bỏ, không xóa mã. Khi thiếu thông tin để quyết một quy tắc, PHẢI dừng lại, gắn nhãn `"cần xác nhận"`, và nêu rõ: thiếu gì, vì sao quan trọng, ai nên trả lời — không được tự đặt ra quy tắc rồi trình bày như đã chốt.
*Lý do:* Đây là điểm dễ tự bịa nhất khi đặc tả còn mơ hồ (ví dụ thứ tự ưu tiên chọn bệnh nhân), và một quy tắc bịa ra mà không ai chịu trách nhiệm là quy tắc không tin được. (Nguồn: `NT-02`, `NT-03`)

### VII. Tài liệu trước, code sau
Phát hiện tài liệu (yêu cầu hoặc thiết kế) sai hoặc thiếu trong lúc viết code PHẢI dừng lại, sửa tài liệu và đưa qua đúng cổng xác nhận của nó trước, rồi mới sửa code theo tài liệu đã sửa. KHÔNG được sửa code cho "đúng ý" rồi để tài liệu lệch lại phía sau.
*Lý do:* Đây chính là điểm đứt gãy thông tin mà buổi đầu tiên của case study chỉ ra là nguyên nhân khiến việc rà soát tốn gấp đôi thời gian. (Nguồn: `NT-05`)

### VIII. Kiểm thử từ tiêu chí chấp nhận, không từ code
Mỗi tiêu chí chấp nhận (Acceptance Criteria) PHẢI có ít nhất một ca kiểm thử trỏ đúng về nó; ca kiểm thử được viết để chứng minh tiêu chí, không được viết bằng cách quan sát code rồi mô tả lại hành vi của nó. Luồng nào chạm tới ràng buộc duy nhất ở cơ sở dữ liệu PHẢI có kiểm thử đồng thời (nhiều yêu cầu cùng lúc).
*Lý do:* 3 trong 16 quy tắc của hệ thống hiện có không có kiểm thử nào bảo vệ, 9 quy tắc chỉ được bảo vệ một phần — "kiểm thử cũ vẫn xanh" là một bảo đảm yếu nếu không chủ động lấp khoảng trống này ở phần việc mới. (Nguồn: `NT-08`, `09-truy-vet.md`)

---

## Ràng buộc kỹ thuật

- **Ngăn xếp cố định**: Node.js 20, Express 4, PostgreSQL 16, giao diện HTML/CSS/JavaScript thuần (ES module, không framework, không bước build). Không thêm dependency runtime ngoài `express` và `pg`.
- **Xác thực & Quyền sở hữu**: Xác thực là **xác thực demo có chủ ý yếu** (một header chứa mã người dùng, giả mạo được) — không thay bằng cơ chế xác thực thật trong phạm vi bài tập. Bù lại, mọi kiểm tra **quyền sở hữu dữ liệu** (ví dụ: mục này có phải của người đang gọi không) PHẢI nằm ở tầng **Service**, không được dựa vào vai trò hay vào header để đảm bảo an toàn.
- **Thông báo lỗi**: Thông báo lỗi trả về client PHẢI bằng **tiếng Việt**, ngắn gọn, dễ hiểu, **không lộ** câu lệnh SQL, tên bảng, tên cột hay dấu vết kỹ thuật (stack trace).
- **Khởi tạo & Dữ liệu mẫu**: Việc khởi tạo schema và nạp dữ liệu mẫu PHẢI chạy lại được nhiều lần (idempotent) mà không lỗi, và KHÔNG BAO GIỜ được ghi đè dữ liệu do người dùng (hoặc một phiên chạy trước) đã tạo ra.

---

## Quy tắc giao diện người dùng (UI/UX Rules)

Mọi giao diện mới hoặc chỉnh sửa trên tầng presentation (`medbook/public/`) PHẢI tuân thủ 6 quy tắc sau:

1. **User-Centricity & Zero Raw IDs**: Tuyệt đối không bắt người dùng nhập tay hoặc phải nhớ mã ID (Bác sĩ, Bệnh nhân, Slot, Chuyên khoa). Mọi trường chọn phải dùng dropdown `<select>` load từ API hoặc nút bấm trực tiếp trên dòng; hiển thị tên và ngày/giờ khám thân thiện.
2. **Visual Hierarchy & Table Layout**: Tách biệt rõ khu vực **Danh sách theo dõi** (trên) và **Form thao tác** (dưới); danh sách nhiều cột phải hiển thị dạng `<table>` có tiêu đề cột rõ ràng, bọc trong `overflow-x: auto` và form dùng `flex-wrap: wrap`.
3. **Consistency**: Tái sử dụng layout, class CSS (`.panel`, `.btn`, `.controls`...) và Dark mode sẵn có của `medbook/public/index.html`.
4. **Clarity & Role-Based UI**: Patient chỉ thấy dữ liệu và thao tác cá nhân; Staff thấy bảng điều phối chung; có thông báo rõ ràng khi danh sách trống.
5. **Feedback & Error Prevention**: Disable nút khi đang gọi API (tránh double-submit), validate form sớm, thông báo thành công/lỗi bằng tiếng Việt và tự động làm mới dữ liệu trên màn hình (không cần F5).
6. **Accessibility**: Đầy đủ `label` / `placeholder` tiếng Việt, thao tác được bằng bàn phím và tương phản tốt ở cả Light/Dark mode.

---

## Governance

- **Hiệu lực**: Constitution này có hiệu lực cao hơn các tài liệu tham khảo khác trong repo khi có mâu thuẫn về **ràng buộc bất biến** nêu trên; các tài liệu khác vẫn là nguồn đúng cho chi tiết nghiệp vụ và thiết kế không được nêu ở đây.
- **Vi phạm**: Không được vi phạm âm thầm bất kỳ nguyên tắc nào. Mọi ngoại lệ (nếu có) phải được giải thích rõ lý do và phương án đơn giản hơn đã bị bỏ qua vì sao.
- **Tiêu chí hoàn thành (Definition of Done)**: Một phần việc chỉ coi là xong khi: không thêm dependency ngoài `express`/`pg`, 14 test cũ (`tests/api.test.js`) vẫn xanh, mọi quy tắc được giao có vị trí hiện thực và kiểm thử tương ứng suy từ Acceptance Criteria, kiểm tra quyền sở hữu ở tầng Service đã có kiểm thử, tuân thủ đủ 6 UI/UX Rules (nếu có giao diện), và mọi giả định trong lúc làm đã được xác nhận hoặc ghi lại thành câu hỏi mở.

**Version**: 1.0.0 | **Ratified**: 2026-12-23 | **Last Amended**: 2026-12-23

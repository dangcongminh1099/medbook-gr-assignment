# Feature Specification: Quản lý linh hoạt danh sách chờ (Waiting List)

**Feature Branch**: `001-waiting-list`  
**Created**: 2026-12-23  
**Status**: Draft  
**Input**: `medbook/context/requirement-clarification.md` (Đã chốt làm rõ)  
**Compliance**: `medbook/.specify/memory/constitution.md` (Version 1.0.0)

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Bệnh nhân đăng ký và tự rời danh sách chờ (Priority: P1)

Là một **Bệnh nhân (Patient)**, tôi muốn đăng ký vào danh sách chờ khi chưa có slot trống phù hợp (chọn Chuyên khoa, Ngày mong muốn từ hôm nay trở đi, tùy chọn Bác sĩ và Hình thức khám) và có thể tự rời khỏi danh sách chờ bất kỳ lúc nào nếu không còn nhu cầu.

**Why this priority**: Đây là điểm đầu vào cốt lõi tạo dữ liệu cho toàn bộ luồng danh sách chờ.

**Independent Test**: Bệnh nhân đăng nhập (header), chọn Chuyên khoa + Ngày mong muốn qua dropdown/date picker (không nhập raw ID), hệ thống lưu mục chờ và hiển thị trong bảng theo dõi cá nhân; bệnh nhân bấm "Rời danh sách chờ" để hủy mục đó.

**Acceptance Scenarios**:

1. **GIVEN** bệnh nhân chưa có mục chờ nào đang hoạt động cho ngày `D` (`D >= hôm nay`)  
   **WHEN** bệnh nhân chọn Chuyên khoa, Ngày mong muốn `D`, tùy chọn Bác sĩ (hoặc "Bất kỳ") và Hình thức khám (`Trực tiếp` mặc định / `Online`) rồi bấm đăng ký  
   **THEN** hệ thống tạo mới mục danh sách chờ với mức ưu tiên mặc định `Thường`, trạng thái `Đang chờ`, và hiển thị ngay trên bảng theo dõi của bệnh nhân (không cần F5).

2. **GIVEN** bệnh nhân đã có 1 mục danh sách chờ đang hoạt động cho ngày `D`  
   **WHEN** bệnh nhân tiếp tục đăng ký thêm một mục chờ khác cho cùng ngày `D`  
   **THEN** hệ thống từ chối với thông báo lỗi tiếng Việt ngắn gọn (không lộ SQL/tên bảng) nhờ ràng buộc duy nhất ở cơ sở dữ liệu.

3. **GIVEN** bệnh nhân chọn Ngày mong muốn ở quá khứ (`D < hôm nay`)  
   **WHEN** bệnh nhân bấm đăng ký  
   **THEN** hệ thống từ chối ngay ở bước validate và hiển thị thông báo lỗi tiếng Việt.

4. **GIVEN** bệnh nhân có một mục danh sách chờ chưa được xác nhận thành lịch hẹn  
   **WHEN** bệnh nhân bấm "Hủy / Rời danh sách chờ" trên dòng của mình  
   **THEN** hệ thống kiểm tra quyền sở hữu ở tầng Service, chuyển trạng thái mục chờ sang `Đã hủy`, và cho phép bệnh nhân đăng ký lại cho ngày `D` nếu muốn.

5. **GIVEN** bệnh nhân A cố gắng hủy mục danh sách chờ thuộc về bệnh nhân B  
   **WHEN** gửi yêu cầu hủy  
   **THEN** tầng Service từ chối với lỗi không có quyền sở hữu.

---

### User Story 2 - Tự động kích hoạt đề xuất (Offer) khi slot khả dụng (Priority: P1)

Là một **Hệ thống MedBook**, khi một slot khám trở nên khả dụng (do bệnh nhân hủy lịch, nhân viên hủy lịch, hoặc nhân viên mở slot mới) và còn cách giờ khám tối thiểu `cutoff_minutes` (cấu hình động, mặc định `60` phút), tôi muốn tự động tìm bệnh nhân phù hợp nhất trong danh sách chờ, giữ chỗ tạm thời slot đó và gửi đề xuất (offer) có thời hạn `X` phút (cấu hình động, mặc định `15` phút).

**Why this priority**: Tự động hóa việc lấp đầy slot trống đột ngột là mục tiêu chính của tính năng mới.

**Independent Test**: Tạo 2 bệnh nhân chờ cùng chuyên khoa & ngày (1 người `Ưu tiên`, 1 người `Thường`). Hủy 1 lịch hẹn còn cách giờ khám > 60 phút → hệ thống tự động giữ chỗ slot và tạo offer cho bệnh nhân `Ưu tiên`.

**Acceptance Scenarios**:

1. **GIVEN** có slot trống mới phát sinh (do hủy lịch hoặc mở slot mới) còn cách giờ khám `>= 60` phút (giá trị cấu hình) và có ít nhất 1 bệnh nhân chờ khớp Chuyên khoa, Ngày, Bác sĩ (nếu chỉ định) và Hình thức khám  
   **WHEN** sự kiện slot khả dụng xảy ra  
   **THEN** hệ thống chọn ứng viên theo thứ tự: (1) Mức độ ưu tiên y tế (`Khẩn cấp > Ưu tiên > Thường`), (2) Thời gian chờ (`created_at` sớm nhất - FIFO), bỏ qua bệnh nhân bị xung đột lịch (trùng khoảng thời gian với lịch hẹn đã đặt thành công khác).

2. **GIVEN** ứng viên phù hợp nhất đã được chọn  
   **WHEN** hệ thống tạo đề xuất (offer)  
   **THEN** trong cùng một transaction có khóa dòng `FOR UPDATE`, `slots.status` chuyển sang trạng thái giữ chỗ tạm thời, offer được tạo với `expires_at = NOW() + 15 phút` (cấu hình động), và thông báo hiển thị trên giao diện của bệnh nhân đó.

3. **GIVEN** slot trống mới phát sinh nhưng còn cách giờ khám `< 60` phút  
   **WHEN** sự kiện xảy ra  
   **THEN** hệ thống không kích hoạt luồng đề xuất tự động; slot ở trạng thái trống bình thường.

---

### User Story 3 - Bệnh nhân phản hồi đề xuất & Chuyển tiếp tự động (Priority: P1)

Là một **Bệnh nhân (Patient)** nhận được đề xuất slot khám, tôi muốn **Đồng ý** để xác nhận thành lịch hẹn chính thức, hoặc **Từ chối** để nhường cho người tiếp theo. Nếu tôi từ chối hoặc không phản hồi trong `X` phút, hệ thống tự động chuyển tiếp cho ứng viên tiếp theo.

**Why this priority**: Hoàn tất vòng đời của đề xuất và đảm bảo slot không bị treo.

**Independent Test**: Bệnh nhân nhận offer bấm "Đồng ý" → lịch hẹn được tạo, slot chuyển sang đã đặt, mục chờ đóng lại. Nếu bấm "Từ chối" hoặc hết 15 phút → offer chuyển sang người tiếp theo (tối đa 5 lần).

**Acceptance Scenarios**:

1. **GIVEN** bệnh nhân đang có một đề xuất hợp lệ (`expires_at > NOW()`)  
   **WHEN** bệnh nhân bấm "Đồng ý"  
   **THEN** trong cùng một transaction có khóa dòng `FOR UPDATE`: hệ thống kiểm tra lại xung đột lịch, tạo lịch hẹn mới, cập nhật `slots.status` sang đã đặt, đánh dấu đề xuất `Đã chấp nhận`, và đóng mục danh sách chờ của bệnh nhân sang trạng thái `Hoàn tất`.

2. **GIVEN** bệnh nhân bấm "Từ chối" đề xuất, hoặc đề xuất đã quá hạn `expires_at <= NOW()`  
   **WHEN** hệ thống xử lý phản hồi hoặc kiểm tra hết hạn  
   **THEN** bệnh nhân đó bị bỏ qua đối với slot này (không gửi lại slot này cho họ), và hệ thống tự động tìm ứng viên phù hợp tiếp theo (tối đa `5` lần chuyển tiếp).

3. **GIVEN** đã chuyển tiếp đủ `5` lần hoặc không còn ứng viên nào phù hợp trong danh sách chờ  
   **WHEN** đề xuất cuối cùng bị từ chối hoặc hết hạn  
   **THEN** hệ thống giải phóng slot về trạng thái **trống chung** để mọi người có thể đặt lịch bình thường.

4. **GIVEN** bệnh nhân A cố gắng Đồng ý hoặc Từ chối một đề xuất thuộc về bệnh nhân B  
   **WHEN** gửi yêu cầu phản hồi  
   **THEN** tầng Service từ chối với lỗi không có quyền sở hữu.

---

### User Story 4 - Nhân viên (Staff) điều phối danh sách chờ (Priority: P2)

Là một **Nhân viên (Staff)**, tôi muốn xem bảng điều phối chung danh sách chờ, nâng mức ưu tiên y tế cho bệnh nhân cần thiết, gán thủ công bệnh nhân từ danh sách chờ vào slot trống, hoặc hủy đề xuất đang chờ.

**Why this priority**: Đảm bảo nhân viên vẫn kiểm soát được các tình huống y tế đặc biệt tại bệnh viện.

**Independent Test**: Staff mở tab/khu vực điều phối, nâng mức ưu tiên của 1 bệnh nhân từ `Thường` lên `Khẩn cấp`, hoặc gán trực tiếp 1 bệnh nhân vào slot trống.

**Acceptance Scenarios**:

1. **GIVEN** nhân viên đang xem bảng điều phối danh sách chờ  
   **WHEN** nhân viên đổi mức ưu tiên y tế của một mục chờ sang `Ưu tiên` hoặc `Khẩn cấp`  
   **THEN** hệ thống cập nhật mức ưu tiên và làm mới bảng điều phối ngay lập tức.

2. **GIVEN** một bệnh nhân tự ý gọi API nâng mức ưu tiên y tế  
   **WHEN** yêu cầu đi qua tầng Service  
   **THEN** hệ thống từ chối với lỗi không có quyền thực hiện.

3. **GIVEN** có một slot trống (chưa bị giữ chỗ bởi đề xuất nào) và một mục danh sách chờ đang hoạt động  
   **WHEN** nhân viên bấm "Gán vào slot" trên giao diện điều phối  
   **THEN** hệ thống kiểm tra xung đột lịch, tạo lịch hẹn trong transaction (`FOR UPDATE`), cập nhật slot sang đã đặt và đóng mục chờ. (Nếu slot đang có đề xuất chờ phản hồi, nhân viên phải bấm "Hủy đề xuất" trước).

4. **GIVEN** có một đề xuất đang ở trạng thái chờ phản hồi  
   **WHEN** nhân viên bấm "Hủy đề xuất"  
   **THEN** đề xuất chuyển sang `Đã hủy` và slot được trả về trạng thái trống (hoặc chuyển tiếp theo thao tác điều phối).

---

### User Story 5 - Giao diện & Thông báo trực tiếp trên MedBook (Priority: P2)

Là **Người dùng (Patient / Staff)**, tôi muốn nhận thông báo trạng thái danh sách chờ & đề xuất trực tiếp trên giao diện web MedBook, với thao tác hoàn toàn bằng dropdown/nút bấm, không phải nhớ hay nhập tay ID.

**Why this priority**: Tuân thủ 6 UI/UX Rules bắt buộc trong Constitution.

**Acceptance Scenarios**:

1. **GIVEN** người dùng mở giao diện danh sách chờ  
   **WHEN** xem danh sách và form thao tác  
   **THEN** khu vực Danh sách theo dõi nằm trên, Form thao tác nằm dưới; bảng dùng `<table>` bọc trong `overflow-x: auto`; form dùng `flex-wrap: wrap`; toàn bộ trường chọn (Chuyên khoa, Bác sĩ, Ngày, Hình thức) dùng `<select>`/date picker hiển thị tên thân thiện, **không có ô nhập raw ID**.

2. **GIVEN** người dùng bấm nút gửi form hoặc phản hồi đề xuất  
   **WHEN** API đang xử lý  
   **THEN** nút bị disable để tránh double-submit; khi xong hiển thị thông báo tiếng Việt và tự động làm mới dữ liệu trên màn hình (không cần F5).

3. **GIVEN** Patient chưa có mục danh sách chờ nào hoặc Staff chưa có dữ liệu điều phối  
   **WHEN** mở khu vực danh sách theo dõi  
   **THEN** giao diện hiển thị thông báo tiếng Việt rõ ràng về trạng thái danh sách trống.

---

### Edge Cases & Concurrency (Bắt buộc theo Nguyên tắc V & VIII)

- **Đồng thời (Concurrency)**: Khi 2 yêu cầu cùng lúc cố gắng xác nhận hoặc gán cùng 1 slot, chỉ 1 yêu cầu thành công nhờ `FOR UPDATE` trong transaction; yêu cầu còn lại nhận thông báo lỗi tiếng Việt.
- **Giữ nguyên hệ thống cũ (Nguyên tắc I)**: 16 endpoint hiện có và 14 test tích hợp trong `tests/api.test.js` phải tiếp tục xanh 100%.

---

## Requirements *(mandatory)*

### Business Rules (Mã ổn định & Nguồn quyết định — Nguyên tắc VI)

| Mã | Quy tắc nghiệp vụ | Nguồn quyết định |
| :--- | :--- | :--- |
| **BR-WL-01** | Đăng ký chờ bắt buộc chọn Chuyên khoa và Ngày mong muốn (`>= hôm nay`); Bác sĩ và Hình thức khám là tùy chọn. | `Q-01` (PO/BA) |
| **BR-WL-02** | 1 bệnh nhân chỉ có tối đa 1 mục danh sách chờ đang hoạt động cho 1 ngày (bảo vệ bằng `UNIQUE INDEX`). | `Q-02` (PO/BA) |
| **BR-WL-03** | Bệnh nhân được phép tự hủy/rời danh sách chờ khi chưa xác nhận thành lịch hẹn (kiểm tra quyền sở hữu ở Service). | `Q-02b` (PO/BA) |
| **BR-WL-04** | Kích hoạt tự động khi slot trống (hủy lịch / mở slot mới) và còn cách giờ khám `>= cutoff_minutes` (cấu hình động, mặc định `60` phút). | `Q-03` (PO/BA) |
| **BR-WL-05** | Giữ chỗ tạm thời slot trong suốt thời gian chờ phản hồi đề xuất (`X` phút) bằng transaction + `FOR UPDATE`. | `Q-04` (PO/BA) |
| **BR-WL-06** | 3 mức ưu tiên y tế: `Khẩn cấp > Ưu tiên > Thường`; mặc định `Thường`, chỉ Staff được nâng mức. | `Q-05` (PO/BA) |
| **BR-WL-07** | Thứ tự chọn ứng viên: (1) Mức độ ưu tiên y tế → (2) Thời gian chờ (`created_at` sớm nhất - FIFO). | `Q-06` (PO/BA) |
| **BR-WL-08** | Thời hạn phản hồi `X` cấu hình động (mặc định `15` phút); chuyển tiếp tối đa `5` lần, hết thì trả slot về trống chung. | `Q-07` (PO/BA) |
| **BR-WL-09** | Từ chối hoặc hết hạn `X` phút đều bỏ qua bệnh nhân đó đối với slot hiện tại và chuyển sang người tiếp theo. | `Q-08` (PO/BA) |
| **BR-WL-10** | Xung đột lịch là trùng khoảng thời gian khám với một lịch hẹn đã đặt thành công (chưa hủy) của cùng bệnh nhân. | `Q-09` (PO/BA) |
| **BR-WL-11** | Thông báo hiển thị trực tiếp trên giao diện web MedBook cho **Patient** và **Staff** (không có màn hình Bác sĩ, không dùng SMS/Email ngoài); đề xuất hết hạn tự động ẩn nút thao tác. | `Q-10` (PO/BA) |
| **BR-WL-12** | Staff có quyền nâng mức ưu tiên, gán thủ công bệnh nhân vào slot trống, và hủy đề xuất đang chờ. | `Q-11` (PO/BA) |
| **BR-WL-13** | Chỉ cho phép đăng ký danh sách chờ khi không còn khung giờ trống (`available`) phù hợp với chuyên khoa, ngày mong muốn và bác sĩ (nếu chỉ định). | PO/BA (2026-12-23) |

### Functional Requirements

- **FR-001**: Hệ thống PHẢI cung cấp API mới (không sửa 16 endpoint cũ) cho phép Patient đăng ký, xem danh sách chờ cá nhân, tự hủy mục chờ, và phản hồi đề xuất (Đồng ý / Từ chối).
- **FR-002**: Hệ thống PHẢI cung cấp API mới cho phép Staff xem bảng điều phối danh sách chờ, nâng mức ưu tiên y tế, gán thủ công bệnh nhân vào slot trống, và hủy đề xuất.
- **FR-003**: Toàn bộ truy vấn SQL PHẢI dùng SQL thuần tham số hóa (`$1, $2, …`), tuân thủ kiến trúc `Route → Service → Repository`.
- **FR-004**: Mọi thông báo lỗi PHẢI bằng tiếng Việt ngắn gọn, không lộ SQL, tên bảng, tên cột hay stack trace.

---

## Success Criteria *(mandatory)*

- **SC-001**: 14 test tích hợp hiện có (`tests/api.test.js`) tiếp tục pass 100%.
- **SC-002**: Mỗi tiêu chí chấp nhận (GIVEN-WHEN-THEN) và mỗi Business Rule (`BR-WL-01` → `BR-WL-12`) có ít nhất 1 ca kiểm thử tương ứng, bao gồm kiểm thử đồng thời cho `UNIQUE INDEX` và `FOR UPDATE`.
- **SC-003**: Giao diện mới trên `medbook/public/` tuân thủ đầy đủ 6 UI/UX Rules trong Constitution (Zero Raw IDs, Table Layout, Consistency, Role-Based UI, Feedback & Error Prevention, Accessibility).

# Feature Specification: Giữ chỗ tạm thời và tự động hết hạn (Booking Reservation and Expiration)

**Feature Branch**: `002-booking-reservation-expiration`

**Created**: 2026-12-26

**Status**: Draft

## Clarifications

### Session 2026-12-26

- Q: Khi một bệnh nhân tự hủy hoặc để giữ chỗ hết hạn, có chặn giữ lại chính khung giờ đó trong thời gian chờ (cooldown) không? → A: Không áp dụng cooldown; bệnh nhân hủy/hết hạn xong có thể giữ lại ngay nếu khung giờ vẫn trống.
- Q: Ở bước Xác nhận đặt lịch (Bước 2), có cần nhập thêm thông tin mới ngoài hình thức khám không? → A: Không thêm trường mới; Bước 2 chỉ hiển thị sẵn thông tin bệnh nhân (tên, SĐT), chi tiết khung giờ, đồng hồ đếm ngược, cho chọn lại hình thức khám (`trực tiếp` hoặc `online`) rồi bấm Xác nhận đặt lịch.
- Q: Bệnh nhân đang giữ chỗ tạm thời có bị bỏ qua khi chọn ứng viên danh sách chờ (và ngược lại) không? → A: Tách độc lập hai luồng (chỉ chặn nếu trùng ngày+giờ khám), không thay đổi logic chọn ứng viên của danh sách chờ hiện có.
- Q: Khi giữ chỗ tạm thời hết hạn hoặc bị bệnh nhân tự hủy, có kích hoạt Offer Engine cho danh sách chờ không? → A: Không; chỉ giải phóng khung giờ về trạng thái còn trống bình thường (Offer Engine chỉ chạy khi hủy lịch hẹn chính thức hoặc nhân viên mở lại slot đang đặt).
- Q: Kiểm tra sát giờ khám (ngưỡng 30 phút) và cắt ngắn hạn giữ chỗ dùng múi giờ nào? → A: Quy ước ngày/giờ khám theo múi giờ chuẩn của bệnh viện (`UTC+7` / `Asia/Ho_Chi_Minh`, cấu hình được) và áp dụng ngưỡng tối thiểu 30 phút trước giờ bắt đầu khám.
- Q (BA Review — ERR-02/FR-014): Đường đặt 1 bước cũ và luồng giữ chỗ mới có chặn slot đang có `pending offer` không? → A: Không chặn giữ chỗ (cũng như đường đặt 1 bước cũ) trên slot đang có `pending offer` — chỉ chặn nếu slot đang có `reservation` hiệu lực của người khác; nếu người ngoài đặt thành công trước thì `pending offer` tự chuyển `superseded` như luồng `001` hiện hữu.
- Q (BA Review — ERR-04): Bộ đếm "số giờ trống" và danh sách slot trống có trừ `pending offer` không? → A: Chỉ loại trừ các slot đang có `reservation` hiệu lực, không trừ `pending offer`.
- Q (BA Review — ERR-06): Điều kiện biên ngưỡng 30 phút trước giờ khám là `<` hay `<=`? → A: Từ chối khi thời gian còn lại `<= 30 phút` (chỉ cho giữ khi còn `> 30 phút`) để tránh tạo giữ chỗ `0 giây`.

**Input**: User description: "Tính năng Giữ chỗ tạm thời và tự động hết hạn (Booking Reservation and Expiration) cho MedBook, dựa trên medbook/context/features/002-booking-reservation-expiration/01-feature-brief.md và bối cảnh hệ thống trong context/boi-canh-chung/. Cần ít nhất 3 user story chính + acceptance criteria Given-When-Then cho cả happy path và edge cases. Chỉ mô tả yêu cầu chức năng (cái gì/vì sao), chưa đi vào giải pháp kỹ thuật. Giữ nguyên mọi hợp đồng và hành vi hiện có của MedBook; tuân thủ .specify/memory/constitution.md."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Bệnh nhân giữ chỗ tạm thời và xác nhận đặt lịch (Priority: P1)

Bệnh nhân chọn một khung giờ còn trống của bác sĩ để giữ chỗ tạm thời trong một khoảng thời gian giới hạn, xem được thông tin giữ chỗ và đồng hồ đếm ngược thời gian còn lại, sau đó xác nhận đặt lịch chính thức (trực tiếp hoặc online) hoặc chủ động hủy giữ chỗ nếu đổi ý.

**Why this priority**: Đây là luồng cốt lõi giải quyết trực tiếp bài toán đặt lịch 2 bước: bảo vệ khung giờ cho bệnh nhân trong lúc hoàn tất thông tin mà không chiếm dụng vĩnh viễn khi bệnh nhân bỏ dở.

**Independent Test**: Bệnh nhân đăng nhập, giữ chỗ một khung giờ trống, tải lại trang vẫn thấy giữ chỗ và thời gian còn lại, rồi xác nhận đặt lịch thành công (hoặc tự hủy giữ chỗ để khung giờ trống lại ngay).

**Acceptance Scenarios**:

1. **Given** bệnh nhân đã đăng nhập và một khung giờ còn trống (còn đủ thời gian trước giờ khám), **When** bệnh nhân chọn giữ chỗ khung giờ đó, **Then** hệ thống tạo một giữ chỗ hiệu lực cho bệnh nhân, trả về thời điểm hết hạn cùng thời gian còn lại, và khung giờ không còn hiển thị là trống đối với người khác.
2. **Given** bệnh nhân đang có một giữ chỗ còn hiệu lực, **When** bệnh nhân xác nhận đặt lịch với hình thức khám hợp lệ (`trực tiếp` hoặc `online`) trước thời điểm hết hạn, **Then** hệ thống chuyển giữ chỗ sang trạng thái đã hoàn tất, tạo lịch hẹn ở trạng thái chờ nhân viên xác nhận, và đánh dấu khung giờ là đã đặt.
3. **Given** bệnh nhân đang có một giữ chỗ còn hiệu lực, **When** bệnh nhân chủ động hủy giữ chỗ trước khi xác nhận, **Then** giữ chỗ kết thúc ngay lập tức và khung giờ trở lại trạng thái còn trống cho mọi bệnh nhân khác.
4. **Given** bệnh nhân vừa giữ chỗ một khung giờ và gửi lại yêu cầu giữ đúng khung giờ đó (do bấm đúp hoặc mở hai tab), **When** giữ chỗ hiện tại vẫn còn hiệu lực, **Then** hệ thống trả về giữ chỗ đang có mà không tạo thêm giữ chỗ mới và không kéo dài thời hạn ban đầu.
5. **Given** bệnh nhân đang có một giữ chỗ còn hiệu lực, **When** bệnh nhân gửi thông tin xác nhận không hợp lệ, **Then** hệ thống từ chối kèm thông báo tiếng Việt rõ ràng và giữ nguyên giữ chỗ đang hiệu lực để bệnh nhân sửa lại.
6. **Given** bệnh nhân đã xác nhận đặt lịch thành công từ một giữ chỗ, **When** bệnh nhân gửi lại yêu cầu xác nhận đúng giữ chỗ đó lần nữa (do bấm đúp hoặc mạng chậm), **Then** hệ thống trả về lịch hẹn đã tạo mà không tạo lịch hẹn thứ hai.
7. **Given** bệnh nhân đang có một giữ chỗ hiệu lực cho khung giờ S1, **When** bệnh nhân yêu cầu giữ thêm khung giờ S2 khác (hoặc thử giữ khung giờ đã đặt / bị chặn / không tồn tại, hoặc nhân viên thử gọi chức năng giữ chỗ), **Then** hệ thống từ chối rõ ràng bằng tiếng Việt (kèm thông tin S1 đang giữ khi giữ trùng S2).
8. **Given** bệnh nhân A đang có một giữ chỗ hiệu lực, **When** bệnh nhân B cố gắng xem, hủy hoặc xác nhận giữ chỗ của A, **Then** hệ thống từ chối do không đủ quyền và không làm lộ thông tin giữ chỗ của A.

---

### User Story 2 - Tự động hết hạn và giải phóng khung giờ (Priority: P1)

Khi một giữ chỗ tạm thời vượt quá thời hạn mà chưa được xác nhận đặt lịch, hệ thống tự động hủy giữ chỗ đó và giải phóng khung giờ về trạng thái khả dụng để bệnh nhân khác có thể đặt, đồng thời từ chối mọi yêu cầu xác nhận muộn.

**Why this priority**: Nếu không tự động hết hạn và giải phóng, giữ chỗ tạm thời sẽ biến thành "lịch ma" làm mất công suất khám của bệnh viện.

**Independent Test**: Tạo một giữ chỗ với thời hạn ngắn, chờ hết hạn mà không thao tác gì, kiểm tra khung giờ xuất hiện lại trong danh sách trống và yêu cầu xác nhận muộn của bệnh nhân cũ bị từ chối.

**Acceptance Scenarios**:

1. **Given** bệnh nhân A có một giữ chỗ có thời hạn đến mốc `T` và không xác nhận trước `T`, **When** thời gian vượt qua mốc `T`, **Then** giữ chỗ chuyển sang trạng thái hết hạn và khung giờ trở lại danh sách còn trống trong giới hạn độ trễ cho phép mà không cần thao tác thủ công nào.
2. **Given** giữ chỗ của bệnh nhân A đã vượt quá mốc `T` (kể cả khi tác vụ dọn dẹp định kỳ chưa kịp chạy lượt tiếp theo), **When** bệnh nhân A bấm xác nhận đặt lịch, **Then** hệ thống từ chối với thông báo giữ chỗ đã hết hạn và không tạo lịch hẹn.
3. **Given** bệnh nhân A đang mở màn hình giữ chỗ và đồng hồ đếm ngược về `00:00`, **When** giữ chỗ hết hạn, **Then** giao diện cập nhật trạng thái đã hết hạn, vô hiệu hóa nút xác nhận và gợi ý giữ chỗ lại (nếu khung giờ còn trống) hoặc chọn giờ khác.
4. **Given** một khung giờ bắt đầu còn cách thời điểm hiện tại `<= 30 phút` (hoặc đã qua), **When** bệnh nhân yêu cầu giữ chỗ khung giờ đó, **Then** hệ thống từ chối; nếu khung giờ còn `> 30 phút` nhưng khoảng cách tới mốc ngưỡng 30 phút ngắn hơn thời hạn giữ chỗ 5 phút, **Then** thời hạn giữ chỗ được cắt ngắn về đúng mốc ngưỡng 30 phút đó.
5. **Given** hệ thống bị tắt hoặc khởi động lại trong lúc có giữ chỗ đang hiệu lực và giữ chỗ sắp hết hạn, **When** hệ thống hoạt động trở lại, **Then** giữ chỗ chưa quá hạn vẫn giữ nguyên thời điểm hết hạn cũ và giữ chỗ đã quá hạn trong lúc tắt được giải phóng tự động.

---

### User Story 3 - Xử lý chính xác các yêu cầu đặt lịch đồng thời (Priority: P1)

Khi nhiều bệnh nhân hoặc nhiều thao tác diễn ra đồng thời trên cùng một khung giờ hoặc cùng một bệnh nhân, hệ thống đảm bảo tính nhất quán tuyệt đối: không bao giờ có hai giữ chỗ hoặc hai lịch hẹn hiệu lực cho cùng một khung giờ, không phát sinh lỗi hệ thống cho người thua cuộc.

**Why this priority**: Đặt lịch khám tại khung giờ hiếm (bác sĩ nổi tiếng) luôn có nhiều người thao tác cùng lúc; sai sót đồng thời dẫn đến trùng lịch khám.

**Independent Test**: Gửi đồng thời nhiều yêu cầu giữ chỗ cho cùng một khung giờ trống (và gửi song song xác nhận vs. hết hạn sát ranh giới `T`), xác nhận đúng 1 yêu cầu thắng và toàn bộ dữ liệu luôn thỏa mãn bất biến.

**Acceptance Scenarios**:

1. **Given** một khung giờ đang còn trống, **When** nhiều bệnh nhân khác nhau gửi yêu cầu giữ chỗ cho khung giờ đó tại cùng một thời điểm, **Then** chỉ có đúng một bệnh nhân giữ chỗ thành công; các bệnh nhân còn lại nhận thông báo khung giờ đang được người khác giữ (không lộ danh tính người đang giữ) và không gặp lỗi hệ thống.
2. **Given** một bệnh nhân chưa giữ chỗ nào và có hai khung giờ trống khác nhau, **When** bệnh nhân gửi đồng thời hai yêu cầu giữ chỗ cho cả hai khung giờ (ví dụ từ hai tab trình duyệt), **Then** chỉ một yêu cầu thành công theo giới hạn giữ chỗ đồng thời của bệnh nhân, yêu cầu còn lại bị từ chối rõ ràng.
3. **Given** một giữ chỗ sắp chạm thời điểm hết hạn `T`, **When** bệnh nhân gửi yêu cầu xác nhận đặt lịch đồng thời với quá trình hết hạn tại sát mốc `T`, **Then** chỉ một trong hai kết cục xảy ra: hoặc lịch hẹn được tạo thành công (giữ chỗ hoàn tất), hoặc giữ chỗ hết hạn và khung giờ được giải phóng — không bao giờ tồn tại lịch hẹn trên khung giờ trống hoặc giữ chỗ hết hạn đi kèm lịch hẹn.
4. **Given** giữ chỗ của bệnh nhân A đã quá thời điểm `T` nhưng chưa kịp dọn dẹp, **When** bệnh nhân B gửi yêu cầu giữ khung giờ đó đồng thời với bệnh nhân A gửi yêu cầu xác nhận, **Then** giữ chỗ của A được chốt hết hạn, B giữ chỗ thành công và A nhận thông báo đã hết hạn.
5. **Given** một khung giờ trống đang có đề xuất danh sách chờ (`pending offer`) chưa hết hạn nhưng chưa có ai giữ chỗ trực tiếp, **When** bệnh nhân ngoài giữ chỗ và xác nhận đặt thành công khung giờ đó, **Then** lịch hẹn được tạo hợp lệ và đề xuất danh sách chờ tự chuyển sang trạng thái không còn hiệu lực (`superseded`) như luồng hiện hữu; ngược lại nếu bệnh nhân đã có lịch hẹn hoạt động trùng ngày+giờ với khung giờ muốn giữ, hệ thống từ chối giữ chỗ.

---

### User Story 4 - Nhân viên theo dõi và điều phối khung giờ đang được giữ (Priority: P2)

Nhân viên điều phối nhìn thấy rõ khung giờ nào đang có người giữ tạm trên màn hình quản lý lịch làm việc, theo dõi được các giữ chỗ đang hiệu lực, và xử lý được khi cần giải phóng hoặc chặn/điều chỉnh khung giờ đang được giữ.

**Why this priority**: Nhân viên cần phân biệt được khung giờ "đang được giữ tạm" với "đã đặt chính thức" hoặc "bị chặn" để điều phối lịch bác sĩ chính xác.

**Independent Test**: Bệnh nhân giữ một khung giờ; nhân viên mở màn hình lịch làm việc thấy trạng thái đang được giữ kèm tên, SĐT bệnh nhân và thời gian còn lại, và bị từ chối kèm thông báo liên hệ bệnh nhân hủy giữ chỗ trước khi thử chặn hoặc sửa khung giờ đó.

**Acceptance Scenarios**:

1. **Given** một khung giờ đang có giữ chỗ hiệu lực của bệnh nhân A, **When** nhân viên xem danh sách khung giờ làm việc trong ngày, **Then** khung giờ hiển thị trạng thái "Đang được giữ" (tách biệt với "Còn trống", "Đã đặt", "Bị chặn") kèm tên, số điện thoại bệnh nhân và thời gian còn lại để nhân viên tiện theo dõi hoặc liên hệ.
2. **Given** một khung giờ đang có giữ chỗ hiệu lực, **When** nhân viên cố gắng chặn giờ hoặc sửa thông tin khung giờ đó, **Then** hệ thống từ chối thao tác và hiển thị thông báo: *"Khung giờ đang được bệnh nhân giữ chỗ, vui lòng liên hệ bệnh nhân hủy giữ chỗ trước hoặc chờ giữ chỗ hết hạn"*.
3. **Given** một khung giờ đang có lịch hẹn hoạt động (`đã đặt` hoặc `đã xác nhận`), **When** nhân viên cố gắng mở lại thành còn trống, **Then** hệ thống vẫn từ chối như quy tắc hiện hành và đảm bảo thao tác kiểm tra – cập nhật nhất quán ngay cả khi có yêu cầu giữ chỗ xen vào.

---

### Edge Cases

- **Tương thích ngược hợp đồng hiện có:** Đường đặt lịch 1 bước cũ vẫn giữ nguyên hợp đồng khi slot **không** có giữ chỗ hiệu lực; khi slot đang có giữ chỗ hiệu lực, trả `409` cho **mọi** trường hợp (kể cả khi người gọi là chủ giữ chỗ, không tự chuyển đổi). Đối với `pending offer`, giữ nguyên hành vi `superseded` như `001-waitlist-management`.
- **Trùng giờ và tương tác danh sách chờ:** Bệnh nhân không được giữ chỗ khung giờ trùng ngày+giờ với lịch hẹn đang hoạt động của chính mình; hai luồng giữ chỗ và danh sách chờ hoạt động độc lập (không trừ `pending offer` khỏi danh sách/bộ đếm giờ trống, không tự kích hoạt Offer Engine khi giữ chỗ hết hạn/tự hủy).
- **Chặn / sửa khung giờ đang được giữ:** Nhân viên bị từ chối khi cố chặn giờ hoặc sửa khung giờ đang có giữ chỗ hiệu lực, kèm thông báo liên hệ bệnh nhân hủy trước (hoặc chờ hết hạn).
- **Múi giờ khi tính ngưỡng sát giờ khám:** Ngày và giờ khám được quy ước theo múi giờ chuẩn bệnh viện (`UTC+7` / `Asia/Ho_Chi_Minh`, cấu hình được), từ chối khi thời gian còn lại `<= 30 phút`.
- **Giữ lại liên tục cùng một khung giờ:** Không áp dụng cooldown — bệnh nhân tự hủy hoặc để hết hạn xong có thể giữ lại ngay nếu khung giờ vẫn trống.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001** *(RSV-BR-01)*: Hệ thống PHẢI cho phép bệnh nhân đã đăng nhập giữ chỗ tạm thời một khung giờ còn trống, tạo quyền giữ chỗ độc quyền có thời hạn mặc định **5 phút** (có thể cấu hình lại ở mức hệ thống) và **không cho phép gia hạn**.
- **FR-002** *(RSV-BR-02)*: Tại mọi thời điểm, một khung giờ chỉ được ở tối đa một trạng thái chiếm giữ hiệu lực: *đang được giữ tạm*, *đã đặt (có lịch hẹn hoạt động)*, hoặc *bị nhân viên chặn*.
- **FR-003** *(RSV-BR-03)*: Hệ thống PHẢI giới hạn mỗi bệnh nhân chỉ được giữ tối đa **1** khung giờ hiệu lực tại một thời điểm (trả về giữ chỗ hiện có nếu gửi trùng đúng khung giờ đang giữ; từ chối nếu giữ thêm khung giờ khác).
- **FR-004** *(RSV-BR-04)*: Hệ thống PHẢI từ chối giữ chỗ nếu khung giờ đã qua hoặc còn cách thời điểm hiện tại `<= 30 phút` (cấu hình được, tính theo múi giờ chuẩn của bệnh viện `UTC+7`), và cắt ngắn thời hạn giữ chỗ nếu thời điểm hết hạn dự kiến vượt quá mốc ngưỡng 30 phút này.
- **FR-005** *(RSV-BR-05)*: Hệ thống PHẢI cho phép bệnh nhân xác nhận đặt lịch từ giữ chỗ còn hiệu lực (tạo lịch hẹn chờ nhân viên xác nhận và đánh dấu khung giờ đã đặt trong một thao tác nguyên tử; Bước 2 chỉ hiển thị sẵn thông tin bệnh nhân, chi tiết khung giờ, đồng hồ đếm ngược và cho chọn lại hình thức khám `trực tiếp`/`online`, không thêm trường mới), và giữ nguyên giữ chỗ nếu dữ liệu xác nhận gửi lên không hợp lệ.
- **FR-006** *(RSV-BR-06)*: Bệnh nhân PHẢI có thể tự hủy giữ chỗ bất kỳ lúc nào trước khi xác nhận để giải phóng khung giờ về còn trống ngay lập tức (không áp dụng cooldown giữ lại, và không tự kích hoạt Offer Engine danh sách chờ khi hủy/hết hạn giữ chỗ).
- **FR-007** *(RSV-BR-07)*: Ngay khi vượt quá thời điểm hết hạn, giữ chỗ PHẢI mất hiệu lực tức thời về mặt nghiệp vụ (từ chối xác nhận muộn, cho phép người khác giữ khung giờ đó), và hệ thống PHẢI tự động chuyển trạng thái giữ chỗ hết hạn cùng việc giải phóng khung giờ về còn trống trong độ trễ tối đa 60 giây mà không cần tương tác người dùng.
- **FR-008** *(RSV-BR-08)*: Cơ chế giữ chỗ và tự động hết hạn PHẢI bền vững qua sự cố khởi động lại hệ thống và không làm mất hoặc ghi đè dữ liệu giữ chỗ/lịch hẹn của người dùng.
- **FR-009** *(RSV-BR-09)*: Mọi tranh chấp đồng thời trên cùng một khung giờ hoặc cùng một bệnh nhân PHẢI được phân xử nhất quán theo thứ tự tuần tự, không trả lỗi hệ thống, không lộ danh tính người đang giữ cho người đến sau, và thông báo lỗi bằng tiếng Việt rõ ràng.
- **FR-010** *(RSV-BR-10)*: Bệnh nhân PHẢI xem được giữ chỗ đang hiệu lực kèm đồng hồ đếm ngược tính theo thời gian còn lại từ máy chủ ở mọi màn hình đặt lịch liên quan (duy trì qua tải lại trang); danh sách khung giờ trống và bộ đếm "số giờ trống" của bác sĩ/tổng quan PHẢI loại trừ các khung giờ đang có giữ chỗ hiệu lực (không trừ `pending offer`).
- **FR-011** *(RSV-BR-11)*: Nhân viên PHẢI xem được trạng thái "Đang được giữ" của khung giờ (kèm tên, số điện thoại bệnh nhân và thời gian còn lại), và bộ đếm slot trống của nhân viên cũng loại trừ các khung giờ đang có giữ chỗ hiệu lực.
- **FR-012** *(RSV-BR-12)*: Khi nhân viên cố gắng chặn hoặc sửa một khung giờ đang có giữ chỗ hiệu lực, hệ thống PHẢI từ chối thao tác (`409`) và hiển thị thông báo: *"Khung giờ đang được bệnh nhân giữ chỗ, vui lòng liên hệ bệnh nhân hủy giữ chỗ trước hoặc chờ giữ chỗ hết hạn"*.
- **FR-013** *(RSV-BR-13)*: Hệ thống PHẢI bảo vệ quyền sở hữu giữ chỗ ở tầng nghiệp vụ: bệnh nhân chỉ được xem, hủy hoặc xác nhận giữ chỗ của chính mình.
- **FR-014** *(RSV-BR-14)*: Hệ thống KHÔNG chặn giữ chỗ trực tiếp (cũng như đường đặt 1 bước cũ) trên khung giờ đang có `pending offer` — chỉ chặn nếu khung giờ đang có giữ chỗ (`reservation`) hiệu lực; nếu người ngoài giữ chỗ và xác nhận đặt lịch thành công trước thì `pending offer` tự chuyển sang `superseded` như luồng `001` hiện hữu. Hai luồng giữ chỗ và danh sách chờ hoạt động độc lập ở phía bệnh nhân, nhưng bệnh nhân không được giữ chỗ khung giờ trùng ngày và giờ với lịch hẹn đang hoạt động của chính mình.
- **FR-015** *(RSV-BR-15)*: Toàn bộ hợp đồng hành vi hiện có (24 điểm kết nối hiện tại, luồng đặt lịch tương thích ngược khi slot không có giữ chỗ hiệu lực, và bộ kiểm thử hiện hành) PHẢI được giữ nguyên không bị phá vỡ; riêng đường đặt 1 bước cũ khi gặp slot đang có giữ chỗ hiệu lực PHẢI từ chối (`409`) cho mọi trường hợp (kể cả chủ giữ chỗ, không tự chuyển đổi).

### Nguồn quyết định quy tắc nghiệp vụ (theo Nguyên tắc VI)

| Mã quy tắc | Nguồn quyết định |
| --- | --- |
| `RSV-BR-01` (TTL 5p, không gia hạn) | PO/User chốt ngày 2026-12-26 (Q1) |
| `RSV-BR-02`, `03`, `05`, `07`–`11`, `13` | Thiết kế nghiệp vụ chuẩn theo `01-feature-brief.md` & `constitution.md` (Nguyên tắc III, V, VIII) |
| `RSV-BR-04` (`> 30 phút`, `UTC+7`) | PO/User chốt ngày 2026-12-26 (Clarify 5 & BA Review `ERR-06`) |
| `RSV-BR-06` (không cooldown, không kích hoạt Offer Engine) | PO/User chốt ngày 2026-12-26 (Clarify 1 & Clarify 4) |
| `RSV-BR-12` (cấm staff sửa/chặn slot đang giữ) | PO/User chốt ngày 2026-12-26 (Q2) |
| `RSV-BR-14`, `15` (không chặn `pending offer`, giữ tương thích cũ, chặn trùng giờ) | PO/User chốt ngày 2026-12-26 (Clarify 3 & BA Review `ERR-02`) |

### Key Entities *(include if feature involves data)*

- **Giữ chỗ (Reservation)**: Đại diện cho quyền độc quyền tạm thời của một bệnh nhân trên một khung giờ khám. Thuộc tính chính: bệnh nhân sở hữu, khung giờ được giữ, trạng thái vòng đời (`đang hiệu lực`, `đã chuyển đổi`, `tự hủy`, `hết hạn`), thời điểm tạo, thời điểm hết hạn tuyệt đối.
- **Khung giờ khám (Slot)**: Khung giờ làm việc của bác sĩ. Ở góc nhìn người dùng phân biệt bốn tình trạng: `còn trống`, `đang được giữ`, `đã đặt`, `bị chặn`.
- **Lịch hẹn (Appointment)**: Lịch khám chính thức được tạo ra khi bệnh nhân hoàn tất xác nhận từ giữ chỗ (hoặc qua đường đặt tương thích ngược), đi tiếp vòng đời xác nhận/hủy hiện có.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% bệnh nhân thực hiện giữ chỗ và xác nhận hợp lệ trong thời hạn 5 phút đều hoàn tất đặt lịch thành công với đồng hồ đếm ngược hiển thị chính xác thời gian còn lại từ máy chủ.
- **SC-002**: 100% giữ chỗ quá hạn được đánh dấu hết hạn và giải phóng khung giờ trở lại danh sách trống trong vòng tối đa 60 giây kể từ thời điểm hết hạn, kể cả sau khi hệ thống khởi động lại.
- **SC-003**: Trong kịch bản có nhiều bệnh nhân (ví dụ 10 người) gửi yêu cầu giữ cùng một khung giờ tại cùng thời điểm, 100% trường hợp cho ra đúng 1 người giữ chỗ thành công, những người còn lại nhận thông báo từ chối hợp lệ và 0 lỗi hệ thống.
- **SC-004**: 100% thao tác xác nhận muộn sau thời điểm hết hạn bị từ chối và không bao giờ tạo ra lịch hẹn trên khung giờ đã hết hạn hoặc đã giải phóng.
- **SC-005**: 100% hợp đồng và bộ kiểm thử hiện có của MedBook tiếp tục đạt toàn bộ sau khi triển khai tính năng mới.

## Assumptions

- **Phạm vi "Expiration"**: Chữ *"Expiration"* trong yêu cầu áp dụng cho **giữ chỗ tạm thời (Reservation)** trước khi xác nhận đặt lịch; không áp dụng cho việc tự động hủy các lịch hẹn `booked` đang chờ nhân viên xác nhận (nếu cần sẽ là tính năng riêng).
- **Nhân viên đặt/giữ chỗ hộ**: Nhân viên không tạo giữ chỗ hộ bệnh nhân trong phiên bản này (giữ nguyên quy tắc phân quyền hiện có chỉ bệnh nhân đặt lịch).
- **Kênh thông báo**: Chưa bổ sung SMS, email hay thông báo đẩy ngoài ứng dụng; bệnh nhân nhận biết trạng thái giữ chỗ và hết hạn trực tiếp trên giao diện web.
- **Tham số cấu hình & chống lạm dụng**: Ngưỡng tối thiểu trước giờ khám mặc định 30 phút (đồng bộ với hệ thống đề xuất danh sách chờ hiện có), thời gian ân hạn khi hết hạn là 0 giây, và có thể cấu hình thời gian giữ chỗ ngắn trong môi trường kiểm thử tự động.
- **Tương thích ngược & `pending offer`**: Đường đặt lịch 1 bước cũ giữ nguyên hoàn toàn hành vi cũ khi slot **không** có `reservation` hiệu lực; khi slot đang có `reservation` hiệu lực, trả `409` cho mọi trường hợp (kể cả chủ giữ chỗ, không tự chuyển đổi). Không chặn giữ chỗ trực tiếp trên slot đang có `pending offer`; nếu đặt thành công trước thì `pending offer` tự chuyển `superseded` như luồng `001` hiện hữu.

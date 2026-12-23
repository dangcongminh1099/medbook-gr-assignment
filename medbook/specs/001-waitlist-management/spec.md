# Feature Specification: Quản lý linh hoạt danh sách chờ

**Feature Branch**: `001-waitlist-management`

**Created**: 2026-10-09

**Status**: Draft

**Input**: User description: "Quản lý linh hoạt danh sách chờ (waiting list) cho MedBook. Hiện hệ thống không có cơ chế nào khi một khung giờ khám trống đột ngột; nhân viên phải gọi/nhắn từng bệnh nhân. Tính năng mới: khi một slot trở nên khả dụng (do hủy lịch hoặc nhân viên mở lại slot), hệ thống tự xác định bệnh nhân phù hợp nhất trong danh sách chờ theo mức ưu tiên y tế, thời gian chờ và sự phù hợp chuyên khoa/bác sĩ; gửi đề xuất cho bệnh nhân; bệnh nhân phản hồi trong X phút; nếu từ chối hoặc không phản hồi thì chuyển sang bệnh nhân kế tiếp; xử lý xung đột lịch; thông báo đầy đủ cho các bên (bệnh nhân, nhân viên). Vai trò: bệnh nhân (patient), nhân viên (staff). Cần ít nhất 3 user story chính + acceptance criteria Given-When-Then (happy path và edge case: danh sách chờ trống, tất cả từ chối, hết hạn, xung đột lịch, hai người cùng nhận). Giữ nguyên mọi hành vi hiện có của MedBook; tuân thủ constitution."

## Clarifications

### Session 2026-10-09

- Q: Thời hạn phản hồi đề xuất (X phút trong yêu cầu gốc) cụ thể là bao lâu? → A: 15 phút, lấy từ một giá trị cấu hình tên `OFFER_TTL_MINUTES`.
- Q: Ai gán mức ưu tiên y tế cho một lượt đăng ký chờ, và có bao nhiêu mức? → A: Nhân viên gán khi thêm bệnh nhân vào danh sách chờ; 3 mức `urgent` > `high` > `normal` (thay thế quyết định trước đó rằng bệnh nhân tự chọn).
- Q: Khi hai ứng viên bằng nhau cả về mức ưu tiên y tế và thời gian chờ, hệ thống chọn ai? → A: So tiếp theo mã lượt đăng ký tăng dần (ai đăng ký trước có mã nhỏ hơn); không chọn ngẫu nhiên, không chỉ xếp theo thứ tự đến trước (FIFO thuần) ngay từ đầu.
- Q: Đăng ký danh sách chờ có cho chọn một bác sĩ cụ thể trong chuyên khoa không, hay chỉ theo chuyên khoa? → A: Theo chuyên khoa là bắt buộc; có thể kèm chọn một bác sĩ cụ thể trong chuyên khoa đó. Nếu có chọn, slot phải đúng bác sĩ đó mới tính là ứng viên (làm rõ và thay thế quyết định trước đó rằng chỉ đăng ký theo chuyên khoa, không chọn bác sĩ).
- Q: Việc tạo slot mới hoặc seed dữ liệu mẫu khi khởi động có kích hoạt tự động đề xuất không? → A: Không. Chỉ kích hoạt khi slot chuyển về khả dụng do hủy lịch hoặc nhân viên mở lại slot; slot mới tạo và mọi thay đổi trạng thái do seed khi khởi động không kích hoạt.
- Q: Bệnh nhân có lịch hẹn khác trùng giờ với slot được xét thì xử lý sao? → A: Bỏ qua bệnh nhân đó cho slot này, xét tiếp người kế tiếp theo đúng thứ tự xếp hạng (xác nhận lại quyết định đã có trong đặc tả).
- Q: Bệnh nhân biết có đề xuất mới bằng cách nào? → A: Trong ứng dụng — bệnh nhân tự kiểm tra bằng cách gọi lại trạng thái đề xuất của mình (polling `GET /api/my-offers`); không gửi qua email hoặc SMS.
- Q: Sau khi từ chối hoặc hết hạn một đề xuất cho một slot cụ thể, bệnh nhân đó có được đề xuất lại đúng slot đó lần nữa không? → A: Không — một khi đã từ chối hoặc để hết hạn đề xuất của một slot cụ thể, bệnh nhân đó sẽ không bao giờ được đề xuất lại đúng slot đó nữa, dù vẫn còn trong danh sách chờ cho các slot khác. Việc phát hiện hết hạn được thực hiện bằng một tiến trình quét định kỳ (sweeper), không chờ bệnh nhân hay nhân viên tác động.
- Q: Xung đột lịch phát sinh SAU khi đề xuất đã gửi (bệnh nhân đặt slot khác trùng giờ rồi mới bấm đồng ý) xử lý sao? → A: Kiểm lại xung đột ở thời điểm đồng ý; nếu trùng thì đề xuất không còn hiệu lực, không tạo lịch hẹn, đề xuất chuyển cho người kế tiếp (phát hiện qua audit Day 4, lỗ hổng b4; áp dụng FR-008 ở mọi thời điểm kiểm tra).
- Q: Nhân viên chỉnh sửa một slot vốn đã khả dụng (ví dụ đổi giờ) có kích hoạt đề xuất không? → A: Không — chỉ kích hoạt khi slot chuyển từ đã đặt về khả dụng (làm rõ FR-006).
- Q: Có cam kết SLA/độ trễ cho việc bệnh nhân thấy đề xuất và việc xử lý hết hạn không? → A: Không cam kết SLA cứng; bệnh nhân thấy đề xuất ở lần polling kế tiếp, tiến trình quét (sweeper) xử lý đề xuất hết hạn trong tối đa 60 giây (Human, 2026-10-09).
- Q: Nhân viên có xem được lịch sử từ chối/hết hạn theo từng lượt đăng ký không? → A: Không làm — ngoài phạm vi. Nhân viên chỉ xem hoạt động đề xuất theo slot (FR-020, FR-021).
- Q: Có trạng thái đã đọc/chưa đọc của đề xuất không? → A: Không làm — ngoài phạm vi; danh sách đề xuất sắp theo thời gian mới nhất trước là đủ.
- Q: Bệnh nhân đang giữ một đề xuất chờ phản hồi mà có slot mới phù hợp thì sao? → A: Không tạo đề xuất mới cho họ (khẳng định FR-017).
- Q: Chỉ số đo theo thời gian (ví dụ tỉ lệ lấp slot) có nằm trong phạm vi không? → A: Là chỉ số vận hành đo theo tuần (7 ngày gần nhất), KHÔNG build trong phạm vi này.
- Q: Có giới hạn thời gian tối thiểu giữa lúc xét slot và giờ khám để vẫn tạo đề xuất không? → A: Có — không tạo đề xuất nếu slot bắt đầu trong vòng dưới 30 phút kể từ lúc xét; trường hợp này slot chuyển thẳng sang khả dụng bình thường.
- Q: Khi không còn bệnh nhân nào phù hợp trong danh sách chờ cho một slot, slot đó ở trạng thái gì? → A: Giữ trạng thái khả dụng bình thường, hiển thị và đặt được như mọi slot trống khác (xác nhận lại quyết định đã có trong đặc tả).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Nhân viên thêm bệnh nhân vào danh sách chờ (Priority: P1)

Một bệnh nhân muốn khám trong một chuyên khoa cụ thể (có thể chỉ muốn khám với một bác sĩ nhất
định trong khoa đó), nhưng hiện không có khung giờ nào còn trống phù hợp. Nhân viên tiếp nhận yêu
cầu này và thêm bệnh nhân vào danh sách chờ, gán mức ưu tiên y tế, để hệ thống tự động đề xuất
ngay khi có khung giờ phù hợp trống trở lại.

**Why this priority**: Đây là điều kiện tiên quyết — không có bệnh nhân nào trong danh sách chờ
thì không có gì để tự động đề xuất. Không mang lại giá trị một mình, nhưng là nền tảng bắt buộc
cho mọi câu chuyện khác.

**Independent Test**: Có thể kiểm thử độc lập bằng cách cho nhân viên thêm một bệnh nhân vào danh
sách chờ, sau đó kiểm tra bệnh nhân đó xuất hiện trong danh sách chờ với đúng chuyên khoa, bác sĩ
cụ thể (nếu có) và mức ưu tiên đã gán — không cần bất kỳ slot nào trống hay đề xuất nào được gửi.

**Acceptance Scenarios**:

1. **Given** một bệnh nhân muốn chờ một chuyên khoa (có thể kèm một bác sĩ cụ thể trong khoa đó),
   **When** nhân viên thêm bệnh nhân vào danh sách chờ và gán mức ưu tiên y tế (`urgent`/`high`/
   `normal`), **Then** hệ thống ghi nhận lượt đăng ký với bệnh nhân, chuyên khoa mong muốn, bác sĩ
   cụ thể (nếu có), mức ưu tiên đã gán và thời điểm đăng ký.
2. **Given** bệnh nhân đã có một lượt đăng ký đang chờ với đúng cùng chuyên khoa và cùng lựa chọn
   bác sĩ cụ thể (hoặc cùng không chọn bác sĩ cụ thể), **When** nhân viên thử thêm lại một lượt
   đăng ký trùng như vậy, **Then** hệ thống từ chối tạo lượt đăng ký trùng và báo rõ bệnh nhân đã
   có mặt trong danh sách chờ đó.
3. **Given** bệnh nhân đang có một lượt đăng ký chờ, **When** bệnh nhân chủ động rời khỏi danh
   sách chờ trước khi nhận được đề xuất nào, **Then** lượt đăng ký đó không còn được xét đến khi
   hệ thống tìm bệnh nhân phù hợp cho slot trống.

---

### User Story 2 - Tự động đề xuất slot trống và nhận phản hồi (Priority: P1)

Khi một khung giờ đã từng được đặt bỗng trống trở lại (bệnh nhân hủy lịch, hoặc nhân viên mở lại
slot), hệ thống tự tìm bệnh nhân phù hợp nhất đang chờ, gửi đề xuất cho bệnh nhân đó, và bệnh nhân
phản hồi đồng ý hoặc từ chối trong 15 phút.

**Why this priority**: Đây là giá trị cốt lõi của tính năng — thay thế việc nhân viên gọi/nhắn thủ
công từng người. Nếu chỉ có User Story 1 mà không có luồng này, danh sách chờ chỉ là một danh sách
tĩnh, không mang lại lợi ích thực tế.

**Independent Test**: Có thể kiểm thử độc lập bằng cách tạo sẵn một bệnh nhân trong danh sách chờ,
làm một slot trở nên khả dụng (hủy lịch), rồi kiểm tra bệnh nhân đó nhận được đề xuất và có thể
đồng ý để được đặt lịch vào đúng slot đó.

**Acceptance Scenarios**:

1. **Given** một bệnh nhân đang chờ phù hợp nhất với một slot vừa trống lại do hủy lịch (đúng
   chuyên khoa, và đúng bác sĩ cụ thể nếu bệnh nhân có chọn), **When** lịch hẹn cũ bị hủy và slot
   chuyển sang trạng thái khả dụng, **Then** hệ thống gửi cho bệnh nhân đó một đề xuất nhận slot,
   kèm thời hạn phản hồi 15 phút.
2. **Given** bệnh nhân vừa nhận được một đề xuất còn trong thời hạn, **When** bệnh nhân đồng ý,
   **Then** hệ thống đặt lịch hẹn cho bệnh nhân vào slot đó và slot chuyển sang trạng thái đã đặt,
   tuân theo đúng quy tắc đặt lịch hiện có (một slot chỉ có một lịch hẹn đang hoạt động).
3. **Given** không có bệnh nhân nào trong danh sách chờ phù hợp với slot vừa trống (danh sách chờ
   trống, hoặc không ai khớp đúng chuyên khoa/bác sĩ cụ thể đã chọn), **When** slot chuyển sang
   trạng thái khả dụng, **Then** hệ thống không gửi đề xuất nào và slot hiển thị bình thường cho
   mọi bệnh nhân đặt lịch trực tiếp, giống hệt hành vi hiện có.
4. **Given** một bệnh nhân đang chờ có lịch hẹn khác (đã đặt hoặc đã xác nhận) trùng đúng ngày và
   giờ với slot vừa trống, **When** hệ thống xác định bệnh nhân phù hợp nhất cho slot đó, **Then**
   hệ thống loại bệnh nhân này khỏi danh sách ứng viên cho slot đó và xét tiếp bệnh nhân phù hợp kế
   tiếp, không gửi một đề xuất không thể dùng được.
5. **Given** một đề xuất đang mở và bệnh nhân gửi hai yêu cầu "đồng ý" gần như đồng thời (ví dụ bấm
   hai lần hoặc hai thiết bị cùng gửi), **When** cả hai yêu cầu được xử lý, **Then** đúng một yêu
   cầu đặt lịch thành công, yêu cầu còn lại nhận được thông báo đề xuất không còn hiệu lực — không
   có hai lịch hẹn nào được tạo cho cùng một slot.
6. **Given** một slot vừa trống trở lại nhưng giờ bắt đầu của slot đó còn dưới 30 phút nữa, **When**
   hệ thống xét slot đó để tìm bệnh nhân phù hợp, **Then** hệ thống không tạo đề xuất nào cho slot
   đó và để slot ở trạng thái khả dụng bình thường, dù vẫn còn bệnh nhân phù hợp đang chờ.7. **Given** bệnh nhân đang giữ một đề xuất còn hạn và sau đó đặt một lịch hẹn khác trùng đúng
   ngày giờ với slot được đề xuất, **When** bệnh nhân đồng ý đề xuất, **Then** hệ thống từ chối (đề
   xuất không còn hiệu lực), không tạo lịch hẹn thứ hai cùng giờ, và chuyển đề xuất cho bệnh nhân
   phù hợp kế tiếp.

---

### User Story 3 - Tự động chuyển sang bệnh nhân kế tiếp khi bị từ chối hoặc hết hạn (Priority: P2)

Khi bệnh nhân được đề xuất từ chối, hoặc không phản hồi trong 15 phút, hệ thống tự động chuyển đề
xuất cho bệnh nhân phù hợp tiếp theo trong danh sách chờ — không cần nhân viên theo dõi hay can
thiệp thủ công ở bất kỳ bước nào trong chuỗi này.

**Why this priority**: Đây là phần làm cho tính năng thực sự "linh hoạt" — nếu không có bước này,
một đề xuất bị từ chối sẽ khiến slot bị bỏ trống oan trong khi vẫn còn bệnh nhân khác đang chờ.
Phụ thuộc vào User Story 2 đã tồn tại (phải có đề xuất trước thì mới có việc chuyển tiếp).

**Independent Test**: Có thể kiểm thử độc lập bằng cách tạo sẵn ít nhất hai bệnh nhân đang chờ cho
cùng một slot, cho bệnh nhân được đề xuất đầu tiên từ chối (hoặc để hết hạn), rồi kiểm tra bệnh
nhân phù hợp tiếp theo nhận được đề xuất mới cho đúng slot đó.

**Acceptance Scenarios**:

1. **Given** bệnh nhân A nhận được đề xuất cho một slot và còn bệnh nhân B phù hợp tiếp theo đang
   chờ, **When** bệnh nhân A từ chối đề xuất, **Then** hệ thống lập tức gửi đề xuất mới cho bệnh
   nhân B cho đúng slot đó.
2. **Given** bệnh nhân A nhận được đề xuất cho một slot và còn bệnh nhân B phù hợp tiếp theo đang
   chờ, **When** thời hạn phản hồi 15 phút của bệnh nhân A kết thúc mà không có phản hồi nào (được
   một tiến trình quét định kỳ phát hiện), **Then** hệ thống coi như bị từ chối, đóng đề xuất của
   bệnh nhân A và gửi đề xuất mới cho bệnh nhân B.
3. **Given** một slot đã được đề xuất tuần tự cho mọi bệnh nhân đang chờ phù hợp, **When** người
   cuối cùng trong danh sách cũng từ chối hoặc hết hạn, **Then** hệ thống dừng việc đề xuất cho
   slot đó, giữ slot ở trạng thái khả dụng bình thường để đặt lịch trực tiếp, và không lặp lại đề
   xuất vòng hai với cùng những bệnh nhân vừa từ chối.
4. **Given** bệnh nhân A đã từng từ chối (hoặc để hết hạn) đề xuất cho một slot cụ thể và vẫn còn
   trong danh sách chờ, **When** đúng slot đó sau này trống trở lại lần nữa (ví dụ người nhận kế
   tiếp cũng hủy lịch), **Then** hệ thống không đề xuất lại đúng slot đó cho bệnh nhân A nữa, dù
   bệnh nhân A vẫn là ứng viên phù hợp cho các slot khác.

---

### User Story 4 - Nhân viên theo dõi hoạt động của danh sách chờ (Priority: P3)

Nhân viên cần biết danh sách chờ đang có ai, slot nào đang trong quá trình đề xuất, và slot nào đã
được lấp lại qua danh sách chờ — để không còn phải tự gọi điện nhưng vẫn nắm được tình hình và xử
lý được các trường hợp ngoại lệ.

**Why this priority**: Có giá trị vận hành rõ ràng (minh bạch, dễ xử lý ngoại lệ) nhưng không ảnh
hưởng tới việc tính năng tự động hoạt động đúng hay không — hệ thống vẫn chạy được đầy đủ luồng
chính dù chưa có khả năng theo dõi này.

**Independent Test**: Có thể kiểm thử độc lập bằng cách tạo một vài lượt đăng ký chờ và một đề
xuất đang mở, sau đó đăng nhập với vai trò nhân viên và kiểm tra xem danh sách chờ và trạng thái
đề xuất hiện đúng, không cần thực hiện bất kỳ hành động nào từ phía bệnh nhân trong lúc xem.

**Acceptance Scenarios**:

1. **Given** có nhiều bệnh nhân đang trong danh sách chờ cho các chuyên khoa khác nhau, **When**
   nhân viên mở màn hình quản lý danh sách chờ, **Then** nhân viên thấy được từng bệnh nhân,
   chuyên khoa (và bác sĩ cụ thể nếu có) mong muốn, mức ưu tiên y tế và thời gian đã chờ.
2. **Given** một đề xuất vừa được bệnh nhân đồng ý và lịch hẹn mới được tạo qua danh sách chờ,
   **When** nhân viên xem lại hoạt động gần đây của danh sách chờ, **Then** nhân viên thấy rõ slot
   đó đã được lấp bởi bệnh nhân nào, qua danh sách chờ, không phải đặt lịch trực tiếp.
3. **Given** toàn bộ danh sách chờ cho một slot đã bị thử hết mà không ai nhận, **When** nhân viên
   xem hoạt động của slot đó, **Then** nhân viên thấy rõ slot đã được thử đề xuất cho danh sách
   chờ nhưng không ai nhận, để biết cần theo dõi thêm nếu muốn.

---

### Edge Cases

- Danh sách chờ trống hoặc không ai khớp đúng chuyên khoa (hoặc đúng bác sĩ cụ thể đã chọn) của
  slot khi slot trống → slot hiển thị bình thường cho đặt lịch trực tiếp, không có đề xuất nào
  được gửi (US2, Scenario 3).
- Tất cả bệnh nhân trong danh sách chờ của một slot đều từ chối hoặc hết hạn → slot trở lại trạng
  thái khả dụng bình thường, không lặp đề xuất vòng hai (US3, Scenario 3).
- Bệnh nhân được đề xuất đang có lịch hẹn khác trùng giờ → bị loại khỏi danh sách ứng viên cho
  slot đó, xét tiếp người kế tiếp (US2, Scenario 4).
- Hai yêu cầu đồng ý gần như đồng thời cho cùng một đề xuất → chỉ đúng một yêu cầu thành công
  (US2, Scenario 5).
- Slot vừa trống trở lại nhưng giờ bắt đầu còn dưới 30 phút nữa → không tạo đề xuất nào, slot giữ
  trạng thái khả dụng bình thường (US2, Scenario 6).
- Bệnh nhân đã từng từ chối hoặc để hết hạn đề xuất của một slot cụ thể → không bao giờ được đề
  xuất lại đúng slot đó, dù vẫn còn trong danh sách chờ cho các slot khác (US3, Scenario 4).
- Slot đang có một đề xuất mở bị thay đổi bởi một luồng khác (ví dụ nhân viên chặn giờ slot đó, hoặc
  một bệnh nhân khác đặt trực tiếp slot đó bằng cách khác) trước khi bệnh nhân được đề xuất phản
  hồi → khi bệnh nhân đó phản hồi đồng ý, hệ thống phải phát hiện slot không còn khả dụng và báo
  cho bệnh nhân rằng đề xuất không còn hiệu lực, không tạo lịch hẹn trùng.
- Bệnh nhân rời khỏi danh sách chờ đúng lúc đang được xét là ứng viên cho một slot vừa trống → hệ
  thống không gửi đề xuất cho bệnh nhân đã rời, tiếp tục xét người kế tiếp.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống MUST cho phép nhân viên thêm một bệnh nhân vào danh sách chờ cho một
  chuyên khoa mong muốn, có thể kèm chọn một bác sĩ cụ thể trong chuyên khoa đó nếu bệnh nhân chỉ
  muốn khám với bác sĩ đó.
- **FR-002**: Với mỗi lượt đăng ký chờ, hệ thống MUST ghi nhận: bệnh nhân, chuyên khoa mong muốn,
  bác sĩ cụ thể (nếu có chọn), mức ưu tiên y tế, thời điểm đăng ký và trạng thái hiện tại (đang
  chờ / đã rời / đã nhận được slot).
- **FR-003**: Hệ thống MUST ngăn tạo hai lượt đăng ký chờ đang hoạt động cho cùng một bệnh nhân
  với cùng chuyên khoa và cùng lựa chọn bác sĩ cụ thể (hoặc cùng không chọn bác sĩ cụ thể nào).
- **FR-004**: Hệ thống MUST cho phép bệnh nhân chủ động rời khỏi danh sách chờ trước khi nhận được
  đề xuất, và xem được các lượt đăng ký chờ của chính mình để thực hiện việc đó.
- **FR-005**: Khi thêm bệnh nhân vào danh sách chờ, nhân viên MUST gán mức ưu tiên y tế theo 3
  mức: `urgent` (cao nhất), `high`, `normal`; hệ thống MUST lưu mức này cùng mỗi lượt đăng ký chờ.
- **FR-006**: Khi một slot đã từng được đặt chuyển sang trạng thái khả dụng trở lại — do bệnh nhân
  hủy lịch hoặc nhân viên mở lại slot — hệ thống MUST tự động xác định bệnh nhân phù hợp nhất đang
  chờ cho slot đó. Chỉnh sửa một slot vốn đã khả dụng (ví dụ đổi giờ) không phải là chuyển về khả dụng và KHÔNG kích
  hoạt. Slot hoàn toàn mới do nhân viên tạo, và bất kỳ thay đổi trạng thái slot nào xảy
  ra do quá trình khởi tạo/nạp dữ liệu mẫu khi ứng dụng khởi động, KHÔNG kích hoạt bước tự động này.
- **FR-007**: Khi xác định bệnh nhân phù hợp nhất cho một slot, hệ thống MUST chỉ xét các bệnh
  nhân đang chờ đúng chuyên khoa của slot đó — và nếu lượt đăng ký có chọn một bác sĩ cụ thể, slot
  đó phải đúng bác sĩ đó mới được coi là ứng viên hợp lệ. Trong số ứng viên hợp lệ, hệ thống MUST
  xếp hạng theo đúng thứ tự: (1) mức ưu tiên y tế giảm dần (`urgent` > `high` > `normal`); (2) nếu
  bằng nhau, thời điểm vào danh sách chờ tăng dần — ai đăng ký trước được xét trước (tính liên tục
  từ thời điểm đăng ký ban đầu, xem FR-022); (3) nếu vẫn bằng nhau, mã lượt đăng ký tăng dần. Việc
  chọn KHÔNG được ngẫu nhiên và KHÔNG chỉ dựa thuần vào thứ tự đến trước khi còn tiêu chí ưu tiên y
  tế chưa xét.
- **FR-008**: Hệ thống MUST loại khỏi danh sách ứng viên cho một slot bất kỳ bệnh nhân đang có
  lịch hẹn khác (đã đặt hoặc đã xác nhận) trùng đúng ngày và giờ với slot đó, rồi tiếp tục xét
  bệnh nhân phù hợp kế tiếp theo FR-007. Việc kiểm tra này MUST được áp dụng lại ở thời điểm
  bệnh nhân đồng ý đề xuất (FR-012): nếu lúc đó bệnh nhân đã có lịch hẹn khác trùng giờ thì đề xuất
  không còn hiệu lực, không tạo lịch hẹn, và đề xuất được chuyển cho bệnh nhân kế tiếp.
- **FR-009**: Hệ thống MUST không tạo đề xuất mới cho một slot nếu thời điểm bắt đầu của slot đó
  còn dưới 30 phút tính từ lúc hệ thống xét slot đó; trong trường hợp này slot MUST chuyển thẳng
  sang trạng thái khả dụng bình thường, không qua bước đề xuất, dù vẫn còn bệnh nhân phù hợp đang
  chờ.
- **FR-010**: Khi xác định được bệnh nhân phù hợp nhất (và đã qua được điều kiện lead time ở
  FR-009), hệ thống MUST gửi cho bệnh nhân đó một đề xuất nhận slot, kèm một thời hạn phản hồi cố
  định là 15 phút.
- **FR-011**: Hệ thống MUST cho phép bệnh nhân tự kiểm tra và xem trạng thái đề xuất hiện tại của
  mình trong ứng dụng, và phản hồi một đề xuất đang mở bằng đồng ý hoặc từ chối trong thời hạn 15
  phút; hệ thống KHÔNG gửi đề xuất qua email hoặc SMS. Bệnh nhân chỉ xem và phản hồi được đề xuất của chính
  mình (kiểm tra quyền sở hữu ở tầng service); phản hồi vào đề xuất của người khác bị từ chối.
- **FR-012**: Nếu bệnh nhân đồng ý trong thời hạn và slot vẫn còn khả dụng tại thời điểm xử lý phản
  hồi, hệ thống MUST đặt lịch hẹn cho bệnh nhân vào slot đó, tuân theo đúng quy tắc đặt lịch hiện
  có (một slot chỉ có tối đa một lịch hẹn đang hoạt động).
- **FR-013**: Nếu slot không còn khả dụng tại thời điểm bệnh nhân đồng ý (do một luồng khác đã
  thay đổi slot trước đó), hệ thống MUST từ chối việc đặt lịch đó, không tạo lịch hẹn, và báo cho
  bệnh nhân rằng đề xuất không còn hiệu lực. Đề xuất đã quá thời hạn 15 phút ở trạng thái "hết hạn";
  đề xuất bị mất hiệu lực vì slot đã bị đổi ở trạng thái "không còn hiệu lực" (hai trạng thái khác nhau).
- **FR-014**: Nếu bệnh nhân từ chối đề xuất, hoặc không phản hồi trong thời hạn 15 phút, hệ thống
  MUST tự động chuyển đề xuất sang bệnh nhân phù hợp tiếp theo cho đúng slot đó, theo thứ tự xác
  định ở FR-007, mà không cần nhân viên can thiệp. Việc phát hiện hết hạn MUST được thực hiện tự
  động và định kỳ, không chờ bệnh nhân hay nhân viên chủ động kích hoạt việc kiểm tra này. Đề xuất hết hạn MUST được xử lý và chuyển người kế tiếp trong tối đa 60 giây kể từ lúc hết hạn; không có SLA nào cứng hơn.
- **FR-015**: Hệ thống MUST không bao giờ gửi lại đề xuất cho đúng một slot cụ thể tới một bệnh
  nhân đã từng từ chối hoặc để hết hạn đề xuất của chính slot đó, dù bệnh nhân này vẫn còn trong
  danh sách chờ và vẫn là ứng viên hợp lệ cho các slot khác.
- **FR-016**: Nếu không còn bệnh nhân nào phù hợp trong danh sách chờ cho một slot (danh sách
  trống ngay từ đầu, hoặc mọi bệnh nhân phù hợp đã từ chối/hết hạn), hệ thống MUST để slot ở trạng
  thái khả dụng bình thường, hiển thị và đặt được như mọi slot trống khác.
- **FR-017**: Hệ thống MUST đảm bảo tại một thời điểm, mỗi bệnh nhân có tối đa một đề xuất đang mở
  (chưa phản hồi); không gửi một đề xuất thứ hai cho bệnh nhân khi họ đang có một đề xuất khác
  chưa phản hồi. Mỗi slot cũng chỉ có tối đa một đề xuất đang mở tại một thời điểm, kể cả khi hai lần
  kích hoạt xét slot xảy ra gần như đồng thời (ví dụ hủy lịch và tiến trình quét hết hạn).
- **FR-018**: Khi hai yêu cầu phản hồi "đồng ý" cho cùng một đề xuất được gửi gần như đồng thời,
  hệ thống MUST đảm bảo đúng một yêu cầu thành công đặt được lịch; các yêu cầu còn lại nhận được
  thông báo đề xuất không còn hiệu lực, không có hai lịch hẹn nào được tạo cho cùng một slot.
- **FR-019**: Hệ thống MUST thông báo cho bệnh nhân kết quả liên quan đến đề xuất của họ: đã nhận
  được slot (kèm thông tin lịch hẹn mới), đề xuất đã hết hạn, hoặc đề xuất không còn hiệu lực.
- **FR-020**: Hệ thống MUST thông báo cho nhân viên khi một slot được lấp lại qua danh sách chờ
  (kèm bệnh nhân nào, slot nào), và khi toàn bộ danh sách chờ của một slot đã được thử hết mà
  không ai nhận. "Thông báo" ở đây nghĩa là nhân viên xem được trong ứng dụng, ở màn hình hoạt động
  đề xuất theo slot (các đề xuất đã nhận/từ chối/hết hạn của slot đó), không gửi qua kênh ngoài.
- **FR-021**: Hệ thống MUST cho phép nhân viên xem danh sách bệnh nhân đang chờ (theo chuyên khoa)
  và trạng thái đề xuất hiện tại của mỗi slot đang trong quá trình đề xuất.
- **FR-022**: Khi bệnh nhân từ chối một đề xuất hoặc để hết hạn, hệ thống MUST tiếp tục giữ họ
  trong danh sách chờ để nhận đề xuất cho các slot phù hợp trong tương lai (trừ đúng slot đã từ
  chối/hết hạn đó — xem FR-015), không giới hạn số lần từ chối/hết hạn. Thời gian đã chờ dùng để
  xếp hạng (FR-007) MUST tiếp tục tính liên tục từ thời điểm đăng ký ban đầu, không bị reset bởi
  việc từ chối hoặc hết hạn.
- **FR-023**: Tính năng mới này MUST không làm thay đổi hành vi, kết quả hay mã lỗi của bất kỳ
  chức năng nào đang hoạt động hiện có của MedBook (tìm bác sĩ, xem slot, đặt lịch, hủy lịch, xác
  nhận lịch, quản lý slot) — chỉ được thêm khả năng mới.

### Key Entities

- **Lượt đăng ký danh sách chờ**: đại diện cho việc một bệnh nhân muốn được tự động đề xuất slot
  trống phù hợp. Gồm: bệnh nhân đăng ký, chuyên khoa mong muốn, bác sĩ cụ thể (tùy chọn), mức ưu
  tiên y tế (`urgent`/`high`/`normal`, do nhân viên gán), thời điểm đăng ký, và trạng thái (đang
  chờ / đã rời / đã nhận được slot).
- **Đề xuất slot**: đại diện cho một lần hệ thống mời một bệnh nhân cụ thể nhận một slot cụ thể.
  Gồm: slot liên quan, bệnh nhân được đề xuất, thời điểm gửi, thời hạn phản hồi (15 phút), và
  trạng thái (đang chờ phản hồi / đã đồng ý / đã từ chối / đã hết hạn / không còn hiệu lực). Lịch
  sử các đề xuất đã gửi cho một slot được dùng để đảm bảo không gửi lại đề xuất đó cho đúng bệnh
  nhân đã từng từ chối/hết hạn (FR-015).
- **Bệnh nhân, Bác sĩ, Chuyên khoa, Slot, Lịch hẹn**: các thực thể đã có sẵn trong hệ thống; tính
  năng này chỉ tham chiếu tới chúng, không định nghĩa lại.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Khi một slot trống trở lại do hủy lịch hoặc nhân viên mở lại slot, bệnh nhân phù hợp
  đang chờ (nếu có) nhận được đề xuất mà không cần nhân viên thực hiện bất kỳ cuộc gọi hay tin
  nhắn thủ công nào.
- **SC-002**: Mọi lượt đặt lịch được tạo qua danh sách chờ vẫn tuân thủ đúng quy tắc "một slot chỉ
  có tối đa một lịch hẹn đang hoạt động" hiện có của hệ thống — không có trường hợp hai lịch hẹn
  được tạo cho cùng một slot do tính năng mới gây ra.
- **SC-003**: Khi một bệnh nhân trong danh sách chờ từ chối hoặc không phản hồi, bệnh nhân phù hợp
  tiếp theo (nếu có) nhận được đề xuất mà không cần nhân viên theo dõi hay chuyển tiếp thủ công.
- **SC-004**: Nhân viên có thể biết được, không cần gọi điện hỏi lại, slot nào vừa được lấp qua
  danh sách chờ và slot nào đã thử hết danh sách chờ mà không ai nhận.
- **SC-005**: 14 kịch bản kiểm thử hiện có của hệ thống và toàn bộ hành vi hiện có (16 endpoint)
  vẫn đúng như trước, không bị ảnh hưởng bởi tính năng mới.
- **SC-006**: Không có bệnh nhân nào nhận lại đúng một đề xuất cho slot mà họ đã từng từ chối hoặc
  để hết hạn trước đó.
- **SC-007**: Không có đề xuất nào được tạo cho một slot có giờ khám bắt đầu trong vòng chưa đầy
  30 phút kể từ lúc slot đó được xét.

## Assumptions

- Nhân viên thực hiện việc thêm bệnh nhân vào danh sách chờ trong lúc đã đăng nhập với vai trò
  nhân viên; bệnh nhân cần đăng nhập để xem và phản hồi đề xuất của chính mình, theo đúng mô hình
  xác thực demo hiện có của hệ thống.
- Mỗi bệnh nhân chỉ có tối đa một đề xuất đang mở tại một thời điểm, bất kể họ đang chờ cho bao
  nhiêu chuyên khoa khác nhau.
- Mọi hành vi, endpoint và test hiện có của MedBook được giữ nguyên; tính năng này chỉ thêm khả
  năng mới, không sửa đổi luồng đặt lịch, hủy lịch, xác nhận lịch hay quản lý slot đang có.

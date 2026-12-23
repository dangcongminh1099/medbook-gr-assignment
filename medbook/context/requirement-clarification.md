# Requirement Clarification — Quản lý linh hoạt danh sách chờ (Waiting List)

> **Trạng thái:** Đã chốt làm rõ (2026-12-23)
> **Nguồn đầu vào:** `medbook/context/yeu-cau-chuc-nang-moi.md`
> **Tuân thủ:** `medbook/.specify/memory/constitution.md` (Nguyên tắc VI & VII).

---

## 1. Phân tích Business Context (Bối cảnh nghiệp vụ)

### 1.1. Hiện trạng hệ thống MedBook
- **Phía Bệnh nhân (Patient):** Đã có thể tìm bác sĩ theo tên/chuyên khoa, xem lịch làm việc và slot còn trống, đặt lịch khám (trực tiếp hoặc online), và hủy lịch hẹn.
- **Phía Nhân viên (Staff):** Đã có thể quản lý lịch làm việc (thêm, điều chỉnh slot), xem lịch hẹn theo ngày, xác nhận hoặc hủy lịch hẹn.
- **Điểm đứt gãy hiện tại:** Hệ thống chưa có cơ chế xử lý khi một slot khám bị trống đột ngột (ví dụ: bệnh nhân hủy lịch hoặc nhân viên điều chỉnh lịch). Nhân viên đang phải xử lý thủ công hoàn toàn bằng cách gọi điện hoặc nhắn tin cho từng bệnh nhân.

### 1.2. Mục tiêu nghiệp vụ của yêu cầu mới
Bệnh viện muốn tự động hóa luồng lấp đầy slot trống từ **danh sách chờ (Waiting List)**:
1. Khi một slot khám trở nên khả dụng, hệ thống tự động xác định bệnh nhân phù hợp nhất trong danh sách chờ.
2. Tiêu chí chọn dựa trên: mức độ ưu tiên y tế, thời gian chờ, và sự phù hợp chuyên khoa / bác sĩ.
3. Hệ thống gửi đề xuất (offer) cho bệnh nhân → bệnh nhân phản hồi trong `X` phút.
4. Nếu bệnh nhân từ chối hoặc không phản hồi → chuyển đề xuất sang bệnh nhân tiếp theo.
5. Xử lý xung đột lịch và thông báo đầy đủ cho tất cả các bên liên quan.

---

## 2. Xác định các thông tin thiếu (GAPs)

Dựa trên đầu vào thô, các khoảng trống thông tin cần làm rõ được chia thành 6 nhóm chính:

- **GAP-01 — Phạm vi & Điều kiện vào danh sách chờ:** Chưa rõ ai được phép đăng ký vào danh sách chờ, đăng ký theo bác sĩ cụ thể hay theo chuyên khoa, có giới hạn số lượng/thời gian chờ hay không, và bệnh nhân có thể tự rời danh sách chờ không.
- **GAP-02 — Định nghĩa "Slot trở nên khả dụng":** Chưa rõ những sự kiện nào kích hoạt luồng danh sách chờ (bệnh nhân hủy, nhân viên hủy, nhân viên mở thêm slot mới, hay chỉ áp dụng cho slot trong tương lai cách giờ khám tối thiểu bao lâu).
- **GAP-03 — Quy tắc chọn bệnh nhân & Trọng số ưu tiên:** Chưa có định nghĩa cụ thể về các mức độ ưu tiên y tế, cách tính/xếp hạng giữa 3 yếu tố (ưu tiên y tế, thời gian chờ, phù hợp chuyên khoa/bác sĩ), và cách xử lý khi hai bệnh nhân có cùng điểm/thứ tự.
- **GAP-04 — Cơ chế đề xuất (Offer) & Thời hạn phản hồi (`X` phút):** Chưa rõ giá trị `X` phút là cố định hay cấu hình được, có khác nhau theo khoảng cách tới giờ khám không, giới hạn số lần chuyển tiếp tối đa, và trạng thái của slot trong lúc đang chờ phản hồi.
- **GAP-05 — Xử lý xung đột lịch & Quyền sở hữu:** Chưa rõ định nghĩa "xung đột lịch" (trùng giờ khám với lịch đã đặt khác của cùng bệnh nhân, hay giới hạn số lịch/ngày), và hành động khi phát hiện xung đột (bỏ qua ngay khi chọn hay kiểm tra lúc bệnh nhân xác nhận).
- **GAP-06 — Kênh thông báo & Vai trò nhân viên:** Chưa rõ "thông báo đầy đủ cho tất cả các bên" gồm những ai (bệnh nhân, bác sĩ, nhân viên), nội dung gì, và nhân viên có quyền can thiệp thủ công (bỏ qua, gán trực tiếp, dừng luồng) hay không.

---

## 3. Danh sách câu hỏi làm rõ cho các bên

### Nhóm A: Đăng ký & Quản lý Danh sách chờ (GAP-01)

#### Q-01: Bệnh nhân đăng ký vào danh sách chờ theo bác sĩ cụ thể, theo chuyên khoa, hay cả hai?
- **Thiếu thông tin gì:** Phạm vi đối tượng mà một yêu cầu chờ gắn vào (bác sĩ cụ thể, chuyên khoa, khung giờ/ngày mong muốn, hình thức khám trực tiếp/online).
- **Vì sao thông tin này quan trọng:** Quyết định cấu trúc dữ liệu danh sách chờ và điều kiện khớp (matching) khi có slot trống.
- **Thông tin này làm gì:** Dùng để thiết kế form đăng ký danh sách chờ (tuân thủ UI/UX Rule 1: chọn qua `<select>`) và câu lệnh lọc ứng viên phù hợp.
- **Bên nào cần xác nhận:** Bộ phận Tiếp đón / Vận hành bệnh viện (Staff Lead) & Product Owner.

#### Q-02: Một bệnh nhân có được đăng ký nhiều mục trong danh sách chờ cùng lúc không?
- **Thiếu thông tin gì:** Giới hạn số lượng đăng ký chờ đồng thời của một bệnh nhân (theo ngày, theo chuyên khoa, hoặc tổng số).
- **Vì sao thông tin này quan trọng:** Tránh tình trạng một bệnh nhân chiếm nhiều suất đề xuất hoặc gây nhiễu danh sách chờ.
- **Thông tin này làm gì:** Dùng để xác định ràng buộc duy nhất (`UNIQUE INDEX`) ở cơ sở dữ liệu và thông báo lỗi tiếng Việt khi bệnh nhân đăng ký trùng.
- **Bên nào cần xác nhận:** Product Owner & Bộ phận Tiếp đón.

---

### Nhóm B: Sự kiện kích hoạt & Vòng đời Slot (GAP-02)

#### Q-03: Những sự kiện nào làm slot "trở nên khả dụng" cho danh sách chờ?
- **Thiếu thông tin gì:** Danh sách đầy đủ các sự kiện kích hoạt: bệnh nhân hủy lịch, nhân viên hủy lịch, nhân viên tạo slot mới, hay cả việc chuyển trạng thái slot. Đồng thời, nếu slot sắp diễn ra (ví dụ còn dưới 30 phút), có kích hoạt danh sách chờ nữa không?
- **Vì sao thông tin này quan trọng:** Nếu không giới hạn thời gian tối thiểu trước giờ khám, hệ thống có thể gửi đề xuất cho một slot chỉ còn vài phút nữa là khám, không kịp để bệnh nhân phản hồi và di chuyển.
- **Thông tin này làm gì:** Dùng để xác định điều kiện kích hoạt luồng tự động ở tầng Service và ngưỡng thời gian cắt (cutoff time).
- **Bên nào cần xác nhận:** Bộ phận Điều phối lịch khám (Staff) & Product Owner.

#### Q-04: Trong thời gian chờ bệnh nhân phản hồi đề xuất (`X` phút), slot đó có bị khóa khỏi việc đặt lịch thông thường không?
- **Thiếu thông tin gì:** Trạng thái của slot khi đang có đề xuất chờ phản hồi (có giữ chỗ tạm thời cho người được đề xuất, hay vẫn cho người khác đặt trực tiếp nếu nhanh tay hơn).
- **Vì sao thông tin này quan trọng:** Ảnh hưởng trực tiếp đến tính toàn vẹn dữ liệu và giao dịch khóa dòng (`FOR UPDATE`) trên `slots.status` (Nguyên tắc V).
- **Thông tin này làm gì:** Dùng để thiết kế máy trạng thái (state machine) của slot và đề xuất, tránh xung đột giữa luồng đặt lịch thường và luồng danh sách chờ.
- **Bên nào cần xác nhận:** Product Owner & Tech Lead.

---

### Nhóm C: Tiêu chí chọn & Thứ tự ưu tiên (GAP-03)

#### Q-05: Các mức độ "ưu tiên y tế" gồm những mức nào và ai là người gán?
- **Thiếu thông tin gì:** Danh mục mức độ ưu tiên y tế (ví dụ: Khẩn cấp / Ưu tiên / Thường) và quyền gán mức độ này (bệnh nhân tự chọn khi đăng ký hay bắt buộc nhân viên/bác sĩ xác nhận).
- **Vì sao thông tin này quan trọng:** Nếu để bệnh nhân tự chọn "Khẩn cấp" không kiểm soát sẽ làm sai lệch hoàn toàn thứ tự ưu tiên y tế.
- **Thông tin này làm gì:** Dùng để thiết kế trường dữ liệu ưu tiên, phân quyền thao tác trên UI (Role-Based UI) và kiểm tra quyền ở tầng Service.
- **Bên nào cần xác nhận:** Đại diện Chuyên môn Y tế (Bác sĩ/Điều dưỡng trưởng) & Product Owner.

#### Q-06: Công thức hoặc thứ tự ưu tiên giữa "mức độ ưu tiên y tế", "thời gian chờ" và "sự phù hợp chuyên khoa/bác sĩ" là gì?
- **Thiếu thông tin gì:** Thứ tự ưu tiên tuyệt đối (ví dụ: Ưu tiên y tế trước → Thời gian chờ sau) hay tính điểm theo trọng số; nếu hai bệnh nhân ngang nhau thì chọn ai trước.
- **Vì sao thông tin này quan trọng:** Nguyên tắc VI cấm tự bịa quy tắc ưu tiên; đây là luật nghiệp vụ cốt lõi quyết định tính công bằng của hệ thống.
- **Thông tin này làm gì:** Dùng để viết thuật toán xếp hạng/lựa chọn ứng viên trong tầng Service và viết ca kiểm thử chứng minh tiêu chí chấp nhận (Nguyên tắc VIII).
- **Bên nào cần xác nhận:** Đại diện Chuyên môn Y tế & Product Owner.

---

### Nhóm D: Cơ chế Đề xuất (Offer) & Phản hồi (GAP-04)

#### Q-07: Thời gian phản hồi `X` phút cụ thể là bao nhiêu, và điều gì xảy ra nếu hết `X` phút?
- **Thiếu thông tin gì:** Giá trị cụ thể của `X` (ví dụ: 15 phút, 30 phút), `X` có cố định hay thay đổi theo cấu hình/khoảng cách tới giờ khám, và tối đa chuyển tiếp qua bao nhiêu bệnh nhân trước khi dừng (trả slot về trạng thái trống chung).
- **Vì sao thông tin này quan trọng:** Quyết định trải nghiệm người dùng và cơ chế hết hạn (expiration) của đề xuất.
- **Thông tin này làm gì:** Dùng để thiết lập tham số cấu hình thời gian hết hạn, điều kiện dừng vòng lặp chuyển tiếp và thông báo trên UI.
- **Bên nào cần xác nhận:** Bộ phận Tiếp đón (Staff Lead) & Product Owner.

#### Q-08: Khi bệnh nhân từ chối hoặc bỏ lỡ đề xuất, vị trí của họ trong danh sách chờ thay đổi thế nào?
- **Thiếu thông tin gì:** Bệnh nhân bị xóa khỏi danh sách chờ, bị đẩy xuống cuối hàng đợi, hay vẫn giữ nguyên vị trí cũ (và có giới hạn số lần từ chối không).
- **Vì sao thông tin này quan trọng:** Ảnh hưởng đến quyền lợi bệnh nhân và tránh việc một bệnh nhân không phản hồi liên tục làm nghẽn luồng chuyển tiếp.
- **Thông tin này làm gì:** Dùng để xác định trạng thái cuối của bản ghi danh sách chờ sau khi từ chối/hết hạn.
- **Bên nào cần xác nhận:** Product Owner & Bộ phận Tiếp đón.

---

### Nhóm E: Xung đột lịch & Quyền sở hữu (GAP-05)

#### Q-09: "Xung đột lịch" được định nghĩa cụ thể như thế nào?
- **Thiếu thông tin gì:** Thế nào là xung đột: trùng chính xác `slot_id`, trùng khoảng thời gian khám với một lịch hẹn khác của cùng bệnh nhân, hay trùng trong cùng một buổi/ngày.
- **Vì sao thông tin này quan trọng:** Cần định nghĩa chính xác để kiểm tra tự động trước khi gửi đề xuất và trước khi xác nhận đặt lịch.
- **Thông tin này làm gì:** Dùng để viết truy vấn kiểm tra xung đột ở tầng Repository/Service và thông báo lỗi tiếng Việt rõ ràng cho bệnh nhân.
- **Bên nào cần xác nhận:** Product Owner & Bộ phận Điều phối lịch khám.

---

### Nhóm F: Thông báo & Can thiệp của Nhân viên (GAP-06)

#### Q-10: "Thông báo đầy đủ cho tất cả các bên" gồm những đối tượng nào và hiển thị ở đâu?
- **Thiếu thông tin gì:** Ngoài bệnh nhân nhận đề xuất, bác sĩ và nhân viên có nhận thông báo không; thông báo chỉ hiển thị trên giao diện web MedBook (trong phiên làm việc) hay cần kênh ngoài (email/SMS).
- **Vì sao thông tin này quan trọng:** Hệ thống hiện tại theo Constitution chỉ dùng Node/Express/PG và HTML/CSS/JS thuần, không có dịch vụ gửi SMS/Email ngoài. Nếu yêu cầu kênh ngoài sẽ phát sinh quyết định kiến trúc mới (Nguyên tắc II).
- **Thông tin này làm gì:** Dùng để xác định phạm vi hiển thị thông báo trên UI (bảng theo dõi/trạng thái) và các sự kiện cần ghi nhận.
- **Bên nào cần xác nhận:** Product Owner & Tech Lead.

#### Q-11: Nhân viên (Staff) có quyền can thiệp thủ công vào luồng danh sách chờ không?
- **Thiếu thông tin gì:** Nhân viên có được phép tự chọn/gán bệnh nhân từ danh sách chờ vào slot trống, hủy đề xuất đang chờ, hoặc tạm dừng luồng tự động cho một slot không.
- **Vì sao thông tin này quan trọng:** Xác định các thao tác cần có trên bảng điều phối chung của Staff (UI/UX Rule 4).
- **Thông tin này làm gì:** Dùng để thiết kế các nút thao tác và API cho vai trò Staff.
- **Bên nào cần xác nhận:** Bộ phận Điều phối lịch khám (Staff Lead) & Product Owner.

---

## 4. Tổng hợp kết quả đã chốt (2026-12-23)

| Mã | Nội dung đã chốt |
| :--- | :--- |
| **Q-01** | **Bắt buộc** chọn Chuyên khoa + Ngày mong muốn; Bác sĩ là tùy chọn (1 bác sĩ cụ thể hoặc bất kỳ); Hình thức khám (`Trực tiếp` mặc định / `Online`). |
| **Q-02** | **1 ngày** một bệnh nhân chỉ được đăng ký chờ **tối đa 1 mục** đang hoạt động (nếu đã hủy/rời thì được đăng ký lại cho ngày đó). |
| **Q-02b** | *(Bổ sung)* Bệnh nhân **được phép tự hủy/rời** khỏi danh sách chờ bất kỳ lúc nào khi mục đó chưa được xác nhận thành lịch hẹn. |
| **Q-03** | Kích hoạt khi slot trống do bệnh nhân hủy, nhân viên hủy, hoặc nhân viên mở slot mới. Ngưỡng thời gian cắt trước giờ khám **cấu hình động, mặc định 60 phút**. |
| **Q-04** | **Giữ chỗ tạm thời** cho slot đang có đề xuất chờ phản hồi (`X` phút), không cho người khác đặt đè (dùng transaction + `FOR UPDATE`). |
| **Q-05** | 3 mức ưu tiên y tế: **Khẩn cấp > Ưu tiên > Thường**. Mặc định bệnh nhân tự đăng ký là **Thường**; chỉ **Staff** mới có quyền nâng/gán mức *Ưu tiên* hoặc *Khẩn cấp*. |
| **Q-06** | Thứ tự chọn ứng viên: **1. Mức độ ưu tiên y tế** → **2. Thời gian chờ** (`created_at` sớm hơn trước, FIFO). |
| **Q-07** | Thời gian phản hồi `X` **cấu hình động, mặc định 15 phút**; tối đa **5 lần chuyển tiếp** (hoặc hết danh sách ứng viên phù hợp), nếu vẫn chưa ai nhận thì trả slot về trạng thái **trống chung**. |
| **Q-08** | Cả 2 trường hợp (chủ động từ chối hoặc hết `X` phút không phản hồi) đều **bỏ qua bệnh nhân đó** đối với slot này và chuyển sang gửi đề xuất cho người tiếp theo. |
| **Q-09** | **Xung đột lịch** là trùng **khoảng thời gian khám** (giao nhau về giờ bắt đầu–kết thúc) với một lịch hẹn đã đặt thành công (chưa hủy) của cùng bệnh nhân. |
| **Q-10** | Thông báo được ghi nhận và hiển thị **trực tiếp trên giao diện web MedBook** (khu vực theo dõi của Patient & bảng điều phối của Staff), không dùng SMS/Email ngoài. |
| **Q-11** | Staff có quyền can thiệp thủ công: **gán bệnh nhân** từ danh sách chờ vào slot trống, **hủy đề xuất** đang chờ, và **nâng mức ưu tiên y tế**. |

### Lưu ý biên nghiệp vụ (để giữ logic đơn giản)
1. **Ngày mong muốn hợp lệ (Q-01):** Chỉ cho phép đăng ký chờ cho ngày từ hôm nay trở đi (`>= current_date`).
2. **Đóng mục chờ sau khi nhận lịch:** Khi bệnh nhân bấm **Đồng ý** đề xuất và tạo lịch hẹn thành công, mục danh sách chờ chuyển sang trạng thái hoàn tất ngay trong cùng transaction.
3. **Kiểm tra hết hạn `X` phút (Q-07):** Lưu `expires_at` trên đề xuất và kiểm tra `expires_at > NOW()` khi phản hồi / tải danh sách, không cần thêm thư viện job nền (tuân thủ Nguyên tắc II).

# Phân tích làm rõ yêu cầu & Câu hỏi Clarify — 002 Booking Reservation & Expiration

> **Đầu vào:** [01-feature-brief.md](./01-feature-brief.md)
> **Tham chiếu:** `context/boi-canh-chung/` (v0.2) · `.specify/memory/constitution.md` (v1.2.0)
> **Mục tiêu:** Nhận diện các điểm mơ hồ, còn thiếu, trường hợp hiếm gặp và chốt quyết định với các bên liên quan trước khi viết đặc tả chính thức (`spec.md`).

---

## 1. Điều còn mơ hồ (Ambiguities)

| ID | Điểm mơ hồ | Vì sao mơ hồ trong bối cảnh MedBook |
| --- | --- | --- |
| **AMB-01** | **Phạm vi của chữ "Expiration"** | Có hai cách hiểu: (a) chỉ hết hạn **giữ chỗ tạm thời** (hold) trước khi bấm xác nhận đặt lịch; (b) bao gồm cả tự động hủy **lịch hẹn `booked`** nếu nhân viên không xác nhận trong N giờ. |
| **AMB-02** | **Số phận của luồng đặt 1 bước (`POST /api/appointments`)** | `01-feature-brief.md` nói chuyển sang giữ chỗ 2 bước, nhưng **Nguyên tắc I** của `constitution.md` (v1.2.0) cấm phá hợp đồng 24 endpoint hiện có và bộ 107 test hồi quy + 14 test gốc. Cần chốt giữ `POST /api/appointments` tương thích ngược hay sửa có chủ đích. |
| **AMB-03** | **Tương tác giữa Giữ chỗ trực tiếp và Đề xuất danh sách chờ (`appointment_offers`)** | Hiện tại khi có đề xuất `pending` trong `appointment_offers`, `slots.status` vẫn là `'available'`. Nếu bệnh nhân khác vào giữ chỗ đúng slot đó thì đề xuất danh sách chờ bị `superseded`, hay phải khóa slot luôn từ lúc gửi đề xuất? |
| **AMB-04** | **Quyền của nhân viên (Staff) trên slot đang được giữ** | Khi bệnh nhân A đang giữ tạm slot S, nhân viên bấm *"Chặn giờ"* hoặc sửa giờ (`PUT /api/slots/:id`) thì hệ thống **cấm cho đến khi hết hạn** hay **cho phép kèm cảnh báo** và đẩy giữ chỗ của A ra? Ngoài ra, nhân viên tổng đài có được **giữ chỗ hộ** bệnh nhân không (hiện `HT-BR-03` cấm staff đặt lịch)? |
| **AMB-05** | **Mức độ "giải phóng tức thời" khi hết hạn** | Thời hạn kết thúc ở giây `T`: hệ thống chỉ cần **coi là hết hạn ngay về mặt nghiệp vụ** khi có request chạm vào (lazy check), hay còn phải **tự động cập nhật trạng thái và đẩy lên giao diện** trong tối đa bao nhiêu giây (SLA của sweeper nền)? |

---

## 2. Điều còn thiếu (Missing Details)

| ID | Nội dung còn thiếu | Tác động nếu không chốt |
| --- | --- | --- |
| **MIS-01** | **Giá trị TTL giữ chỗ và chính sách gia hạn** | Thiếu số phút giữ chỗ (ví dụ 5, 10 hay 15 phút), có khác theo chuyên khoa/kênh (`online`/`in_person`) không, có cho gia hạn không và tối đa mấy lần. |
| **MIS-02** | **Giới hạn số chỗ giữ đồng thời & chống đầu cơ (anti-hoarding)** | Chưa rõ 1 bệnh nhân được giữ tối đa mấy slot cùng lúc (đặt cho bản thân vs đặt cho người nhà/nhi khoa), có cooldown khi giữ đi giữ lại 1 slot hay giới hạn số lần giữ/giờ không. |
| **MIS-03** | **Thông tin cần thu thập ở bước Xác nhận (Bước 2)** | Hiện giao diện chỉ chọn `in_person` / `online` trước khi bấm nút. Nếu tách 2 bước, bước 2 thu thêm gì (lý do khám, triệu chứng, xác nhận điều khoản) để xứng đáng có giữ chỗ tạm? |
| **MIS-04** | **Quy tắc thời gian tối thiểu trước giờ khám (`lead time`) và slot quá khứ** | Hiện tại `HT-GAP-04` cho phép đặt slot ở quá khứ nếu gọi API trực tiếp, còn `offerService` đang chặn `MIN_LEAD_MINUTES = 30`. Luồng giữ chỗ mới cần ngưỡng tối thiểu bao nhiêu phút trước giờ bắt đầu khám? |
| **MIS-05** | **Chuẩn múi giờ khi tính hạn và so giờ khám (`HT-GAP-23`)** | PostgreSQL & Docker chạy **UTC**, còn `slots.date` và `start_time` lưu không kèm múi giờ (nhân viên nhập theo giờ địa phương UTC+7). Nếu không chốt chuẩn múi giờ, phép cắt hạn theo giờ khám sẽ lệch 7 tiếng. |
| **MIS-06** | **Quy tắc trùng giờ của chính bệnh nhân (`HT-GAP-03`)** | Luồng đặt trực tiếp hiện cho phép 1 bệnh nhân đặt 2 bác sĩ trùng giờ, còn luồng waitlist cấm trùng giờ. Luồng giữ chỗ có chặn giữ slot trùng giờ với lịch hẹn đang có không? |
| **MIS-07** | **Kênh thông báo khi giữ chỗ sắp hết hạn hoặc bị giải phóng** | Hệ thống chưa có SMS/Email/Push (`01-pham-vi-va-boi-canh.md` §4). Chỉ hiển thị đồng hồ đếm ngược + trạng thái in-app có đủ không? |
| **MIS-08** | **Chỉ số theo dõi & nhật ký (Audit)** | Nhân viên / vận hành cần xem những chỉ số nào (tỷ lệ chuyển đổi, tỷ lệ hết hạn) và có cần lưu lịch sử giữ chỗ không (hiện hệ thống chưa có bảng audit). |

---

## 3. Các trường hợp ít, hiếm gặp (Edge Cases)

| ID | Kịch bản hiếm gặp | Rủi ro nếu bỏ sót |
| --- | --- | --- |
| **EDG-01** | **Tranh chấp tại đúng ranh giới hết hạn (Convert vs Expire):** Bệnh nhân bấm "Xác nhận" ở giây `expiresAt - 0.1s`, request tới server ở `expiresAt + 0.2s` đúng lúc sweeper đang chạy. | Tạo ra trạng thái lai: lịch hẹn được tạo nhưng slot vẫn bị sweeper mở lại thành `available`, hoặc trả lỗi 500. |
| **EDG-02** | **Hết hạn về nghiệp vụ nhưng sweeper chưa kịp quét:** Giữ chỗ hết hạn lúc `10:10:00`, sweeper 30 giây mới chạy (`10:10:25`); lúc `10:10:05` bệnh nhân B vào đặt slot đó. | Nếu chỉ chờ sweeper dọn, B bị chặn oan dù slot đã hết hạn; hoặc A vẫn xác nhận được sau hạn. |
| **EDG-03** | **Bấm đúp / mở 2 tab / rớt mạng gửi lại (Idempotency):** Bệnh nhân bấm nút "Giữ chỗ" 2 lần liên tiếp hoặc gửi lại request xác nhận giữ chỗ đã `CONVERTED`. | Bị báo lỗi "Khung giờ đã được người khác giữ" cho chính mình, hoặc tạo 2 giữ chỗ / 2 lịch hẹn. |
| **EDG-04** | **Slot sắp diễn ra hơn cả TTL:** Slot bắt đầu lúc `10:25`, bệnh nhân bấm giữ lúc `10:10` với `TTL = 10 phút` và `lead time = 30 phút` (hoặc `10 phút`). | Thời hạn giữ chỗ vượt quá giờ bắt đầu khám hoặc vượt ngưỡng `lead time`. |
| **EDG-05** | **Server khởi động lại / crash khi có giữ chỗ đang mở:** Ứng dụng tắt 20 phút rồi bật lại; một số giữ chỗ đã quá hạn trong lúc tắt. | Giữ chỗ hết hạn bị "treo" mãi không được giải phóng, hoặc seed khi khởi động ghi đè mất dữ liệu người dùng (`HT-GAP-01`, `HT-GAP-02`). |
| **EDG-06** | **Nhân viên mở lại / sửa slot không nằm trong transaction (`HT-GAP-10`):** `slotService.updateSlot` hiện kiểm tra và ghi ngoài transaction. | Bệnh nhân giữ chỗ xen giữa lệnh kiểm tra và lệnh update của nhân viên ⇒ `slots.status` lệch với trạng thái giữ chỗ, gây lỗi 500 ở lượt đặt sau. |
| **EDG-07** | **Bệnh nhân có đề xuất danh sách chờ (`pending offer`) đồng thời tự đi giữ chỗ slot khác:** Hiện có unique index `one_pending_offer_per_patient`. | Cần tách bạch: giữ chỗ chủ động có bị chặn bởi đề xuất danh sách chờ đang mở không, và ngược lại khi đang giữ chỗ chủ động thì Offer Engine có gửi thêm đề xuất không? |
| **EDG-08** | **Chạy nhiều instance ứng dụng cùng lúc (`HT-GAP-25`):** Mỗi instance đều bật `setInterval` quét hết hạn. | Hai sweeper chạy chồng lên nhau cùng lúc, hoặc cùng kích hoạt Offer Engine cho một slot vừa được giải phóng. |
| **EDG-09** | **Nhập dữ liệu sai ở bước Xác nhận (Bước 2):** Bệnh nhân gửi `type` sai hoặc thiếu trường bắt buộc khi xác nhận giữ chỗ. | Không được làm mất giữ chỗ đang còn hạn (tránh lặp `HT-GAP-09` tự đổi âm thầm `type`), bệnh nhân phải được giữ nguyên hạn để sửa lại. |

---

## 4. Bộ câu hỏi Clarify cho các bên (`[CẦN XÁC NHẬN]`)

> Tất cả các câu dưới đây đều gắn `[CẦN XÁC NHẬN]` theo **Nguyên tắc VI** của `constitution.md` (không tự đặt quy tắc thay các bên).

### Nhóm A — Câu hỏi Nghiệp vụ & Vận hành Bệnh viện (Business Context)

#### CLQ-01 · Phạm vi của "Expiration" `[CẦN XÁC NHẬN]`
- **Câu hỏi:** Chữ *"Expiration"* chỉ áp dụng cho **giữ chỗ tạm thời (trước khi tạo lịch `booked`)**, hay có bao gồm **tự động hủy lịch hẹn `booked`** nếu nhân viên không xác nhận trong N giờ?
- **Lý do sao cần:** Đây là hai nghiệp vụ hoàn toàn khác nhau. Nếu bao gồm hủy lịch `booked`, hệ thống cần thêm lịch chạy theo giờ/ngày, xử lý ngoại lệ ngày nghỉ/cuối tuần và thông báo hủy cho bệnh nhân.
- **Ai cần trả lời:** Product Owner (PO) / Đại diện Quản lý phòng khám.
- **Phương án đề xuất:** Chỉ áp dụng cho **giữ chỗ tạm thời** trong phạm vi tính năng `002`; tách tự động hủy lịch `booked` sang một tính năng riêng sau này.

#### CLQ-02 · Thời hạn giữ chỗ (TTL) và Gia hạn `[CẦN XÁC NHẬN]`
- **Câu hỏi:** Thời hạn giữ chỗ mặc định là bao nhiêu phút? Có phân biệt theo hình thức khám (`online`/`in_person`) hoặc chuyên khoa không? Bệnh nhân có được bấm "Gia hạn" không?
- **Lý do sao cần:** TTL quá ngắn (2–3 phút) khiến bệnh nhân lớn tuổi không kịp thao tác; TTL quá dài (30 phút) làm giam công suất khung giờ khám. Cho phép gia hạn làm tăng độ phức tạp UI và luật chống giữ chỗ vô hạn.
- **Ai cần trả lời:** PO / Trưởng bộ phận Tiếp đón bệnh nhân.
- **Phương án đề xuất:** Dùng một giá trị cấu hình chung **`10 phút`** (đồng bộ gợi ý UX với `15 phút` của waitlist offer), **không cho gia hạn** ở phiên bản đầu để giữ luồng đơn giản.

#### CLQ-03 · Số lượng giữ chỗ tối đa & Chống chiếm dụng (Anti-hoarding) `[CẦN XÁC NHẬN]`
- **Câu hỏi:** Một bệnh nhân được giữ tối đa bao nhiêu slot cùng lúc? Có áp dụng thời gian chờ (cooldown) nếu vừa để hết hạn / tự hủy một slot rồi giữ lại đúng slot đó không?
- **Lý do sao cần:** Nếu không giới hạn, một người có thể giữ nhiều khung giờ cùng lúc hoặc "giữ nối" liên tục một slot đẹp, làm mất cơ hội của bệnh nhân khác. Ngược lại, phụ huynh đặt cho nhiều con (Nhi khoa) có thể cần giữ nhiều hơn 1.
- **Ai cần trả lời:** PO / Bộ phận Điều phối lịch khám.
- **Phương án đề xuất:** Tối đa **`1` giữ chỗ đang hiệu lực / bệnh nhân**; áp dụng cooldown **`5 phút`** nếu tự hủy hoặc để hết hạn đúng slot đó (bệnh nhân khác vẫn giữ được ngay).

#### CLQ-04 · Thông tin ở bước Xác nhận & Chính sách trùng giờ `[CẦN XÁC NHẬN]`
- **Câu hỏi:** Bước 2 (xác nhận giữ chỗ thành lịch hẹn) có thu thêm thông tin nào ngoài `type` (`in_person`/`online`) không (ví dụ: lý do khám, xác nhận điều khoản)? Và có chặn giữ chỗ khi bệnh nhân đã có lịch hẹn khác trùng ngày giờ (`HT-GAP-03`) không?
- **Lý do sao cần:** Quyết định có cần thay đổi schema `appointments` hay không, và quyết định xem có đóng lỗ hổng `HT-GAP-03` ngay ở luồng giữ chỗ mới (giống `offerService`) hay vẫn cho phép đặt trùng.
- **Ai cần trả lời:** PO / Đại diện Y vụ – Điều phối.
- **Phương án đề xuất:** Bước 2 thu `type` (bắt buộc) + giữ chỗ không cho trùng giờ với lịch hẹn đang hoạt động của chính bệnh nhân (áp dụng luật kiểm trùng như `offerService`).

#### CLQ-05 · Quyền của Nhân viên (Staff) trên slot đang được giữ và đặt hộ `[CẦN XÁC NHẬN]`
- **Câu hỏi:** (1) Khi slot đang được bệnh nhân giữ tạm, nhân viên có được phép *"Chặn giờ"* / sửa giờ và hủy ngang giữ chỗ đó không? (2) Nhân viên tổng đài có cần chức năng giữ chỗ hộ bệnh nhân không?
- **Lý do sao cần:** Ảnh hưởng trực tiếp đến quy tắc phân quyền (`HT-BR-03` hiện cấm staff đặt lịch) và trải nghiệm bệnh nhân khi đang điền form bỗng bị mất giữ chỗ.
- **Ai cần trả lời:** Trưởng ca Điều phối (Staff Lead) / PO.
- **Phương án đề xuất:** (1) Cho phép staff chặn/sửa slot đang được giữ nhưng **bắt buộc hộp thoại xác nhận cảnh báo** và ghi lý do giải phóng; (2) Chưa làm giữ chỗ hộ cho staff ở phiên bản này.

#### CLQ-06 · Thời gian tối thiểu trước giờ khám (`Lead time`) & Thời gian ân hạn (Grace period) `[CẦN XÁC NHẬN]`
- **Câu hỏi:** Trước giờ khám tối thiểu bao nhiêu phút thì không cho giữ chỗ mới (và cắt ngắn `expiresAt` nếu sát ngưỡng này)? Khi hết hạn, có cho ân hạn thêm vài giây cho request bị trễ mạng không?
- **Lý do sao cần:** Tránh bệnh nhân giữ chỗ sát giờ khám khiến bác sĩ/điều phối không kịp chuẩn bị (`HT-GAP-04`). Thời gian ân hạn ảnh hưởng tới tính xác định khi hai người tranh chấp đúng giây `expiresAt`.
- **Ai cần trả lời:** Bộ phận Điều phối / PO.
- **Phương án đề xuất:** Dùng chung ngưỡng **`30 phút`** như `MIN_LEAD_MINUTES` của `offerService`; **không có thời gian ân hạn** (mốc `expiresAt` trên server là tuyệt đối).

---

### Nhóm B — Câu hỏi Hệ thống & Kiến trúc (Architecture Context)

#### CLQ-07 · Bảo toàn hợp đồng `POST /api/appointments` theo Nguyên tắc I `[CẦN XÁC NHẬN]`
- **Câu hỏi:** `constitution.md` Nguyên tắc I (v1.2.0) bắt buộc giữ nguyên 24 endpoint và toàn bộ test cũ xanh. Vậy với luồng đặt lịch 2 bước mới: ta **giữ nguyên `POST /api/appointments`** hoạt động 1 bước cho tương thích ngược (và chỉ đổi UI gọi endpoint giữ chỗ mới), hay chấp nhận sửa hợp đồng endpoint cũ?
- **Lý do sao cần:** Nếu sửa `POST /api/appointments` bắt buộc phải có `reservationId`, toàn bộ 14 test gốc (`tests/api.test.js`) và bộ hồi quy sẽ đỏ ngay lập tức, vi phạm Gate 2.
- **Ai cần trả lời:** Tech Lead / Người duyệt Constitution.
- **Phương án đề xuất:** **Giữ nguyên `POST /api/appointments`** cho tương thích ngược (hoặc nhận thêm `reservationId` tùy chọn nếu chuyển đổi từ giữ chỗ), đồng thời thêm nhóm endpoint mới `/api/reservations/*` và chuyển UI sang dùng luồng giữ chỗ 2 bước.

#### CLQ-08 · Quan hệ giữa Giữ chỗ (`Reservation`) và Đề xuất danh sách chờ (`appointment_offers`) `[CẦN XÁC NHẬN]`
- **Câu hỏi:** Hai cơ chế này có **dùng chung một bảng/một cơ chế khóa slot** hay tách hai bảng độc lập? Khi một slot đang có đề xuất danh sách chờ (`pending`), bệnh nhân bên ngoài có được giữ chỗ slot đó không? Khi hết hạn giữ chỗ chủ động, có kích hoạt Offer Engine cho danh sách chờ không?
- **Lý do sao cần:** `appointment_offers` thực chất cũng là một dạng giữ chỗ tạm 15 phút. Nếu không thống nhất ranh giới ngay từ đầu sẽ dễ xảy ra deadlock thứ tự khóa hoặc hai người cùng giữ một slot.
- **Ai cần trả lời:** Tech Lead + PO.
- **Phương án đề xuất:** Tách rõ hai bảng hoặc chuẩn hóa mô hình ở tầng Architecture Context, nhưng **tôn trọng lẫn nhau ở tầng dữ liệu**: (a) slot đang có `reservation` hiệu lực thì ẩn khỏi danh sách trống; (b) hết hạn giữ chỗ chủ động thì mở lại slot bình thường (không tự kích hoạt Offer Engine trừ khi slot đó vốn vừa hủy lịch).

#### CLQ-09 · Cơ chế lưu trạng thái slot và Dọn dẹp hết hạn (Sweeper vs Lazy Check) `[CẦN XÁC NHẬN]`
- **Câu hỏi:** Trạng thái *"Đang được giữ"* lưu thẳng vào `slots.status` (thêm giá trị `'reserved'`/`'held'`) hay suy ra từ bảng giữ chỗ + `expires_at > now()`? Dọn dẹp hết hạn dùng chung `setInterval` với `offerService` (`server.js:59`) hay tách riêng, và SLA dọn dẹp tối đa bao lâu?
- **Lý do sao cần:** `ADR-003` cho biết `slots.status` đang là dữ liệu phi chuẩn hóa dễ bị lệch (`HT-GAP-10`). Ngoài ra, nếu chạy nhiều instance (`HT-GAP-25`), sweeper in-process cần cập nhật có điều kiện để không đụng nhau.
- **Ai cần trả lời:** Tech Lead / Kiến trúc sư hệ thống.
- **Phương án đề xuất:** Kết hợp **Kiểm tra tức thời theo `expires_at > now()`** tại mọi điểm đọc/ghi + **Sweeper `setInterval` định kỳ (30 giây)** chạy câu lệnh `UPDATE ... WHERE status = 'active' AND expires_at <= now()` (Nguyên tắc V), đặt SLA giải phóng hiển thị tối đa **60 giây**.

#### CLQ-10 · Chuẩn hóa Múi giờ khi tính hạn và so giờ khám (`HT-GAP-23`, `HT-GAP-26`) `[CẦN XÁC NHẬN]`
- **Câu hỏi:** Trong Docker, PostgreSQL chạy **UTC**, còn `slots.date` và `start_time` lưu không kèm múi giờ (nhân viên nhập theo giờ VN UTC+7). Khi tính `giờ bắt đầu slot - lead_time` để cắt ngắn `expiresAt` và chặn giữ slot quá khứ, hệ thống quy ước dữ liệu slot theo múi giờ nào?
- **Lý do sao cần:** Nếu giữ nguyên `now()` UTC so với `date + start_time` hiểu ngầm là giờ VN mà không chuyển múi giờ, mọi phép tính hết hạn sát giờ khám sẽ bị **sai lệch 7 giờ**.
- **Ai cần trả lời:** Tech Lead.
- **Phương án đề xuất:** Quy định rõ múi giờ chuẩn của lịch khám trong cấu hình (ví dụ `APP_TIMEZONE = Asia/Ho_Chi_Minh`) cho phép tính so sánh giờ slot với `now()` (kiểu `timestamptz`), trong khi `expires_at` lưu chuẩn `timestamptz`.

#### CLQ-11 · Cập nhật giao diện & Đồng hồ đếm ngược (Polling vs Push) `[CẦN XÁC NHẬN]`
- **Câu hỏi:** Trên màn hình danh sách khung giờ trống của bệnh nhân và màn hình nhân viên, có cần tự động làm mới trạng thái slot đang giữ/vừa hết hạn theo chu kỳ (polling như `waitlist.js` mỗi 20 giây) hay chỉ cập nhật khi tải lại trang / thao tác?
- **Lý do sao cần:** `constitution.md` Nguyên tắc II không cho thêm runtime dependency (WebSocket/Socket.IO). Polling quá dày gây tải thừa; không polling khiến bệnh nhân nhìn thấy slot tưởng trống nhưng bấm vào bị 409.
- **Ai cần trả lời:** Tech Lead + PO.
- **Phương án đề xuất:** Giữ đồng hồ đếm ngược phía client khởi tạo từ `secondsLeft` do server trả về (như `waitlist.js`), kết hợp polling nhẹ mỗi **15–20 giây** ở màn hình có giữ chỗ đang mở, không thêm dependency mới.

#### CLQ-12 · Khả năng điều khiển thời gian khi kiểm thử (Testability) `[CẦN XÁC NHẬN]`
- **Câu hỏi:** Theo Nguyên tắc VIII, mọi tiêu chí hết hạn và tranh chấp đồng thời phải có test tự động (HTTP + PostgreSQL thật). Cho phép cấu hình TTL rất ngắn qua biến môi trường (như `RESERVATION_TTL_SECONDS`) để chạy test hết hạn trong vài trăm mili-giây không?
- **Lý do sao cần:** Không thể chờ 10 phút trong bộ test CI (`ci.yml`), và cũng không được dùng mock DB vì vi phạm quy ước kiểm thử của dự án.
- **Ai cần trả lời:** Tech Lead / QA Lead.
- **Phương án đề xuất:** Hỗ trợ cấu hình TTL và chu kỳ sweeper qua biến môi trường (tương tự `OFFER_TTL_MINUTES` và `OFFER_SWEEP_INTERVAL_MS` hiện có) để test tích hợp chạy nhanh mà vẫn dùng PostgreSQL thật.

---

## 5. Tham chiếu nơi đã làm rõ (Traceability: AMB / MIS / EDG → Spec & Design)

> Bảng đối chiếu vị trí chính xác (file & dòng) nơi từng điểm mơ hồ, điểm thiếu và trường hợp hiếm gặp đã được chốt trong đặc tả và thiết kế.

### 5.1. Điểm mơ hồ (`AMB-01` → `AMB-05`)

| Mã | Nội dung | Đã làm rõ tại (File & Dòng) |
| --- | --- | --- |
| **AMB-01** | Phạm vi Expiration (chỉ giữ chỗ tạm) | [`spec.md#L156`](../../specs/002-booking-reservation-expiration/spec.md#L156) |
| **AMB-02** | `POST /api/appointments` cũ | [`spec.md#L18`](../../specs/002-booking-reservation-expiration/spec.md#L18), [`spec.md#L125`](../../specs/002-booking-reservation-expiration/spec.md#L125), [`plan.md#L92-L94`](../../specs/002-booking-reservation-expiration/plan.md#L92-L94), [`reservations-api.md#L74`](../../specs/002-booking-reservation-expiration/contracts/reservations-api.md#L74) |
| **AMB-03** | `pending offer` vs Giữ chỗ | [`spec.md#L15-L18`](../../specs/002-booking-reservation-expiration/spec.md#L15-L18), [`spec.md#L124`](../../specs/002-booking-reservation-expiration/spec.md#L124), [`reservations-api.md#L75-L76`](../../specs/002-booking-reservation-expiration/contracts/reservations-api.md#L75-L76) |
| **AMB-04** | Quyền Staff trên slot giữ & đặt hộ | [`spec.md#L122`](../../specs/002-booking-reservation-expiration/spec.md#L122), [`spec.md#L157`](../../specs/002-booking-reservation-expiration/spec.md#L157), [`reservations-api.md#L77`](../../specs/002-booking-reservation-expiration/contracts/reservations-api.md#L77) |
| **AMB-05** | Tức thời 0ms vs Sweeper SLA | [`spec.md#L117`](../../specs/002-booking-reservation-expiration/spec.md#L117), [`research.md#L23-L32`](../../specs/002-booking-reservation-expiration/research.md#L23-L32) |

### 5.2. Điểm còn thiếu (`MIS-01` → `MIS-08`)

| Mã | Nội dung | Đã làm rõ tại (File & Dòng) |
| --- | --- | --- |
| **MIS-01** | TTL 5 phút, không gia hạn | [`spec.md#L111`](../../specs/002-booking-reservation-expiration/spec.md#L111) |
| **MIS-02** | Tối đa 1 hold, không cooldown | [`spec.md#L13`](../../specs/002-booking-reservation-expiration/spec.md#L13), [`spec.md#L113`](../../specs/002-booking-reservation-expiration/spec.md#L113), [`spec.md#L116`](../../specs/002-booking-reservation-expiration/spec.md#L116) |
| **MIS-03** | Bước 2 không thêm trường mới | [`spec.md#L14`](../../specs/002-booking-reservation-expiration/spec.md#L14), [`spec.md#L115`](../../specs/002-booking-reservation-expiration/spec.md#L115) |
| **MIS-04** | Ngưỡng `> 30 phút` trước giờ khám | [`spec.md#L20`](../../specs/002-booking-reservation-expiration/spec.md#L20), [`spec.md#L114`](../../specs/002-booking-reservation-expiration/spec.md#L114) |
| **MIS-05** | Chuẩn múi giờ `UTC+7` | [`spec.md#L17`](../../specs/002-booking-reservation-expiration/spec.md#L17), [`research.md#L49-L55`](../../specs/002-booking-reservation-expiration/research.md#L49-L55) |
| **MIS-06** | Chặn giữ trùng giờ | [`spec.md#L124`](../../specs/002-booking-reservation-expiration/spec.md#L124) |
| **MIS-07** | Kênh thông báo in-app | [`spec.md#L158`](../../specs/002-booking-reservation-expiration/spec.md#L158) |
| **MIS-08** | Audit log & chỉ số tỷ lệ | ⚠️ Ngoài phạm vi MVP (`GET /api/reservations` mới chỉ trả danh sách đang giữ hiệu lực ở [`reservations-api.md#L38-L39`](../../specs/002-booking-reservation-expiration/contracts/reservations-api.md#L38-L39)) |

### 5.3. Trường hợp hiếm gặp (`EDG-01` → `EDG-09`)

| Mã | Nội dung | Đã làm rõ tại (File & Dòng) |
| --- | --- | --- |
| **EDG-01** | Confirm vs Expire ranh giới `T` | [`spec.md#L76`](../../specs/002-booking-reservation-expiration/spec.md#L76), [`research.md#L59-L66`](../../specs/002-booking-reservation-expiration/research.md#L59-L66) |
| **EDG-02** | Lazy-expire trước sweeper | [`spec.md#L47`](../../specs/002-booking-reservation-expiration/spec.md#L47), [`spec.md#L77`](../../specs/002-booking-reservation-expiration/spec.md#L77), [`reservations-api.md#L70`](../../specs/002-booking-reservation-expiration/contracts/reservations-api.md#L70) |
| **EDG-03** | Bấm đúp / Idempotent | [`spec.md#L31`](../../specs/002-booking-reservation-expiration/spec.md#L31), [`spec.md#L33`](../../specs/002-booking-reservation-expiration/spec.md#L33) |
| **EDG-04** | Slot sát giờ hơn TTL | [`spec.md#L49`](../../specs/002-booking-reservation-expiration/spec.md#L49), [`research.md#L51-L54`](../../specs/002-booking-reservation-expiration/research.md#L51-L54) |
| **EDG-05** | Restart & Seed không ghi đè | [`spec.md#L50`](../../specs/002-booking-reservation-expiration/spec.md#L50), [`spec.md#L118`](../../specs/002-booking-reservation-expiration/spec.md#L118), [`data-model.md#L70`](../../specs/002-booking-reservation-expiration/data-model.md#L70) |
| **EDG-06** | Sửa slot transaction `HT-GAP-10` | [`spec.md#L95`](../../specs/002-booking-reservation-expiration/spec.md#L95), [`research.md#L64`](../../specs/002-booking-reservation-expiration/research.md#L64), [`reservations-api.md#L77`](../../specs/002-booking-reservation-expiration/contracts/reservations-api.md#L77) |
| **EDG-07** | Giữ chỗ vs `pending offer` | [`spec.md#L15-L16`](../../specs/002-booking-reservation-expiration/spec.md#L15-L16), [`spec.md#L78`](../../specs/002-booking-reservation-expiration/spec.md#L78), [`spec.md#L102`](../../specs/002-booking-reservation-expiration/spec.md#L102) |
| **EDG-08** | Nhiều replica sweeper | [`research.md#L28-L32`](../../specs/002-booking-reservation-expiration/research.md#L28-L32), [`04-architecture-blueprint.md#L168`](./04-architecture-blueprint.md#L168) |
| **EDG-09** | Sai dữ liệu Bước 2 giữ nguyên hold | [`spec.md#L32`](../../specs/002-booking-reservation-expiration/spec.md#L32), [`spec.md#L115`](../../specs/002-booking-reservation-expiration/spec.md#L115) |

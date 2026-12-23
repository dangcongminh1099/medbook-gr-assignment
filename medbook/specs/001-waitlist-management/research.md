# Phase 0 Research: Quản lý linh hoạt danh sách chờ

**Input**: `spec.md` (FR-001…FR-023), constitution v1.0.0, codebase hiện có (`src/services/appointmentService.js`,
`src/services/slotService.js`, `src/repositories/*`, `server.js`).

## 1. Kiến trúc Offer Engine — ba phương án

"Offer Engine" là tên gọi cho phần logic xác định bệnh nhân phù hợp nhất, gửi đề xuất, và xử lý
từ chối/hết hạn/chuyển tiếp (FR-006 → FR-016, FR-022). Ba phương án dưới đây được đánh giá trên
cùng một bài toán: **ai/cái gì phát hiện một đề xuất đã hết hạn và kích hoạt bước chuyển tiếp**,
vì đây là điểm khác biệt kiến trúc duy nhất thật sự quan trọng (phần "tìm ứng viên phù hợp nhất"
giống nhau ở cả ba phương án).

### Phương án A — Xử lý đồng bộ trong `appointmentService` / `slotService`

**Cách tiếp cận**: Không có module/tiến trình riêng. Toàn bộ logic chọn ứng viên và tạo đề xuất
nằm ngay trong `cancelAppointment` và `updateSlot` — tại đúng thời điểm slot chuyển sang
`available`, xác định ứng viên và ghi một bản ghi "đề xuất" trong cùng transaction. Việc "hết hạn"
chỉ được kiểm tra **khi có người gọi một API khác** liên quan đến đúng đề xuất đó (kiểu lazy
check) — không có gì chủ động quét.

**Component thêm/sửa**: thêm logic chọn ứng viên trực tiếp vào `appointmentService.cancelAppointment`
và `slotService.updateSlot`; thêm bảng `appointment_offers`; không có module mới, không sweeper.

**Trade-off**: đơn giản nhất về số file, nhưng **không có cách nào phát hiện một đề xuất hết hạn
nếu không ai gọi API nào liên quan đến nó**. Một bệnh nhân nhận đề xuất rồi không mở lại ứng dụng
trong 15 phút sẽ giữ đề xuất ở trạng thái "đang chờ" vô thời hạn, khóa luôn lượt của người kế
tiếp — vi phạm trực tiếp FR-014/FR-022. Đây không phải là thiếu sót có thể vá nhỏ; nó là giới hạn
cấu trúc của việc không có bất kỳ cơ chế chủ động nào tồn tại ngoài vòng đời request/response.

### Phương án B — Offer Engine in-process, DB là nguồn sự thật, sweeper `setInterval`

**Cách tiếp cận**: Một module service độc lập (`src/services/offerService.js`) sở hữu toàn bộ
logic đề xuất. Nó được **gọi** (không gọi ngược) từ hai nơi: (1) route xử lý hủy lịch và route xử
lý mở lại slot, **sau khi** service gốc đã `commit` xong; (2) một tiến trình quét định kỳ
(`setInterval`, built-in Node, không cần thư viện) chạy trong `server.js`, mỗi lượt tìm các đề
xuất `pending` đã quá `expires_at` bằng một câu lệnh `UPDATE … WHERE status = 'pending' AND
expires_at <= now() RETURNING slot_id` (cùng kiểu "cập nhật có điều kiện" mà `confirmBooked` đang
dùng — không cần transaction riêng cho bước này). Không có state nào giữ trong bộ nhớ Node; mọi
lần quét đọc lại từ PostgreSQL, nên khởi động lại tiến trình không làm mất hay làm sai một đề xuất
nào.

**Component thêm/sửa**: 2 bảng mới (`waitlist_entries`, `appointment_offers`), 2 repository mới
(`waitlistRepository`, `offerRepository`), 1 service mới (`offerService`) chỉ gọi xuống các
repository (không gọi `appointmentService`/`slotService` — xem §3), 2 route mới, 1 lệnh gọi thêm
sau commit tại 2 route cũ (hủy lịch, mở lại slot), 1 `setInterval` khởi động trong `start()` của
`server.js`.

**Trade-off**: đúng là thêm nhiều file hơn phương án A, nhưng mọi phần đều dùng lại đúng các idiom
đã có trong codebase (transaction + khóa dòng, cập nhật có điều kiện, unique index phòng thủ) —
không có khái niệm mới nào phải học. Sweeper chỉ chạy khi `server.js` thật sự `start()` (tests gọi
`app.listen` trực tiếp, không qua `start()`), nên không làm 14 test hiện có bị flaky.

### Phương án C — Message broker + worker riêng

**Cách tiếp cận**: Khi slot trống, publish một message vào hàng đợi (Redis/RabbitMQ); một tiến
trình worker riêng tiêu thụ message, chọn ứng viên, và dùng một job có độ trễ (delayed job) để xử
lý hết hạn.

**Component thêm/sửa**: 1 service hạ tầng mới (Redis hoặc RabbitMQ) trong `docker-compose.yml`, 1
thư viện client mới trong `package.json` (vd. `bullmq`/`amqplib`), 1 tiến trình worker riêng (file
entrypoint + container mới), toàn bộ logic chọn ứng viên viết lại dưới dạng job handler.

**Trade-off**: về lý thuyết chịu tải tốt nhất và tách bạch rõ nhất, nhưng **bị loại ngay ở mức
ràng buộc, trước khi so trade-off**: nó đòi hỏi (a) ít nhất một dependency runtime mới — vi phạm
thẳng Nguyên tắc II ("Chỉ dùng `express` và `pg`"); (b) một container/tiến trình thứ ba ngoài
`app` và `db` — vi phạm ràng buộc "chạy bằng một lệnh `docker compose up`, không có bước build,
không có ma trận tương thích để bảo trì" (Nguyên tắc II, §Lý do). Không có cách làm phương án C mà
không phá một trong hai ràng buộc này.

### Ma trận trọng số

Thang điểm 1 (kém) – 5 (tốt). Trọng số phản ánh ưu tiên của **dự án này cụ thể**: đây là bản demo
dạy học ưu tiên đơn giản/dễ bảo trì và đúng đắn hơn là hiệu năng/khả năng mở rộng tuyệt đối.

| Tiêu chí | Trọng số | A | B | C |
|---|---:|---:|---:|---:|
| Hiệu năng (performance) | 15% | 5 | 4 | 4 |
| Độ phức tạp (complexity, điểm cao = đơn giản) | 25% | 5 | 4 | 1 |
| Khả năng bảo trì (maintainability) | 20% | 3 | 5 | 2 |
| Khả năng mở rộng (scalability) | 10% | 3 | 3 | 5 |
| Độ tin cậy (reliability) | 20% | 1 | 5 | 4 |
| Khả năng rollback | 10% | 4 | 4 | 2 |
| **Tổng có trọng số** | 100% | **3.50** | **4.30** | **2.75** |

*(C bị loại bởi ràng buộc kiến trúc trước khi điểm số có ý nghĩa quyết định; ma trận vẫn tính đủ
để minh bạch lý do loại không chỉ dựa trên một câu "vi phạm quy tắc".)*

### Quyết định

**Chọn Phương án B.**

- **A bị loại**: không xử lý được hết hạn/timeout — đây là một yêu cầu lõi của tính năng (FR-014,
  FR-022), không phải một edge case có thể bỏ qua. Điểm độ tin cậy 1/5 phản ánh đúng mức độ
  nghiêm trọng: tính năng sẽ "treo" mỗi khi bệnh nhân không chủ động mở lại ứng dụng.
- **C bị loại**: vi phạm Nguyên tắc II (thêm dependency runtime: client broker + có thể thêm thư
  viện worker) và ràng buộc "một lệnh `docker compose up`" (thêm tối thiểu một container/tiến
  trình). Đây là loại trừ theo ràng buộc cứng của constitution, không phải một lựa chọn trade-off
  có thể thương lượng bằng điểm số cao hơn ở các tiêu chí khác.
- **B thắng về điểm** (4.30 so với 3.50 và 2.75) vì nó là phương án duy nhất vừa xử lý đúng được
  timeout (độ tin cậy 5/5) vừa không phá ràng buộc kiến trúc, trong khi độ phức tạp tăng thêm là
  tăng thêm **có kiểm soát** — mọi phần đều là biến thể của pattern đã có trong codebase.

### Điều kiện nên chuyển sang Phương án C (ghi lại để tham khảo sau, không áp dụng cho phần việc này)

Chuyển sang C chỉ hợp lý khi **ít nhất một** điều kiện sau xảy ra, và khi đó cần sửa đổi
constitution trước (Nguyên tắc II), không được tự quyết ở mức task:

1. Ứng dụng cần chạy nhiều instance song song (horizontal scaling) — sweeper `setInterval`
   trong-tiến-trình giả định đúng một instance; nhiều instance sẽ quét trùng nhau (vô hại nhờ
   unique index, nhưng lãng phí) và không có cơ chế leader-election.
2. Số lượng đề xuất đang mở đồng thời đủ lớn (hàng nghìn) để một câu quét định kỳ đơn giản không
   còn chạy đủ nhanh trong một tick, hoặc cần độ trễ phát hiện hết hạn nhỏ hơn giây.
3. Kênh thông báo mở rộng ra ngoài ứng dụng (SMS/email/push thật) và cần retry có backoff,
   dead-letter, hoặc at-least-once delivery có đo đạc — những thứ một bảng Postgres + sweeper đơn
   giản không được thiết kế để làm tốt.
4. Dự án không còn bị ràng buộc "một lệnh `docker compose up`, không dependency mới" (tức là
   không còn là bản demo dạy học này nữa).

## 2. Các quyết định kỹ thuật nhỏ khác

- **Decision**: Tần suất quét của sweeper là 30 giây (hằng số trong code, không thêm biến môi
  trường mới).
  **Rationale**: 30s là nhỏ so với hạn phản hồi 15 phút (`OFFER_TTL_MINUTES`) nên độ trễ phát hiện
  không đáng kể cho người dùng; thêm một biến môi trường riêng cho tần suất quét là cấu hình thừa
  cho một bản demo có quy mô 12 slot mẫu.
  **Alternatives considered**: cấu hình qua env var riêng (bị bỏ vì không cần thiết ở quy mô
  này); dùng `pg` LISTEN/NOTIFY để quét ngay khi có thay đổi (bị bỏ vì thêm độ phức tạp không
  tương xứng với lợi ích ở quy mô demo).

- **Decision**: Thời điểm bắt đầu của slot (dùng cho điều kiện lead time 30 phút ở FR-009) được
  tính bằng cách ghép `slots.date` + `slots.start_time` và coi là giờ UTC, giống cách
  `current_date` đang được dùng ở các truy vấn lọc slot hiện có.
  **Rationale**: nhất quán với quy ước đã có của hệ thống (`07-phi-chuc-nang-va-cau-hinh.md` §5:
  "PostgreSQL và ứng dụng trong Docker chạy UTC"); không cần logic múi giờ mới.
  **Alternatives considered**: diễn giải theo giờ máy người dùng (bị bỏ vì backend không có khái
  niệm múi giờ người dùng — đó là xử lý riêng ở frontend cho "hôm nay", không áp dụng cho so sánh
  thời điểm chính xác).

- **Decision**: Lịch hẹn tạo ra khi bệnh nhân đồng ý một đề xuất có `type = 'in_person'` (không
  hỏi lại hình thức khám).
  **Rationale**: mở rộng trực tiếp quy tắc đã có HT-BR-06 ("mọi giá trị khác thành trực tiếp") cho
  một luồng tạo lịch hẹn mới không có input `type` từ người dùng — không phải một quy tắc mới,
  chỉ là áp dụng quy tắc cũ vào một điểm vào mới.
  **Alternatives considered**: hỏi bệnh nhân chọn hình thức khám khi đồng ý đề xuất (bị bỏ — spec
  không yêu cầu, và việc hỏi thêm sẽ làm chậm một hành động cần nhanh trong 15 phút).

- **Decision**: Offer Engine được **gọi từ route handler**, không gọi từ trong
  `appointmentService`/`slotService`.
  **Rationale**: yêu cầu của người dùng là Offer Engine "gọi SAU commit và NGOÀI transaction của
  service gọi nó" — đọc đúng nghĩa đen, phát biểu này nói về **thời điểm** gọi (sau khi service
  gốc đã commit), không bắt buộc service gốc phải là nơi thực hiện lệnh gọi đó. Đặt lệnh gọi ở
  route (sau khi `await` service gốc trả về — tức là sau commit) thỏa đúng yêu cầu này **và** giữ
  nguyên Nguyên tắc III ("Service KHÔNG được gọi service khác") — vì route gọi hai service độc lập
  theo trình tự không phải là một service gọi một service. Lệnh gọi Offer Engine được bọc
  `try/catch` riêng tại route, không bao giờ gọi `next(error)` cho lỗi của nó — đảm bảo response,
  status code và lỗi của 2 endpoint cũ (`POST /appointments/:id/cancel`, `PUT /slots/:id`) không
  đổi, giữ đúng Nguyên tắc I.
  **Alternatives considered**: gọi từ trong `appointmentService`/`slotService` theo đúng câu chữ
  (bị bỏ — vi phạm trực tiếp Nguyên tắc III, "service không gọi service", không có cách biện minh
  hợp lý khi đã có phương án khác không vi phạm gì cả).

- **Decision**: Hành động "đồng ý đề xuất" (`POST /api/offers/:id/accept`) tự thực hiện transaction
  đặt lịch của riêng nó (khóa dòng slot, kiểm tra `available`, đổi `booked`, tạo `appointments`)
  bằng cách gọi trực tiếp `slotRepository`/`appointmentRepository`, **không** gọi
  `appointmentService.bookAppointment`.
  **Rationale**: cùng lý do ở trên — `offerService` là một service, `appointmentService` là một
  service khác; gọi chéo sẽ vi phạm Nguyên tắc III. Phần logic bị lặp lại là một đoạn ngắn (khóa
  dòng, kiểm tra trạng thái, hai câu `insert`/`update`) dùng lại đúng các hàm repository đã có
  (`slotRepository.findForUpdate`, `slotRepository.updateStatus`, `appointmentRepository.create`)
  — không viết SQL mới, không tạo luật nghiệp vụ mới, chỉ lặp lại cách gọi những hàm đã tồn tại.
  Đây là đánh đổi được ghi lại rõ ràng (một ít trùng lặp code) để đổi lấy việc không vi phạm một
  nguyên tắc cấu trúc — đúng tinh thần Nguyên tắc VII/VI (không vi phạm âm thầm, có lý do rõ ràng).
  **Alternatives considered**: trích xuất logic đặt lịch dùng chung thành một hàm ở tầng
  repository mà cả hai service cùng gọi (ví dụ `appointmentRepository.bookSlotTransactionally`) —
  đây là một lựa chọn hợp lệ và **không vi phạm Nguyên tắc III** vì cả hai service vẫn chỉ gọi
  xuống repository. Phương án này được loại ở mức này không vì sai, mà vì phạm vi: nó đổi cấu trúc
  một hàm transaction đang hoạt động đúng và đã có test (`bookAppointment`), nằm ngoài yêu cầu tối
  thiểu để giao tính năng mới. Ghi lại ở đây như một tùy chọn tái cấu trúc hợp lệ cho sau này, nếu
  phần trùng lặp gây khó bảo trì về sau.

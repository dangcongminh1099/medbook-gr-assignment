# Yêu cầu chức năng — Giữ chỗ tạm thời và tự động hết hạn (Booking Reservation & Expiration)

> **Mã:** FR-RSV · **Phiên bản:** v0.1 (bản nháp để làm rõ) · **Ngày:** 2026-12-25
> **Đầu vào gốc của khách hàng (nguyên văn):** *"Booking Reservation and Expiration — Cho phép giữ chỗ tạm thời khi đặt lịch. Tự động hủy giữ chỗ và giải phóng khung giờ khi hết hạn. Xử lý các yêu cầu đặt lịch đồng thời."*
> **Phạm vi tài liệu:** chỉ **yêu cầu chức năng** (hệ thống phải làm gì, quan sát được từ bên ngoài). Bối cảnh nghiệp vụ (Business context) và bối cảnh kiến trúc (Architecture context) được phân tích ở bước sau; những chỗ phụ thuộc hai bước đó được đánh dấu **[BC]** (cần quyết định nghiệp vụ) hoặc **[AC]** (cần quyết định kiến trúc) và gom ở §11.
> **Cơ sở hiện trạng:** `boi-canh-chung/01`–`10` (mã `HT-BR-*`, `HT-GAP-*`, `HT-ENT-*`).

---

## 1. Vấn đề cần giải quyết

Hiện nay MedBook đặt lịch **một bước**: bệnh nhân bấm nút "Giữ chỗ" ⇒ hệ thống tạo ngay lịch hẹn `booked` và khóa slot (HT-BR-06). Thực tế nút này **không phải giữ chỗ** mà là đặt lịch luôn. Hệ quả:

| # | Hệ quả của mô hình hiện tại | Ai chịu |
| ---: | --- | --- |
| P1 | Bệnh nhân không có "khoảng thở" để điền thông tin (hình thức khám, lý do khám, xác nhận điều khoản) — hoặc phải điền trước khi biết slot còn hay không, hoặc slot bị người khác lấy trong lúc điền | Bệnh nhân |
| P2 | Bệnh nhân bấm thử, đặt rồi bỏ quên ⇒ slot bị chiếm bởi lịch "ma" cho đến khi staff hủy tay | Bệnh viện (mất công suất khám) |
| P3 | Không có khái niệm thời hạn: mọi trạng thái tạm (chờ xác nhận) tồn tại vô thời hạn | Staff |
| P4 | Không có chỗ để sau này tái sử dụng cho luồng **đề xuất slot từ danh sách chờ** (đề xuất cũng là một dạng giữ chỗ có hạn trả lời X phút) | Đội phát triển |

Mục tiêu: tách đặt lịch thành **hai bước — Giữ chỗ (tạm, có hạn) → Xác nhận đặt lịch (chính thức)**, có cơ chế tự động hết hạn và bảo đảm đúng đắn khi nhiều người cùng thao tác.

## 2. Thuật ngữ

| Thuật ngữ | Định nghĩa dùng trong tài liệu này |
| --- | --- |
| **Slot** | Khung giờ khám của một bác sĩ (HT-ENT-05). |
| **Giữ chỗ (Reservation / Hold)** | Quyền **độc quyền tạm thời** của một bệnh nhân trên một slot, có thời điểm hết hạn. Chưa phải lịch hẹn. |
| **Hạn giữ chỗ (TTL)** | Khoảng thời gian từ lúc giữ chỗ được tạo đến lúc hết hạn. |
| **Thời điểm hết hạn (`expiresAt`)** | Mốc thời gian tuyệt đối do **máy chủ** tính và lưu khi tạo giữ chỗ. Là nguồn sự thật duy nhất; đồng hồ trên trình duyệt chỉ để hiển thị. |
| **Chuyển đổi (Convert)** | Bệnh nhân xác nhận đặt lịch từ giữ chỗ còn hiệu lực ⇒ tạo lịch hẹn `booked` (chờ staff xác nhận như hiện nay). |
| **Giải phóng (Release)** | Giữ chỗ kết thúc mà không thành lịch hẹn ⇒ slot trở lại *còn trống*. |
| **Giữ chỗ đang hiệu lực** | Giữ chỗ ở trạng thái `ACTIVE` **và** `now < expiresAt`. Một giữ chỗ `ACTIVE` nhưng đã quá `expiresAt` được coi là **đã hết hạn về mặt nghiệp vụ** dù hệ thống chưa kịp dọn. |
| **Slot bị chặn** | Slot staff đặt `booked` không có lịch hẹn (HT-BR-16). |

## 3. Tác nhân

| Tác nhân | Vai trò trong tính năng |
| --- | --- |
| **Bệnh nhân** | Tạo, xem, gia hạn (nếu cho phép), tự hủy giữ chỗ; xác nhận đặt lịch từ giữ chỗ. |
| **Staff** | Xem các giữ chỗ đang hiệu lực; giải phóng cưỡng bức; thấy giữ chỗ khi thao tác chặn / sửa slot. *Có giữ chỗ hộ bệnh nhân (đặt qua điện thoại) hay không — **[BC] Q-03**.* |
| **Hệ thống (tác nhân thời gian)** | Tự động chuyển giữ chỗ quá hạn sang `EXPIRED` và giải phóng slot. |
| Bác sĩ | Không tham gia (không đăng nhập — HT-BR-03). |

## 4. Phạm vi

**Trong phạm vi**
- Vòng đời giữ chỗ: tạo → (gia hạn) → chuyển đổi / tự hủy / hết hạn / bị staff giải phóng.
- Tự động hết hạn và giải phóng slot, kể cả khi ứng dụng khởi động lại.
- Quy tắc đồng thời cho mọi cặp thao tác chạm cùng một slot hoặc cùng một bệnh nhân.
- Hiển thị trạng thái và đồng hồ đếm ngược cho bệnh nhân; màn hình theo dõi cho staff.
- Ghi nhận sự kiện (nhật ký) của vòng đời giữ chỗ.

**Ngoài phạm vi (của tài liệu này)**
- Danh sách chờ và đề xuất slot (chỉ yêu cầu thiết kế **có thể tái sử dụng** — FR-RSV-40).
- Thông báo email / SMS / push (hệ thống chưa có kênh thông báo — CTX-HT-01 §4).
- Thanh toán / đặt cọc khi giữ chỗ.
- Đổi lịch (dời lịch hẹn sang slot khác).
- Hết hạn của lịch hẹn `booked` khi staff không xác nhận — xem **[BC] Q-01**, có thể là phạm vi thứ hai của chữ "Expiration".

## 5. Mô hình trạng thái

### 5.1 Vòng đời giữ chỗ

```mermaid
stateDiagram-v2
    [*] --> ACTIVE : bệnh nhân giữ chỗ (slot còn trống)
    ACTIVE --> ACTIVE : gia hạn (nếu còn lượt)
    ACTIVE --> CONVERTED : bệnh nhân xác nhận đặt lịch trước expiresAt
    ACTIVE --> CANCELLED : bệnh nhân tự hủy giữ chỗ
    ACTIVE --> EXPIRED : quá expiresAt
    ACTIVE --> RELEASED : staff giải phóng / slot bị chặn, xóa, đổi giờ
    CONVERTED --> [*]
    CANCELLED --> [*]
    EXPIRED --> [*]
    RELEASED --> [*]
```

- `CONVERTED`, `CANCELLED`, `EXPIRED`, `RELEASED` là **trạng thái cuối**, không quay lại `ACTIVE`.
- Bảng chuyển trạng thái hợp lệ:

| Từ \ Sang | ACTIVE | CONVERTED | CANCELLED | EXPIRED | RELEASED |
| --- | :---: | :---: | :---: | :---: | :---: |
| (chưa có) | ✅ | ❌ | ❌ | ❌ | ❌ |
| ACTIVE | ✅ gia hạn | ✅ | ✅ | ✅ | ✅ |
| Trạng thái cuối | ❌ | ❌ | ❌ | ❌ | ❌ |

### 5.2 Trạng thái slot nhìn từ bên ngoài

Hiện slot chỉ có `available` / `booked` (HT-ENT-05). Về mặt chức năng, người dùng cần phân biệt được **4 tình trạng** (cách lưu trữ là **[AC] Q-A1**):

| Tình trạng hiển thị | Ý nghĩa | Bệnh nhân khác đặt / giữ được? | Staff chặn được? |
| --- | --- | :---: | :---: |
| Còn trống | Không có giữ chỗ hiệu lực, không lịch hẹn hoạt động, không bị chặn | ✅ | ✅ |
| **Đang được giữ** | Có đúng 1 giữ chỗ hiệu lực | ❌ | Theo FR-RSV-33 |
| Đã đặt | Có lịch hẹn `booked` / `confirmed` | ❌ | ❌ (như hiện nay) |
| Bị chặn | Staff chặn, không lịch hẹn | ❌ | — |

---

## 6. Yêu cầu chức năng

Quy ước ưu tiên: **M** = Must · **S** = Should · **C** = Could. Mỗi yêu cầu có tiêu chí chấp nhận (AC) ở §7.

### 6.1 Nhóm A — Tạo giữ chỗ

| ID | Ưu tiên | Yêu cầu |
| --- | :---: | --- |
| **FR-RSV-01** | M | Bệnh nhân đã đăng nhập chọn một slot đang **còn trống** và yêu cầu giữ chỗ. Thành công ⇒ hệ thống tạo giữ chỗ `ACTIVE` thuộc bệnh nhân đó, trả về: mã giữ chỗ, slot (bác sĩ, chuyên khoa, phòng, ngày, giờ), `expiresAt` và **thời gian còn lại tính theo máy chủ**. |
| **FR-RSV-02** | M | Một slot tại mọi thời điểm có **tối đa một** trạng thái chiếm giữ hiệu lực: *hoặc* một giữ chỗ hiệu lực, *hoặc* một lịch hẹn hoạt động, *hoặc* bị chặn. Không bao giờ có hai cái cùng lúc. |
| **FR-RSV-03** | M | `expiresAt = thời điểm tạo + TTL` (tham số `RSV_TTL`, §9). Nếu kết quả vượt quá `giờ bắt đầu slot − RSV_MIN_LEAD_TIME` thì **cắt** về mốc đó; nếu mốc đó đã qua ⇒ từ chối giữ chỗ (FR-RSV-05). |
| **FR-RSV-04** | M | Từ chối giữ chỗ nếu slot: không tồn tại (404) · đang được giữ bởi người khác (409, *"Khung giờ đang được người khác giữ, vui lòng chọn giờ khác hoặc thử lại sau ít phút"*) · đã đặt (409) · bị chặn (409). Thông báo **không** tiết lộ danh tính người đang giữ. |
| **FR-RSV-05** | M | Từ chối giữ chỗ slot đã qua hoặc quá sát giờ khám (`giờ bắt đầu − now < RSV_MIN_LEAD_TIME`) ⇒ 422 *"Khung giờ đã quá thời hạn đặt lịch"*. *(Lấp HT-GAP-04 cho luồng mới; phụ thuộc múi giờ — Q-A4.)* |
| **FR-RSV-06** | M | Mỗi bệnh nhân có tối đa `RSV_MAX_ACTIVE_PER_PATIENT` giữ chỗ hiệu lực (đề xuất mặc định **1**). Vượt ⇒ 409 *"Bạn đang giữ một khung giờ khác"*, kèm thông tin giữ chỗ hiện có để bệnh nhân chọn: tiếp tục giữ chỗ cũ hoặc hủy để giữ chỗ mới. **[BC] Q-04** |
| **FR-RSV-07** | M | **Idempotent:** bệnh nhân gửi lại yêu cầu giữ chỗ cho **chính slot mình đang giữ hiệu lực** (bấm đúp, mạng chập chờn, mở 2 tab) ⇒ trả về giữ chỗ đang có (200), **không** tạo bản mới, **không** làm mới `expiresAt`. |
| **FR-RSV-08** | S | Chống chiếm dụng: một bệnh nhân không được tạo quá `RSV_MAX_HOLDS_PER_HOUR` giữ chỗ trong 60 phút trượt (tính mọi trạng thái kết thúc trừ `CONVERTED`). Vượt ⇒ 429 *"Bạn đã giữ chỗ quá nhiều lần, vui lòng thử lại sau"*. |
| **FR-RSV-09** | S | Thời gian chờ giữ lại cùng slot: sau khi giữ chỗ của bệnh nhân A trên slot S kết thúc bằng `EXPIRED` hoặc `CANCELLED`, A không giữ lại S trong `RSV_REHOLD_COOLDOWN` (để người khác có cơ hội). Người khác giữ S ngay được. **[BC] Q-05** |
| **FR-RSV-10** | M | Chỉ vai trò bệnh nhân tạo giữ chỗ cho chính mình. Staff giữ chỗ hộ: chỉ khi Q-03 được chấp thuận; khi đó phải chỉ định bệnh nhân và ghi nhận staff thực hiện. |

### 6.2 Nhóm B — Trong thời gian giữ chỗ

| ID | Ưu tiên | Yêu cầu |
| --- | :---: | --- |
| **FR-RSV-11** | M | Bệnh nhân xem được giữ chỗ hiệu lực của mình ở mọi màn hình liên quan (thanh / thẻ nổi bật), gồm thông tin slot và **đồng hồ đếm ngược**. Đồng hồ khởi tạo từ *thời gian còn lại do máy chủ trả* (không dùng đồng hồ máy người dùng làm gốc) và được đồng bộ lại khi tải lại trang. |
| **FR-RSV-12** | M | Giữ chỗ tồn tại qua F5, đóng/mở lại tab, đăng nhập lại: khi vào lại, bệnh nhân thấy đúng giữ chỗ đang hiệu lực và thời gian còn lại. |
| **FR-RSV-13** | S | Cảnh báo sắp hết hạn: khi còn ≤ `RSV_WARNING_BEFORE` (mặc định 60 giây), giao diện nhấn mạnh trạng thái và (nếu FR-RSV-14 bật) hiện nút "Gia hạn". |
| **FR-RSV-14** | C | Gia hạn: bệnh nhân gia hạn thêm `RSV_EXTEND_BY`, tối đa `RSV_MAX_EXTENSIONS` lần (đề xuất mặc định **0** = tắt). Chỉ gia hạn được giữ chỗ còn hiệu lực; vẫn tuân thủ mốc cắt của FR-RSV-03. Hết lượt / đã hết hạn ⇒ 409. **[BC] Q-06** |
| **FR-RSV-15** | M | Bệnh nhân tự hủy giữ chỗ bất kỳ lúc nào trước khi chuyển đổi ⇒ `CANCELLED`, slot trở lại *còn trống* **ngay lập tức** (cùng một thao tác nguyên tử). Hủy giữ chỗ đã kết thúc ⇒ 409, thông báo trạng thái hiện tại. |
| **FR-RSV-16** | M | Bệnh nhân chỉ xem / gia hạn / hủy / chuyển đổi giữ chỗ **của mình**; giữ chỗ người khác ⇒ 403 (hoặc 404 để không lộ sự tồn tại — **[AC]**). Kiểm quyền ở tầng nghiệp vụ, không chỉ ở giao diện (HT-GAP-12). |

### 6.3 Nhóm C — Chuyển đổi thành lịch hẹn

| ID | Ưu tiên | Yêu cầu |
| --- | :---: | --- |
| **FR-RSV-17** | M | Bệnh nhân xác nhận đặt lịch từ giữ chỗ hiệu lực, kèm thông tin bắt buộc (hình thức khám `in_person`/`online`; các trường khác — **[BC] Q-07**). Thành công ⇒ **trong một thao tác nguyên tử**: giữ chỗ → `CONVERTED`, tạo lịch hẹn `booked` cho đúng bệnh nhân và slot đó, slot → *đã đặt*. Lịch hẹn lưu tham chiếu tới giữ chỗ gốc. |
| **FR-RSV-18** | M | Quy tắc thời điểm: chuyển đổi được chấp nhận **khi và chỉ khi** máy chủ nhận và xử lý yêu cầu lúc `now < expiresAt`. Không có thời gian ân hạn trừ khi Q-08 quyết định khác. Đến muộn ⇒ 410 *"Giữ chỗ đã hết hạn"*; nếu slot vẫn còn trống, phản hồi gợi ý "Giữ chỗ lại". |
| **FR-RSV-19** | M | Idempotent: gửi lại yêu cầu chuyển đổi cho giữ chỗ đã `CONVERTED` bởi chính bệnh nhân ⇒ trả về lịch hẹn đã tạo (200), **không** tạo lịch hẹn thứ hai. |
| **FR-RSV-20** | M | Dữ liệu không hợp lệ (vd. `type` ngoài hai giá trị) ⇒ 400 và **giữ chỗ vẫn `ACTIVE`, `expiresAt` không đổi** để bệnh nhân sửa và gửi lại. Không đổi âm thầm giá trị (tránh lặp HT-GAP-09). |
| **FR-RSV-21** | M | Sau chuyển đổi, lịch hẹn đi tiếp đúng các quy tắc hiện có: staff xác nhận (HT-BR-10), bệnh nhân / staff hủy (HT-BR-09). Hủy lịch hẹn **không** khôi phục giữ chỗ. |
| **FR-RSV-22** | M | **Bỏ đường đặt một bước** cho bệnh nhân: mọi lịch hẹn do bệnh nhân tạo phải đi qua giữ chỗ. Endpoint đặt lịch cũ hoặc bị gỡ, hoặc được giữ để tương thích nhưng bên trong thực hiện "giữ chỗ + chuyển đổi" nguyên tử — **[AC] Q-A5**. Nhãn nút "Giữ chỗ" hiện tại đổi đúng nghĩa. |
| **FR-RSV-23** | S | Kiểm trùng giờ của chính bệnh nhân khi **tạo giữ chỗ** và khi **chuyển đổi**: bệnh nhân không được giữ / đặt slot chồng giờ với lịch hẹn hoạt động khác của mình (lấp HT-GAP-03 cho luồng mới). **[BC] Q-09** |

### 6.4 Nhóm D — Tự động hết hạn và giải phóng

| ID | Ưu tiên | Yêu cầu |
| --- | :---: | --- |
| **FR-RSV-24** | M | **Hiệu lực tức thời về nghiệp vụ:** ngay khi `now ≥ expiresAt`, giữ chỗ **mất quyền** — mọi thao tác chuyển đổi / gia hạn bị từ chối, và slot được coi là *còn trống* với mọi yêu cầu giữ chỗ mới, **kể cả khi tiến trình dọn dẹp chưa chạy**. |
| **FR-RSV-25** | M | **Dọn dẹp chủ động:** hệ thống tự chuyển các giữ chỗ quá hạn sang `EXPIRED` và cập nhật slot về *còn trống* trong vòng tối đa `RSV_RELEASE_SLA` sau `expiresAt` (đề xuất 60 giây), **không cần** bất kỳ người dùng nào thao tác. Danh sách slot trống, số "giờ trống" ở tìm bác sĩ (HT-BR-13) và tổng quan phản ánh đúng sau khoảng này. *(Cơ chế: tác vụ nền, kiểm tra lười khi đọc/ghi, hay cả hai — **[AC] Q-A2**; hệ thống hiện chưa có tác vụ nền nào.)* |
| **FR-RSV-26** | M | **Bền vững khi khởi động lại:** giữ chỗ quá hạn trong lúc ứng dụng tắt phải được xử lý khi ứng dụng lên lại; giữ chỗ còn hạn tiếp tục hiệu lực với đúng `expiresAt` cũ (không reset). Seed khi khởi động **không** được ghi đè / xóa giữ chỗ của người dùng (rút kinh nghiệm HT-GAP-01, 02). |
| **FR-RSV-27** | M | **Chạy một lần:** mỗi giữ chỗ chỉ được chuyển sang `EXPIRED` một lần, kể cả khi nhiều tiến trình / nhiều lượt dọn chạy chồng nhau; dọn dẹp không bao giờ giải phóng slot đã có lịch hẹn hoạt động hoặc đang bị chặn. |
| **FR-RSV-28** | M | Khi bệnh nhân đang mở màn hình lúc giữ chỗ hết hạn: giao diện chuyển trạng thái "Đã hết hạn", vô hiệu nút xác nhận, hiện thông báo *"Giữ chỗ đã hết hạn, khung giờ đã được giải phóng"* và lựa chọn "Giữ chỗ lại" (nếu slot còn trống) / "Chọn giờ khác". |
| **FR-RSV-29** | S | Bệnh nhân xem được lịch sử giữ chỗ gần đây của mình (tối thiểu `RSV_HISTORY_DAYS` ngày) với trạng thái kết thúc và lý do (*tự hủy*, *hết hạn*, *bị giải phóng bởi nhân viên*, *đã đặt lịch*). |

### 6.5 Nhóm E — Staff

| ID | Ưu tiên | Yêu cầu |
| --- | :---: | --- |
| **FR-RSV-30** | M | Màn hình lịch làm việc của staff hiển thị tình trạng **Đang được giữ** cho slot tương ứng, kèm tên bệnh nhân, số điện thoại và thời gian còn lại. |
| **FR-RSV-31** | S | Staff xem danh sách giữ chỗ đang hiệu lực, lọc theo ngày / bác sĩ; xem được số liệu: số giữ chỗ tạo, chuyển đổi, hết hạn, tự hủy trong ngày (tỷ lệ chuyển đổi). |
| **FR-RSV-32** | M | Staff **giải phóng cưỡng bức** một giữ chỗ hiệu lực, **bắt buộc nhập lý do** ⇒ `RELEASED`, slot về *còn trống* (hoặc *bị chặn* nếu thao tác đi kèm chặn — FR-RSV-33). Bệnh nhân thấy lý do ở lần xem tiếp theo. |
| **FR-RSV-33** | M | Staff chặn / sửa giờ / (sau này) xóa một slot đang được giữ: hệ thống **cảnh báo** có giữ chỗ hiệu lực và yêu cầu staff xác nhận; xác nhận ⇒ giữ chỗ → `RELEASED` (lý do hệ thống ghi) **trong cùng thao tác nguyên tử** với thay đổi slot. Không xác nhận ⇒ không đổi gì. **[BC] Q-10** (hay ngược lại: chặn không được khi đang giữ?) |
| **FR-RSV-34** | M | Staff mở lại (`available`) slot không được phép làm mất giữ chỗ hiệu lực hoặc tạo trạng thái "trống" khi đang có giữ chỗ / lịch hẹn (mở rộng HT-BR-15, và phải nguyên tử — lấp HT-GAP-10 cho luồng chạm giữ chỗ). |

### 6.6 Nhóm F — Đồng thời (yêu cầu đặt lịch cùng lúc)

Nguyên tắc chung: **kết quả phải như thể các yêu cầu được xử lý tuần tự theo một thứ tự nào đó**; không bao giờ có lỗi hệ thống (500) do tranh chấp; người thua nhận thông báo nghiệp vụ rõ ràng.

| ID | Ưu tiên | Kịch bản tranh chấp | Kết quả bắt buộc |
| --- | :---: | --- | --- |
| **FR-RSV-35** | M | N bệnh nhân khác nhau cùng yêu cầu giữ chỗ **một slot trống** | Đúng **1** thành công (201); N−1 nhận 409 "đang được người khác giữ". Không ai nhận 500. |
| **FR-RSV-36** | M | Một bệnh nhân cùng lúc giữ chỗ **hai slot khác nhau** (2 tab) khi `RSV_MAX_ACTIVE_PER_PATIENT = 1` | Đúng 1 thành công; yêu cầu còn lại 409 (FR-RSV-06). Không bao giờ tồn tại 2 giữ chỗ hiệu lực. |
| **FR-RSV-37** | M | Chuyển đổi và hết hạn xảy ra **sát cùng thời điểm** | Chỉ một trong hai thắng, quyết định bởi FR-RSV-18 tại thời điểm máy chủ xử lý: hoặc `CONVERTED` + lịch hẹn, hoặc `EXPIRED` + slot trống. Không có trạng thái lai (lịch hẹn tồn tại trên slot trống, hoặc giữ chỗ `EXPIRED` mà có lịch hẹn). |
| **FR-RSV-38** | M | Giữ chỗ hết hạn **về nghiệp vụ** nhưng chưa dọn; bệnh nhân B yêu cầu giữ slot đó, đồng thời bệnh nhân A (chủ cũ) gửi chuyển đổi | B thành công giữ chỗ (giữ chỗ của A được chốt `EXPIRED` trong cùng thao tác); A nhận 410. |
| **FR-RSV-39** | M | Các cặp còn lại phải có kết quả xác định và được kiểm thử: hủy giữ chỗ ↔ chuyển đổi (2 tab) · staff giải phóng ↔ bệnh nhân chuyển đổi · staff chặn slot ↔ bệnh nhân giữ chỗ · gia hạn ↔ hết hạn · dọn dẹp ↔ staff mở lại slot · hai lượt dọn dẹp chạy chồng | Bên đến trước (theo thứ tự máy chủ ghi nhận) thắng; bên sau nhận 409/410 với trạng thái hiện tại của giữ chỗ / slot. Bất biến §8 luôn đúng. |

### 6.7 Nhóm G — Tái sử dụng, nhật ký, cấu hình

| ID | Ưu tiên | Yêu cầu |
| --- | :---: | --- |
| **FR-RSV-40** | S | Giữ chỗ có thuộc tính **nguồn** (`PATIENT_SELF`; sau này `WAITLIST_OFFER`, `STAFF_ON_BEHALF`) để luồng đề xuất slot từ danh sách chờ dùng lại cùng cơ chế giữ chỗ / hết hạn / đồng thời, chỉ khác TTL và hành động sau khi hết hạn (chuyển cho người kế tiếp). |
| **FR-RSV-41** | M | Ghi nhật ký mọi sự kiện vòng đời: tạo, gia hạn, chuyển đổi, tự hủy, hết hạn, giải phóng; mỗi sự kiện gồm: mã giữ chỗ, slot, bệnh nhân, **người / tác nhân thực hiện** (bệnh nhân, staff nào, hay hệ thống), thời điểm, trạng thái trước → sau, lý do. Nhật ký chỉ thêm, không sửa. |
| **FR-RSV-42** | M | Mọi tham số ở §9 đọc từ cấu hình, có giá trị mặc định, được kiểm tra hợp lệ khi khởi động (sai ⇒ báo lỗi rõ ràng, không chạy với giá trị vô nghĩa). Thay đổi TTL **không** ảnh hưởng `expiresAt` của giữ chỗ đã tạo. |
| **FR-RSV-43** | S | Có thể điều khiển thời gian trong môi trường kiểm thử (đồng hồ giả / TTL rất ngắn) để kiểm thử hết hạn mà không phải chờ thật. |

---

## 7. Tiêu chí chấp nhận (Given / When / Then)

> Giá trị ví dụ: `RSV_TTL = 10 phút`, `RSV_MAX_ACTIVE_PER_PATIENT = 1`, `RSV_MIN_LEAD_TIME = 30 phút`, `RSV_RELEASE_SLA = 60 giây`.

**AC-01 (FR-RSV-01, 03)** — *Giữ chỗ thành công*
Given slot S (09:00 ngày mai) còn trống, bệnh nhân An không giữ chỗ nào
When An giữ chỗ S lúc 10:00:00
Then nhận 201 với `expiresAt = 10:10:00` và thời gian còn lại ≈ 600 giây; S hiện *Đang được giữ* với mọi bệnh nhân khác và với staff; S không còn trong danh sách slot trống.

**AC-02 (FR-RSV-03)** — *Cắt hạn theo giờ khám*
Given slot S bắt đầu 10:35 hôm nay
When An giữ chỗ lúc 10:00
Then `expiresAt = 10:05` (= 10:35 − 30 phút), không phải 10:10.

**AC-03 (FR-RSV-05)** — *Quá sát giờ*
Given slot S bắt đầu 10:20 hôm nay
When An giữ chỗ lúc 10:00
Then 422 *"Khung giờ đã quá thời hạn đặt lịch"*; không tạo giữ chỗ.

**AC-04 (FR-RSV-07)** — *Bấm đúp*
Given An vừa giữ chỗ S lúc 10:00:00 (`expiresAt` 10:10:00)
When An gửi lại yêu cầu giữ chỗ S lúc 10:03:00
Then nhận 200, cùng mã giữ chỗ, `expiresAt` vẫn 10:10:00; tổng số giữ chỗ của An không tăng.

**AC-05 (FR-RSV-06)** — *Giới hạn một giữ chỗ*
Given An đang giữ S1 hiệu lực
When An giữ chỗ S2
Then 409 kèm thông tin S1; S2 vẫn còn trống.

**AC-06 (FR-RSV-17)** — *Chuyển đổi thành công*
Given An giữ S hiệu lực
When An xác nhận đặt lịch với `type = online` lúc 10:08
Then lịch hẹn `booked`, `online` được tạo cho An tại S; giữ chỗ `CONVERTED`; S *Đã đặt*; staff thấy lịch hẹn trong danh sách chờ xác nhận.

**AC-07 (FR-RSV-18)** — *Chuyển đổi muộn*
Given giữ chỗ của An có `expiresAt` 10:10:00
When yêu cầu chuyển đổi được máy chủ xử lý lúc 10:10:01 (kể cả khi tiến trình dọn chưa chạy)
Then 410 *"Giữ chỗ đã hết hạn"*; không có lịch hẹn nào được tạo.

**AC-08 (FR-RSV-20)** — *Dữ liệu sai không làm mất giữ chỗ*
Given An giữ S hiệu lực
When An xác nhận với `type = "weird"`
Then 400; giữ chỗ vẫn `ACTIVE`, `expiresAt` không đổi.

**AC-09 (FR-RSV-24, 25)** — *Tự động giải phóng*
Given giữ chỗ của An trên S hết hạn lúc 10:10:00, không ai thao tác gì
When đến 10:11:00
Then giữ chỗ ở `EXPIRED`; S xuất hiện lại trong danh sách slot trống; số giờ trống của bác sĩ tăng 1; nhật ký có sự kiện *EXPIRED, tác nhân: hệ thống*.

**AC-10 (FR-RSV-24)** — *Hết hạn có hiệu lực trước khi dọn*
Given giữ chỗ của An trên S hết hạn lúc 10:10:00, tiến trình dọn chưa chạy
When bệnh nhân Linh giữ chỗ S lúc 10:10:05
Then Linh nhận 201; giữ chỗ của An được chốt `EXPIRED`.

**AC-11 (FR-RSV-26)** — *Khởi động lại*
Given giữ chỗ G1 hết hạn 10:10, G2 hết hạn 10:30; ứng dụng tắt từ 10:05 đến 10:20
When ứng dụng lên lúc 10:20
Then trong `RSV_RELEASE_SLA`, G1 → `EXPIRED` và slot của G1 trống; G2 vẫn `ACTIVE` với `expiresAt` 10:30.

**AC-12 (FR-RSV-35)** — *Tranh chấp giữ chỗ*
Given slot S còn trống
When 10 bệnh nhân khác nhau gửi yêu cầu giữ chỗ S đồng thời
Then đúng 1 phản hồi 201, 9 phản hồi 409, 0 phản hồi 5xx; trong dữ liệu chỉ có 1 giữ chỗ hiệu lực trên S.

**AC-13 (FR-RSV-37)** — *Chuyển đổi ↔ hết hạn*
Given giữ chỗ G hết hạn lúc T
When yêu cầu chuyển đổi và lượt dọn dẹp chạy sát T (lặp lại ≥ 100 lần trong test)
Then mỗi lần chỉ có một trong hai kết cục hợp lệ của FR-RSV-37; bất biến §8 đúng sau mọi lần.

**AC-14 (FR-RSV-33)** — *Staff chặn slot đang được giữ*
Given An giữ S hiệu lực
When staff chọn "Chặn giờ" cho S
Then hệ thống cảnh báo *"Khung giờ đang được bệnh nhân An giữ đến 10:10. Tiếp tục sẽ hủy giữ chỗ này."*; xác nhận ⇒ S *Bị chặn*, giữ chỗ `RELEASED` với lý do; An thấy lý do ở lần xem tiếp; chuyển đổi của An sau đó nhận 410/409.

**AC-15 (FR-RSV-15)** — *Tự hủy*
Given An giữ S hiệu lực
When An hủy giữ chỗ
Then giữ chỗ `CANCELLED`; S trống **ngay** (không chờ SLA); An có thể giữ slot khác ngay.

**AC-16 (FR-RSV-22)** — *Không còn đường tắt*
Given bệnh nhân không có giữ chỗ trên S
When gọi trực tiếp API tạo lịch hẹn cho S
Then hoặc bị từ chối, hoặc được xử lý như "giữ chỗ + chuyển đổi" nguyên tử (theo Q-A5); không bao giờ tạo được lịch hẹn trên slot đang được người khác giữ.

---

## 8. Bất biến dữ liệu (phải luôn đúng, kiểm được bằng truy vấn)

Bổ sung cho I-H1 → I-H3 của CTX-HT-04 §5.

| # | Bất biến |
| ---: | --- |
| I-R1 | Mỗi slot có tối đa **một** giữ chỗ `ACTIVE`. |
| I-R2 | Slot có giữ chỗ `ACTIVE` chưa quá hạn thì **không** có lịch hẹn hoạt động và **không** bị chặn. |
| I-R3 | Mỗi bệnh nhân có tối đa `RSV_MAX_ACTIVE_PER_PATIENT` giữ chỗ `ACTIVE` chưa quá hạn. |
| I-R4 | Mỗi giữ chỗ `CONVERTED` tham chiếu tới **đúng một** lịch hẹn, cùng bệnh nhân, cùng slot; lịch hẹn đó được tạo trước `expiresAt`. |
| I-R5 | Giữ chỗ ở trạng thái cuối không bao giờ đổi trạng thái lần nữa. |
| I-R6 | Sau `expiresAt + RSV_RELEASE_SLA`, không còn giữ chỗ `ACTIVE` nào có `expiresAt` đã qua (dọn dẹp không bị bỏ sót). |
| I-R7 | Slot hiển thị *còn trống* ⇔ không giữ chỗ hiệu lực ∧ không lịch hẹn hoạt động ∧ không bị chặn. |

## 9. Tham số cấu hình

| Tham số | Mặc định đề xuất | Miền hợp lệ | Ghi chú |
| --- | --- | --- | --- |
| `RSV_TTL` | 10 phút | 2 – 30 phút | **[BC] Q-02** |
| `RSV_MIN_LEAD_TIME` | 30 phút | 0 – 24 giờ | Không giữ / đặt slot sát giờ hơn mức này |
| `RSV_MAX_ACTIVE_PER_PATIENT` | 1 | 1 – 3 | Q-04 |
| `RSV_MAX_EXTENSIONS` | 0 | 0 – 2 | 0 = tắt gia hạn (Q-06) |
| `RSV_EXTEND_BY` | 5 phút | 1 – 10 phút | Chỉ khi gia hạn bật |
| `RSV_WARNING_BEFORE` | 60 giây | 0 – 300 giây | Cảnh báo trên giao diện |
| `RSV_RELEASE_SLA` | 60 giây | 5 – 300 giây | Độ trễ tối đa của dọn dẹp chủ động |
| `RSV_MAX_HOLDS_PER_HOUR` | 5 | 1 – 50 | Chống chiếm dụng |
| `RSV_REHOLD_COOLDOWN` | 5 phút | 0 – 60 phút | 0 = tắt (Q-05) |
| `RSV_HISTORY_DAYS` | 30 ngày | 1 – 365 | Lịch sử hiển thị cho bệnh nhân |

## 10. Thông báo lỗi chuẩn (tiếng Việt, theo quy ước `{ "error": … }`)

| Mã | HTTP | Thông điệp | Khi nào |
| --- | :---: | --- | --- |
| RSV_SLOT_NOT_FOUND | 404 | Không tìm thấy khung giờ | FR-RSV-04 |
| RSV_SLOT_HELD | 409 | Khung giờ đang được người khác giữ, vui lòng chọn giờ khác hoặc thử lại sau ít phút | FR-RSV-04, 35 |
| RSV_SLOT_BOOKED | 409 | Khung giờ đã được đặt | FR-RSV-04 |
| RSV_SLOT_BLOCKED | 409 | Khung giờ hiện không nhận đặt lịch | FR-RSV-04 |
| RSV_TOO_LATE | 422 | Khung giờ đã quá thời hạn đặt lịch | FR-RSV-05 |
| RSV_LIMIT_REACHED | 409 | Bạn đang giữ một khung giờ khác | FR-RSV-06 |
| RSV_RATE_LIMITED | 429 | Bạn đã giữ chỗ quá nhiều lần, vui lòng thử lại sau | FR-RSV-08 |
| RSV_COOLDOWN | 409 | Bạn vừa giữ khung giờ này, vui lòng thử lại sau ít phút | FR-RSV-09 |
| RSV_EXPIRED | 410 | Giữ chỗ đã hết hạn | FR-RSV-18, 24 |
| RSV_NOT_ACTIVE | 409 | Giữ chỗ không còn hiệu lực (kèm trạng thái hiện tại) | FR-RSV-14, 15 |
| RSV_FORBIDDEN | 403 | Không đủ quyền | FR-RSV-16 |
| RSV_INVALID_INPUT | 400 | Dữ liệu không hợp lệ: \<trường\> | FR-RSV-20 |

Lỗi tranh chấp **không bao giờ** trả 500 hay lộ thông điệp của cơ sở dữ liệu (tránh HT-GAP-06).

---

## 11. Câu hỏi mở — chuyển sang bước phân tích tiếp theo

### 11.1 Cho Business context **[BC]**

| ID | Câu hỏi | Vì sao quan trọng | Đề xuất ban đầu |
| --- | --- | --- | --- |
| Q-01 | "Expiration" có bao gồm **lịch hẹn `booked` không được staff xác nhận** trong N giờ sẽ tự hủy không? | Đây là cách hiểu thứ hai rất phổ biến ở bệnh viện; nếu có thì là một nhóm yêu cầu riêng (thông báo, ngoại lệ ngày lễ…) | Tách thành tính năng riêng, giữ tài liệu này cho giữ chỗ |
| Q-02 | TTL bao nhiêu? Có khác nhau theo kênh (online/trực tiếp), chuyên khoa, khám dịch vụ/BHYT? | Quá ngắn ⇒ người cao tuổi không kịp; quá dài ⇒ chiếm công suất | 10 phút, một giá trị chung |
| Q-03 | Staff có giữ chỗ / đặt hộ bệnh nhân (tổng đài) không? | Hiện staff **không** được đặt lịch (HT-BR-03) | Chưa làm ở bản này |
| Q-04 | Một bệnh nhân được giữ mấy slot cùng lúc? Có trường hợp đặt cho người nhà (nhi khoa)? | Ảnh hưởng FR-RSV-06, 36 | 1 |
| Q-05 | Có cần cooldown giữ lại cùng slot? | Chống "giữ nối" vô hạn | Có, 5 phút |
| Q-06 | Có cho gia hạn không? | Đơn giản vs. linh hoạt | Không |
| Q-07 | Bước xác nhận cần thu thêm gì: lý do khám, triệu chứng, đồng ý điều khoản, BHYT? | Quyết định độ dài bước 2, ảnh hưởng TTL | Chỉ hình thức khám + lý do khám (tùy chọn) |
| Q-08 | Có thời gian ân hạn vài giây cho yêu cầu gửi trước hạn nhưng tới máy chủ sau hạn? | Công bằng vs. đơn giản | Không |
| Q-09 | Áp luật "không trùng giờ" (HT-GAP-03) ngay trong tính năng này? | Đề bài WB-2 có luật này nhưng hệ thống chưa có | Có, cho luồng mới |
| Q-10 | Staff chặn slot đang được giữ: cho phép kèm cảnh báo, hay cấm cho đến khi hết hạn? | Ưu tiên lịch bác sĩ hay trải nghiệm bệnh nhân | Cho phép + cảnh báo + lý do |
| Q-11 | Có cần thông báo cho bệnh nhân khi giữ chỗ bị staff giải phóng / sắp hết hạn ngoài màn hình (SMS…)? | Hệ thống chưa có kênh thông báo | Chỉ in-app ở bản này |
| Q-12 | Chỉ số kinh doanh cần theo dõi: tỷ lệ chuyển đổi, tỷ lệ hết hạn, thời gian trung bình tới chuyển đổi? | Đặt mục tiêu đo thành công | Có, ở FR-RSV-31 |

### 11.2 Cho Architecture context **[AC]**

| ID | Câu hỏi |
| --- | --- |
| Q-A1 | Lưu "đang được giữ" thế nào: thêm trạng thái vào `slots.status`, bảng `reservations` riêng, hay suy ra? Quan hệ với ADR-003 (`slots.status` lưu riêng, có thể lệch). |
| Q-A2 | Cơ chế hết hạn: tác vụ nền định kỳ trong tiến trình, kiểm tra lười tại mọi điểm đọc/ghi, job ở CSDL, hay kết hợp? Hệ thống hiện **không có** tác vụ nền; nhiều bản sao ứng dụng chạy cùng lúc thì sao? |
| Q-A3 | Cơ chế bảo đảm FR-RSV-02/35–39: khóa dòng, chỉ mục duy nhất từng phần, câu lệnh có điều kiện — và **thứ tự khóa** thống nhất (hiện đặt lịch khóa slot → lịch hẹn, hủy khóa lịch hẹn → slot). |
| Q-A4 | Múi giờ chuẩn cho `expiresAt` và cho phép so "giờ bắt đầu slot − now" (HT-GAP-23: DB chạy UTC, giờ slot nhập theo giờ địa phương, không kèm múi giờ). |
| Q-A5 | Số phận endpoint `POST /api/appointments` cũ và 14 test hiện có (đang đặt lịch một bước). |
| Q-A6 | Cập nhật giao diện khi trạng thái slot đổi: tải lại theo chu kỳ hay đẩy (SSE/WebSocket)? Ảnh hưởng FR-RSV-25, 28, 30. |
| Q-A7 | Nơi lưu nhật ký sự kiện (FR-RSV-41) — hệ thống chưa có audit. |
| Q-A8 | Cách điều khiển thời gian trong test (FR-RSV-43) và cô lập CSDL test (HT-GAP-14). |

---

## 12. Truy vết tới hiện trạng

| Hiện trạng | Tác động của tính năng |
| --- | --- |
| HT-BR-05, 06 (đặt lịch một bước) | **Thay đổi**: đặt lịch thành hai bước (FR-RSV-17, 22) |
| HT-BR-07, 08 (một slot một lịch, đặt đồng thời) | **Mở rộng** sang giữ chỗ (FR-RSV-02, 35–39) |
| HT-BR-09, 10 | Giữ nguyên, áp cho lịch hẹn sau chuyển đổi (FR-RSV-21) |
| HT-BR-12, 13 (danh sách & số giờ trống) | **Thay đổi**: loại slot đang được giữ (FR-RSV-25, I-R7) |
| HT-BR-15, 16 (staff sửa / chặn slot) | **Mở rộng**: tương tác với giữ chỗ (FR-RSV-33, 34) |
| HT-GAP-01, 02 (seed ghi đè) | Ràng buộc FR-RSV-26 |
| HT-GAP-03 (trùng giờ) | Có thể lấp trong FR-RSV-23 (Q-09) |
| HT-GAP-04 (đặt slot quá khứ) | Lấp cho luồng mới (FR-RSV-05) |
| HT-GAP-06, 09 (lỗi lộ DB, đổi âm thầm) | Không lặp lại (§10, FR-RSV-20) |
| HT-GAP-10 (sửa slot không giao dịch) | Mọi đường chạm giữ chỗ phải nguyên tử (FR-RSV-33, 34) |
| HT-GAP-23 (múi giờ) | Tiền đề của FR-RSV-03, 05, 18 (Q-A4) |
| Tính năng danh sách chờ (sau) | Tái sử dụng qua FR-RSV-40 |

# BA Review & AI Errors Log — `002-booking-reservation-expiration`

> **Đối tượng rà soát:** [spec.md](../../../specs/002-booking-reservation-expiration/spec.md)
> **Tham chiếu đối chiếu:** `context/boi-canh-chung/` (v0.2) · `.specify/memory/constitution.md` (v1.2.0) · `01-clarification-questions.md`
> **Vai trò rà soát:** Business Analyst (BA) — kiểm tra tính nhất quán, đầy đủ của User Story, Acceptance Criteria, Business Rules và mức độ tuân thủ Hiến pháp dự án.
> **Ngày:** 2026-12-26 · **Trạng thái:** ✅ Đã xử lý toàn bộ 8/8 mục trong `spec.md` (sau khi chốt `ERR-02`, `ERR-04`, `ERR-06` với User)

---

## Tổng quan kết quả rà soát

| Mức độ | Số lượng | Tóm tắt |
| --- | :---: | --- |
| **High** | 3 | Mâu thuẫn nội bộ sau khi chốt Q2 (`US4`), lỗ hổng ranh giới hợp đồng cũ `POST /api/appointments` với `pending offer` / `reservation`, và thiếu AC cho 4 nhóm quy tắc cốt lõi |
| **Medium** | 3 | Chưa chốt tác động lên bộ đếm số giờ trống, `Edge Cases` còn dạng câu hỏi mở dù đã chốt, và lỗ hổng điều kiện biên `<= 30 phút` ở `FR-004` |
| **Low** | 2 | Thiếu bảng truy vết *Nguồn quyết định* theo Nguyên tắc VI và thiếu trạng thái `đang có đề xuất` trong `Key Entities` / tiêu chí `SC-001` khó đo |

---

## Chi tiết các vấn đề phát hiện

### [ERR-01 · High] Mâu thuẫn nội bộ trong User Story 4 sau khi chốt Q2
- **Vị trí:** `spec.md` dòng 71 (`User Story 4 — Independent Test`) so với dòng 76 (`Acceptance Scenario 2`) và `FR-012`.
- **Mô tả lỗi:** Sau khi chốt **Q2** (cấm nhân viên chặn/sửa khung giờ đang được giữ), AI đã sửa `Acceptance Scenario 2`, `FR-011`, `FR-012` và `Key Entities`, nhưng **quên sửa dòng `Independent Test` của User Story 4**: vẫn viết *"và có thể giải phóng hoặc chặn khung giờ đó"*.
- **Tác động:** Người đọc / QA đọc phần `Independent Test` sẽ hiểu sai rằng nhân viên vẫn giải phóng cưỡng bức hoặc chặn được slot đang giữ, trái ngược hoàn toàn với `FR-012`.
- **Đề xuất sửa:** Sửa `Independent Test` của User Story 4 thành: *"Bệnh nhân giữ một khung giờ; nhân viên mở màn hình lịch làm việc thấy trạng thái đang được giữ kèm tên, SĐT bệnh nhân và thời gian còn lại, và bị từ chối kèm thông báo liên hệ bệnh nhân khi thử chặn hoặc sửa khung giờ đó."*

---

### [ERR-02 · High] Mâu thuẫn giữa `FR-014` / `Assumptions` về đường đặt 1 bước cũ (`POST /api/appointments`)
- **Vị trí:** `spec.md` dòng 106 (`FR-014`) và dòng 139–143 (`Assumptions`).
- **Mô tả lỗi:**
  - `FR-014` yêu cầu khóa khung giờ đang có `pending offer` để người ngoài không giữ chỗ đè lên.
  - `Assumptions` khẳng định giữ nguyên đường đặt 1 bước cũ (`POST /api/appointments`) để không vi phạm Nguyên tắc I.
  - Tuy nhiên, trong code hiện tại (`appointmentService.js`), `POST /api/appointments` chỉ kiểm tra `slots.status === 'available'`, mà khi có `pending offer` thì `slots.status` vẫn là `'available'`. Nếu không làm rõ, một người dùng gọi `POST /api/appointments` vẫn đặt đè lên `pending offer` hoặc đặt đè lên `reservation` đang giữ!
- **Tác động:** Gãy bất biến *"một khung giờ tối đa một trạng thái chiếm giữ"* (`FR-002`) hoặc vô tình phá test cũ nếu chặn sai cách.
- **Đề xuất sửa:** Bổ sung quy tắc rõ trong `FR-015` / `Assumptions`:
  1. Khi khung giờ đang có **giữ chỗ tạm thời hiệu lực** (`reservation`), đường đặt 1 bước cũ cũng PHẢI từ chối (409) để bảo vệ tính toàn vẹn của `FR-002`.
  2. Khi khung giờ đang có **`pending offer`**, làm rõ đường đặt 1 bước cũ có bị chặn (409) hay giữ nguyên hành vi cũ `superseded` để toàn bộ test của `001-waitlist-management` (nếu có test đặt trực tiếp đè offer) không bị gãy.

---

### [ERR-03 · High] Thiếu Acceptance Criteria (Given-When-Then) cho nhiều quy tắc quan trọng (vi phạm Nguyên tắc VIII)
- **Vị trí:** Mục `Acceptance Scenarios` của US1, US3, US4 so với `FR-003`, `FR-005`, `FR-013`, `FR-014`, `FR-015`.
- **Các luồng đang thiếu AC kiểm thử:**
  1. **Quyền sở hữu (`FR-013`):** Chưa có AC kiểm tra bệnh nhân B cố xem / hủy / xác nhận giữ chỗ của bệnh nhân A (phải bị từ chối `403`, không rò rỉ dữ liệu).
  2. **Giới hạn 1 giữ chỗ tuần tự (`FR-003`):** US3 mới có AC cho *2 tab đồng thời*, thiếu AC cho trường hợp bệnh nhân đã giữ slot S1 rồi chọn giữ slot S2 bình thường (bị từ chối và thông báo đang giữ S1).
  3. **Bảo vệ `pending offer` & Chặn trùng giờ (`FR-014`):** Chưa có AC nào kiểm tra: (a) giữ chỗ vào slot đang có `pending offer` ⇒ bị từ chối; (b) giữ chỗ vào slot trùng ngày+giờ với lịch hẹn đang hoạt động của chính bệnh nhân ⇒ bị từ chối; (c) tính độc lập với Offer Engine (hết hạn giữ chỗ không tự kích hoạt Offer Engine).
  4. **Idempotent khi xác nhận đặt lịch lần 2 (`FR-005`):** US1 mới có AC bấm đúp lúc *tạo giữ chỗ* (`AS 4`), thiếu AC khi bấm đúp hoặc gửi lại yêu cầu *xác nhận đặt lịch* cho giữ chỗ đã chuyển đổi.
  5. **Các ca từ chối cơ bản (`US1`):** Thiếu AC khi giữ khung giờ đã đặt / bị chặn / không tồn tại / sai vai trò (nhân viên cố tình gọi giữ chỗ).
- **Tác động:** Theo Nguyên tắc VIII và Gate 1/G1 của Hiến pháp, tiêu chí không có AC sẽ dễ bị bỏ sót test khi sang bước `/speckit-plan` và `/speckit-tasks`.
- **Đề xuất sửa:** Bổ sung đủ các Acceptance Scenario còn thiếu vào US1, US3, US4 (hoặc tách rõ danh sách AC có mã `RSV-AC-*` để truy vết 1-1 với test sau này).

---

### [ERR-04 · Medium] Chưa làm rõ tác động của trạng thái "Đang được giữ" lên các bộ đếm tổng quan & tìm bác sĩ
- **Vị trí:** `spec.md` dòng 27 (`US1 AS 1`), dòng 102 (`FR-010`), dòng 103 (`FR-011`).
- **Mô tả lỗi:** Hiện trạng MedBook (`HT-BR-13`, `HT-AC-13.1`, `HT-AC-13.2`) có 3 bộ đếm dùng chung: số giờ trống của mỗi bác sĩ khi tìm kiếm, tổng số giờ trống ở tổng quan bệnh nhân, và số slot trống trong ngày ở tổng quan nhân viên. `spec.md` mới nói *"khung giờ không còn hiển thị là trống đối với người khác"*, chưa nói rõ các bộ đếm này có trừ slot đang giữ (và slot đang có `pending offer`) ra không.
- **Tác động:** Dễ gây lệch số liệu giữa danh sách bác sĩ ("còn 3 giờ trống") và màn hình chọn giờ (bấm vào chỉ thấy 2 slot hoặc 0 slot).
- **Đề xuất sửa:** Quy định rõ trong `FR-010` / `FR-011`: mọi bộ đếm "giờ trống" của bác sĩ và tổng quan PHẢI loại trừ cả slot *đang được giữ* và *đang có `pending offer`*.

---

### [ERR-05 · Medium] Mục `Edge Cases` vẫn viết dưới dạng câu hỏi mở dù đã được chốt ở `Clarifications`
- **Vị trí:** `spec.md` dòng 83–87 (`Edge Cases`).
- **Mô tả lỗi:** Các gạch đầu dòng trong `Edge Cases` vẫn viết theo kiểu đặt câu hỏi (*"Xử lý ra sao khi..."*, *"Giữ lại liên tục cùng một khung giờ..."*) trước khi chạy `/speckit-clarify`, chưa được cập nhật lại thành khẳng định hành vi sau khi người dùng đã chốt xong ở Q2, Q3 và Clarify 1–5.
- **Tác động:** Gây hiểu nhầm cho đội thiết kế/dev rằng các edge case này vẫn chưa có quyết định.
- **Đề xuất sửa:** Viết lại 5 gạch đầu dòng trong `Edge Cases` thành các trường hợp biên đã có cách xử lý xác định (hoặc dẫn chiếu thẳng về `FR-004`, `FR-006`, `FR-012`, `FR-014`).

---

### [ERR-06 · Medium] Điều kiện biên `<= 30 phút` ở `FR-004` và `US2 AS 4` chưa chặt
- **Vị trí:** `spec.md` dòng 44 (`US2 AS 4`) và dòng 96 (`FR-004`).
- **Mô tả lỗi:** `FR-004` ghi *"còn cách thời điểm hiện tại ít hơn ngưỡng tối thiểu trước giờ khám (30 phút)"*. Nếu slot bắt đầu lúc `10:30:00` và bệnh nhân bấm giữ lúc `10:00:00` (đúng bằng 30 phút, tức không ít hơn 30 phút), phép cắt hạn về mốc `giờ bắt đầu - 30 phút` sẽ tạo ra một giữ chỗ có `expiresAt = 10:00:00` — tức **hết hạn ngay tại thời điểm vừa tạo (0 giây)**!
- **Tác động:** Tạo bản ghi giữ chỗ vô nghĩa (`0 giây`), gây trải nghiệm khó hiểu trên UI (vừa giữ xong hiện `00:00` hết hạn ngay).
- **Đề xuất sửa:** Sửa điều kiện từ chối thành **nhỏ hơn hoặc bằng (`<=`)** ngưỡng tối thiểu (ví dụ còn `<= 30 phút` ⇒ từ chối; chỉ cho giữ khi còn `> 30 phút`, hoặc đặt ngưỡng thời hạn hiệu lực tối thiểu còn lại sau khi cắt là lớn hơn `0 giây`).

---

### [ERR-07 · Low] Thiếu bảng truy vết *Nguồn quyết định* theo Nguyên tắc VI của Hiến pháp
- **Vị trí:** `spec.md` mục `Requirements` (`FR-001` → `FR-015`).
- **Mô tả lỗi:** `constitution.md` Nguyên tắc VI bắt buộc: *"Mọi quy tắc nghiệp vụ PHẢI có một mã ổn định, một nguồn quyết định (ai, khi nào, dựa trên gì), và một thành phần chịu trách nhiệm duy nhất."* Hiện `spec.md` đã gắn mã `RSV-BR-01` → `15`, nhưng chưa ghi nguồn quyết định của từng quy tắc (ví dụ: PO/User chốt ngày 2026-12-26 qua Q1–Q3 & Clarify 1–5; kế thừa `HT-BR-*`).
- **Tác động:** Dễ bị nhắc ở bước `/speckit-analyze` hoặc checklist Governance `G2` trước khi merge.
- **Đề xuất sửa:** Thêm một bảng tóm tắt nhỏ ở cuối `Requirements` (hoặc trong `spec.md`) ánh xạ `RSV-BR-01..15` ↔ `Nguồn quyết định` (còn *thành phần chịu trách nhiệm* sẽ điền ở `plan.md`).

---

### [ERR-08 · Low] `Key Entities` thiếu trạng thái `đang có đề xuất` của Slot & `SC-001` khó đo lường khách quan
- **Vị trí:** `spec.md` dòng 110–113 (`Key Entities`) và dòng 119 (`SC-001`).
- **Mô tả lỗi:**
  1. `Key Entities → Khung giờ khám (Slot)` mới liệt kê 4 tình trạng (`còn trống`, `đang được giữ`, `đã đặt`, `bị chặn`), thiếu tình trạng thứ 5 vừa bổ sung ở `FR-002`/`FR-014` là *đang có đề xuất danh sách chờ (`pending offer`)*.
  2. `SC-001` viết *"hoàn tất luồng giữ chỗ tạm thời và xác nhận đặt lịch thành công trong dưới 1 phút"* — con số 1 phút phụ thuộc tốc độ thao tác của bệnh nhân, không phải thuộc tính kiểm chứng được của hệ thống.
- **Đề xuất sửa:** Cập nhật đủ 5 tình trạng nhìn từ bên ngoài của `Slot` trong `Key Entities`; đổi `SC-001` thành tiêu chí đo được (ví dụ: *100% bệnh nhân thực hiện giữ chỗ và xác nhận hợp lệ trong thời hạn 5 phút đều hoàn tất thành công với đồng hồ đếm ngược hiển thị chính xác thời gian còn lại từ máy chủ*).

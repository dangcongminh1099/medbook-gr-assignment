# Feature Specification: Dynamic Appointment Rescheduling & Waiting List Management

**Feature Branch**: `feature/waiting-list-minhdc`  
**Created**: 2026-12-15  
**Status**: Draft  
**Input**: Tổng hợp từ `All-WB/WB-2/Activity 1` & `All-WB/WB-2/Activity 2`, tuân thủ `.specify/memory/constitution.md` (v1.0.0)

---

## 1. Business Context & Scope

- **Bài toán:** Khi có lịch khám bị hủy hoặc bác sĩ mở lại slot, nhân viên y tế phải rà soát danh sách chờ và gọi điện thủ công cho từng bệnh nhân, gây chậm trễ và bỏ trống slot.
- **Mục tiêu:** Tự động hóa quy trình đăng ký danh sách chờ, xếp hạng ứng viên theo ưu tiên y tế + FIFO, gửi đề xuất nhận slot kèm thời hạn phản hồi **15 phút**, và tự động chuyển tiếp khi từ chối hoặc quá hạn.
- **Ràng buộc bất biến:** Giữ nguyên 16 REST APIs cũ và 14 integration tests (`tests/api.test.js`); chỉ dùng `express` và `pg`; tuân thủ kiến trúc `route → service → repository`; chỉ có 2 vai trò đăng nhập (`patient`, `staff`) — bác sĩ là dữ liệu danh mục (`BR-12`).

---

## 2. User Stories & Acceptance Criteria

### US-01 — Bệnh nhân đăng ký vào danh sách chờ *(Priority: MVP / Must Have)*
> **Là** bệnh nhân, **Tôi muốn** đăng ký vào danh sách chờ khám khi một bác sĩ hoặc chuyên khoa đã hết slot trống, **Để** có cơ hội được hệ thống xếp lịch sớm nhất khi có người khác hủy lịch.

- **AC-01-01 (Happy Path):** **Given** bệnh nhân đã đăng nhập, Bác sĩ A vào Ngày D không còn slot `available`; **When** bệnh nhân đăng ký vào hàng chờ cho Bác sĩ A vào Ngày D; **Then** hệ thống tạo bản ghi chờ trạng thái `waiting`, mức ưu tiên mặc định `Normal`, ghi nhận `created_at`, hiển thị trong "Lịch chờ của tôi".
- **AC-01-02 (Alternative — Bất kỳ bác sĩ nào):** **Given** bệnh nhân muốn khám Chuyên khoa X vào Ngày D không chỉ định bác sĩ; **When** chọn "Đăng ký chờ bất kỳ bác sĩ nào thuộc Chuyên khoa X"; **Then** hệ thống tạo yêu cầu với `any_doctor = true`, gắn `specialization_id`, đủ điều kiện khớp với slot trống của bất kỳ bác sĩ nào trong chuyên khoa đó.
- **AC-01-03 (Conflict — Trùng lịch cá nhân):** **Given** bệnh nhân đã có lịch khám đang hoạt động (`booked` hoặc `confirmed`) vào khung giờ 09:00–09:30 Ngày D; **When** bệnh nhân đăng ký chờ cho khung giờ trùng 09:00–09:30 Ngày D; **Then** hệ thống chặn và báo lỗi tiếng Việt theo `BR-02`.
- **AC-01-04 (Exception — Slot vẫn còn trống):** **Given** Bác sĩ A vào Ngày D vẫn còn ít nhất 1 slot `available`; **When** bệnh nhân gửi yêu cầu đăng ký chờ; **Then** hệ thống từ chối và hướng dẫn đặt lịch trực tiếp.
- **AC-01-05 (Exception — Đăng ký trùng lặp):** **Given** bệnh nhân đã có yêu cầu `waiting` cho Bác sĩ A vào Ngày D; **When** gửi yêu cầu đăng ký chờ lần 2 cùng Bác sĩ A và Ngày D; **Then** hệ thống từ chối và cảnh báo đã có tên trong danh sách chờ.
- **AC-01-06 (Exception — Ngày quá khứ):** **Given** Ngày D nhỏ hơn ngày hiện tại (`preferred_date < current_date`); **When** bệnh nhân gửi yêu cầu đăng ký chờ cho Ngày D; **Then** hệ thống từ chối (HTTP `400`) và báo lỗi tiếng Việt: *"Không thể đăng ký danh sách chờ cho ngày trong quá khứ"*.

---

### US-10 & US-02 — Tự động quét hàng chờ, chọn ứng viên và gửi đề xuất *(Priority: MVP / Must Have)*
> **Là** hệ thống MedBook, **Tôi muốn** tự động quét danh sách chờ và chọn ứng viên phù hợp nhất ngay khi một slot chuyển sang `available`, **Để** gửi lời mời nhận slot kèm đồng hồ đếm ngược 15 phút.

- **AC-10-01 (Happy Path):** **Given** Bệnh nhân B (`High`) đứng đầu hàng chờ Bác sĩ A, Slot S (cách giờ khám $\ge 30$ phút) vừa chuyển sang `available`; **When** hệ thống quét hàng chờ; **Then** hệ thống dùng transaction + row-lock chuyển Slot S sang `reserved`, tạo đề xuất cho Bệnh nhân B với hạn **15 phút**, hiển thị trên Web App của Bệnh nhân B.
- **AC-10-02 (Alternative — Cùng mức ưu tiên, FIFO):** **Given** B1 (`Normal`, `08:00`) và B2 (`Normal`, `08:30`) cùng chờ Bác sĩ A; **When** Slot S khả dụng; **Then** chọn B1 trước theo FIFO (`created_at ASC`).
- **AC-10-03 (Conflict — Ứng viên top 1 bận lịch khác):** **Given** B1 đứng đầu hàng chờ nhưng đã có lịch khám khác (`booked`/`confirmed`) trùng giờ Slot S; **When** quét hàng chờ; **Then** bỏ qua B1 (`BR-WL-06`) và gửi đề xuất cho ứng viên hợp lệ kế tiếp (B2).
- **AC-10-04 (Exception — Hàng chờ rỗng):** **Given** không có bệnh nhân nào trong hàng chờ phù hợp với Slot S; **When** quét hàng chờ; **Then** giữ nguyên Slot S ở trạng thái `available`.
- **AC-10-05 (Exception — Sát giờ khám < 30 phút):** **Given** Slot S bị hủy khi còn `< 30` phút tới giờ khám; **When** hủy lịch hoàn tất; **Then** KHÔNG gửi đề xuất tự động (`BR-WL-02`), hiển thị cảnh báo khẩn cấp trên Dashboard của Staff.
- **AC-10-06 (Alternative — Ưu tiên y tế thắng FIFO):** **Given** B1 (`Normal`, `08:00`) và B2 (`High`, `09:00`) cùng chờ Bác sĩ A; **When** Slot S khả dụng; **Then** xét mức ưu tiên y tế trước FIFO (`BR-WL-03`: `High > Medium > Normal`), chọn **B2** trước.

---

### US-03 & US-11 — Phản hồi đề xuất (Đồng ý, Từ chối, Timeout) và Chuyển tiếp *(Priority: MVP / Must Have)*
> **Là** bệnh nhân nhận đề xuất, **Tôi muốn** bấm "Đồng ý" hoặc "Từ chối"; **Là** hệ thống, **Tôi muốn** tự động chuyển tiếp đề xuất nếu từ chối hoặc hết 15 phút.

- **AC-03-01 (Happy Path — Đồng ý):** **Given** Bệnh nhân B có đề xuất cho Slot S còn hạn (`> 0`); **When** bấm "Đồng ý"; **Then** trong 1 transaction + row-lock: chuyển Slot S sang `booked`, tạo appointment mới `booked`, cập nhật yêu cầu chờ thành `fulfilled`.
- **AC-03-02 (Alternative — Từ chối):** **Given** Bệnh nhân B có đề xuất cho Slot S; **When** bấm "Từ chối"; **Then** cập nhật đề xuất thành `rejected`, hủy tạm khóa Slot S, và quét danh sách chờ (**loại trừ các ứng viên đã có đề xuất `rejected` hoặc `expired` cho chính Slot S này**) để gửi đề xuất cho ứng viên kế tiếp kèm hạn 15 phút mới.
- **AC-03-03 (Timeout — Quá hạn 15 phút):** **Given** Bệnh nhân B không phản hồi sau 15 phút; **When** hệ thống kiểm tra/kích hoạt hết hạn; **Then** chuyển đề xuất thành `expired`, tăng `timeout_count` của B lên 1, và quét danh sách chờ (**loại trừ các ứng viên đã có đề xuất `rejected` hoặc `expired` cho chính Slot S này**) để chuyển đề xuất cho ứng viên kế tiếp.
- **AC-03-04 (Timeout — Quá hạn lần 2 liên tiếp):** **Given** Bệnh nhân B đã timeout 1 lần trước đó và tiếp tục timeout lần 2; **When** ghi nhận timeout lần 2; **Then** chuyển trạng thái chờ của B thành `inactive` (`BR-WL-05`).
- **AC-03-05 (Conflict / Race Condition):** **Given** Staff vừa thực hiện Manual Override gán Slot S cho ca cấp cứu đúng lúc Bệnh nhân B bấm "Đồng ý"; **When** request của B tới server; **Then** transaction + row-lock từ chối cập nhật của B với HTTP `409 Conflict` và thông báo tiếng Việt thân thiện.

---

### Các User Stories hỗ trợ & quản trị
- **US-04 (Patient — MVP):** Xem danh sách yêu cầu chờ của mình và hủy yêu cầu chờ bất cứ lúc nào.
- **US-05 (Medical Staff — MVP):** Xem danh sách chờ phân loại theo ngày, chuyên khoa, bác sĩ, mức ưu tiên.
- **US-06 (Medical Staff — MVP):** Thẩm định và thiết lập mức ưu tiên y tế (`High` / `Medium` / `Normal`) cho bệnh nhân trong danh sách chờ.
- **US-07 (Medical Staff — MVP):** Can thiệp thủ công (Manual Override) gán trực tiếp slot trống cho ca cấp cứu hoặc xử lý slot sát giờ `< 30` phút (`BR-WL-07`).
- **US-08 (Medical Staff — Should Have):** Xem lịch sử đề xuất slot và trạng thái phản hồi.
- **US-09 (Medical Staff — Should Have):** Xem/lọc danh sách bệnh nhân đã xác nhận theo từng bác sĩ kèm ghi chú điều phối để thông báo cho bác sĩ (`BR-04`, `BR-12`).

---

## 3. Business Rules Reference

- **Kế thừa 12 rule cũ:** `BR-01` → `BR-12` (đặc biệt `BR-02` chống trùng lịch, `BR-03` `one_active_appointment_per_slot`, `BR-12` chỉ `patient` & `staff` đăng nhập).
- **8 rule mới:** `BR-WL-01` (Cut-off $\ge 30$ phút), `BR-WL-02` (Cảnh báo sát giờ $< 30$ phút), `BR-WL-03` (Ranking: Priority > FIFO > Khớp chuyên khoa/bác sĩ), `BR-WL-04` (Timeout 15 phút & `reserved`), `BR-WL-05` (Chuyển tiếp & `inactive` sau 2 lần timeout), `BR-WL-06` (Chống xung đột lịch cá nhân), `BR-WL-07` (Manual Override), `BR-WL-08` (Chuyển trạng thái khi Accept).

---

## 4. Clarifications (Đã chốt)
- **Xếp hạng `any_doctor` vs đích danh bác sĩ (`BR-WL-03` & `AC-01-02`):** Chỉ xét `Priority (High > Medium > Normal) → FIFO (created_at ASC)`, không phân biệt chọn đích danh bác sĩ hay `any_doctor = true`.
- **Tên REST API endpoint cho đề xuất slot:** Thống nhất dùng `/api/offers/...` (ví dụ: `GET /api/offers/my`, `POST /api/offers/:id/accept`, `POST /api/offers/:id/reject`) để khớp với bảng `slot_offers` trong DB.

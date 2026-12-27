# Documentation Quality Checklist: `002-booking-reservation-expiration`

**Purpose**: Đánh giá chất lượng, tính đầy đủ, nhất quán và khả năng kiểm chứng của toàn bộ tài liệu đặc tả & thiết kế (`spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/reservations-api.md`, `quickstart.md`) trước khi bóc tách `/speckit-tasks` ("Unit Tests for Requirements").
**Created**: 2026-12-27
**Feature**: [spec.md](../spec.md) · [plan.md](../plan.md)

---

## Requirement Completeness (Tính đầy đủ của yêu cầu)

- [x] CHK001 Toàn bộ 4 luồng chính của tính năng (giữ chỗ & xác nhận, tự động hết hạn, xử lý đồng thời, theo dõi của nhân viên) có đầy đủ User Story và Functional Requirements tương ứng không? [Completeness, `spec.md` US1–US4, FR-001–FR-015]
- [x] CHK002 Tất cả tham số cấu hình (TTL 5 phút, lead time 30 phút, chu kỳ sweeper 30s, múi giờ `Asia/Ho_Chi_Minh`) đã được định nghĩa giá trị mặc định và khả năng cấu hình lại chưa? [Completeness, `spec.md` FR-001, FR-004; `quickstart.md` §1]
- [x] CHK003 Yêu cầu quyền sở hữu dữ liệu (bệnh nhân chỉ xem/hủy/xác nhận giữ chỗ của chính mình) và phân quyền nhân viên (chỉ xem, cấm đặt/giữ hộ, cấm chặn/sửa slot đang giữ) đã được nêu rõ chưa? [Completeness, `spec.md` FR-011–FR-013, Assumptions]
- [x] CHK004 Toàn bộ hợp đồng API mới (`/api/reservations*`, `/api/my-reservation`) và tác động lên endpoint cũ (`POST /api/appointments`, `PUT /api/slots/:id`, `POST /api/offers/:id/accept`, `GET /api/doctors*`, `GET /api/slots*`) đã có đặc tả request/response/mã lỗi tiếng Việt chưa? [Completeness, `contracts/reservations-api.md` §1–3]

## Requirement Clarity & Measurability (Tính rõ ràng & đo lường được)

- [x] CHK005 Không còn bất kỳ nhãn `[NEEDS CLARIFICATION]` hoặc `[CẦN XÁC NHẬN]` nào chưa giải quyết trong `spec.md` và `plan.md`? [Clarity, `spec.md` Clarifications; `plan.md`]
- [x] CHK006 Điều kiện biên sát giờ khám đã được định nghĩa rõ ràng (`<= 30 phút` từ chối, `> 30 phút` mới cho giữ và cắt `expiresAt` về mốc `giờ bắt đầu - 30 phút`) theo múi giờ chuẩn `UTC+7` chưa? [Clarity, `spec.md` FR-004; `research.md` §4]
- [x] CHK007 Các chỉ số thành công (`SC-001` → `SC-005`) đều đo lường được khách quan (SLA `<= 60s`, đúng 1 người thắng trong 10 request đồng thời, 0 lỗi 500, 100% test cũ đạt) và không phụ thuộc tốc độ thao tác chủ quan của người dùng? [Measurability, `spec.md` SC-001–SC-005]

## Cross-Document Consistency (Tính nhất quán giữa các tài liệu)

- [x] CHK008 Vòng đời trạng thái của `Reservation` nhất quán hoàn toàn giữa `spec.md` (`Key Entities`), `data-model.md` (`active | converted | cancelled | expired`), `contracts/reservations-api.md` và `04-architecture-blueprint.md` (không còn sót trạng thái `released` đã bỏ ở Q2)? [Consistency, `spec.md` Key Entities; `data-model.md` §2]
- [x] CHK009 Quy tắc với `pending offer` của `001-waitlist-management` (không chặn giữ chỗ trực tiếp và không trừ khỏi bộ đếm giờ trống; nếu đặt thành công trước thì offer tự chuyển `superseded`) thống nhất giữa `spec.md` (`FR-010`, `FR-014`), `data-model.md` (§3), `contracts/reservations-api.md` (§3) và `research.md` (§3)? [Consistency, `spec.md` FR-014; `data-model.md` §3]
- [x] CHK010 Mọi quy tắc nghiệp vụ `RSV-BR-01..15` đều có nguồn quyết định rõ ràng và bảng `Complexity Tracking` trong `plan.md` không có vi phạm Constitution v1.2.0? [Consistency, `spec.md` Nguồn quyết định; `plan.md` Constitution Check]

## Concurrency, Edge Cases & Recovery Coverage (Đồng thời & Trường hợp biên)

- [x] CHK011 Các kịch bản tranh chấp đồng thời cốt lõi (N bệnh nhân cùng giữ 1 slot, 1 bệnh nhân giữ 2 slot từ 2 tab, xác nhận sát ranh giới `expiresAt`, giữ mới trên slot hết hạn trước khi sweeper chạy, staff chặn/sửa slot đang giữ) đều đã có Acceptance Scenario và thiết kế khóa dòng (`slots → reservations → appointments`)? [Coverage, `spec.md` US3; `research.md` §5]
- [x] CHK012 Hành vi idempotent cho cả hai thao tác (gửi lại yêu cầu giữ đúng slot đang giữ `200`, gửi lại xác nhận cho giữ chỗ đã chuyển đổi `200`) và giữ nguyên giữ chỗ khi gửi sai `type` (`400`) đã được đặc tả nhất quán? [Edge Cases, `spec.md` US1 AS 4–6; `contracts/reservations-api.md` §1]
- [x] CHK013 Khả năng phục hồi sau khi tắt/khởi động lại hệ thống (`expires_at` lưu tuyệt đối trong DB, sweeper tự dọn khi lên lại, `seed()` không ghi đè dữ liệu người dùng) đã được quy định và kiểm tra? [Recovery, `spec.md` US2 AS 5, FR-008; `data-model.md` §3]

## Đã chốt sau rà soát (Resolved Notes)

- [x] CHK014 Đã chốt một hành vi duy nhất cho `POST /api/appointments` khi slot đang có `reservation` hiệu lực: trả `409` (`"Khung giờ đang được giữ chỗ, vui lòng xác nhận qua giữ chỗ hiện có"`) cho **mọi** trường hợp (kể cả chủ giữ chỗ, không tự chuyển đổi); giữ nguyên hành vi cũ khi không có `reservation`; đã giải trình tại `plan.md` (*Complexity Tracking*) và bổ sung 3 ca test `(a)`, `(b)`, `(c)`. [Clarity, `contracts/reservations-api.md` §3; `plan.md`]
- [x] CHK015 Đã chốt một thông báo duy nhất cho `PUT /api/slots/:id` khi slot đang có `reservation` hiệu lực (`409` `{ "error": "Khung giờ đang được bệnh nhân giữ chỗ, vui lòng liên hệ bệnh nhân hủy giữ chỗ trước hoặc chờ giữ chỗ hết hạn" }`), đồng bộ nguyên văn giữa `contracts/reservations-api.md` §3, `spec.md` (`FR-012`, `US4 Scenario 2`) và đặc tả test. [Consistency, `contracts/reservations-api.md` §3; `spec.md`]

## Notes

- **Kết quả tổng quan:** **15/15** mục đạt hoàn toàn (`[x]`), không còn điểm mở nào.
- Bộ tài liệu `002-booking-reservation-expiration` sẵn sàng cho `/speckit-tasks`.

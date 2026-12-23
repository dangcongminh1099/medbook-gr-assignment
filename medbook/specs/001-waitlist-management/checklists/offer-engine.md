# Offer Engine Requirements Quality Checklist: Quản lý linh hoạt danh sách chờ

**Purpose**: Kiểm tra CHẤT LƯỢNG yêu cầu (đầy đủ, rõ ràng, nhất quán, đo được) của luật chọn ứng viên, vòng đời offer, đồng thời, thông báo và quyền sở hữu dữ liệu — không kiểm tra code chạy đúng.
**Created**: 2026-10-09
**Feature**: [spec.md](../spec.md)
**Depth/Audience**: Standard, người rà soát trước `/speckit-implement`

## Luật chọn ứng viên

- [x] CHK001 Thứ tự xếp hạng ứng viên có được xác định đầy đủ và không ngẫu nhiên (ưu tiên → thời gian chờ → mã đăng ký) không? [Completeness, Spec §FR-007] — FR-007 nêu đủ 3 tiêu chí, không ngẫu nhiên.
- [x] CHK002 "Đúng bác sĩ cụ thể" và "chỉ theo chuyên khoa" có được định nghĩa rõ ràng khi khớp với slot không? [Clarity, Spec §FR-007] — FR-007: có chọn bác sĩ thì slot phải đúng bác sĩ đó; Clarifications 4.
- [x] CHK003 Bộ lọc loại ứng viên (trùng lịch, đã từ chối slot này, đang giữ offer khác) có được liệt kê đủ và thứ tự áp dụng không mâu thuẫn không? [Consistency, Spec §FR-008, §FR-015, §FR-017] — Là tập loại trừ độc lập với thứ hạng; FR-008/015/017 không mâu thuẫn.
- [x] CHK004 Ngưỡng "dưới 30 phút" có định nghĩa rõ mốc tính (từ lúc xét slot đến giờ bắt đầu) không? [Clarity, Spec §FR-009] — FR-009: tính từ lúc hệ thống xét slot.
- [x] CHK005 Mức ưu tiên y tế có do ai gán, mấy mức, và có trường hợp thiếu/sai giá trị được quy định không? [Completeness, Spec §FR-005] — FR-005 (3 mức, nhân viên gán); giá trị sai → 400 ở contracts/waitlist-api.md.

## Vòng đời offer

- [x] CHK006 Mọi trạng thái của offer (pending/accepted/declined/expired/không còn hiệu lực) và các chuyển trạng thái hợp lệ có được định nghĩa không? [Completeness, Spec Key Entities] — Key Entities + data-model.md §2 (state diagram).
- [x] CHK007 Thuật ngữ "không còn hiệu lực" trong spec có ánh xạ rõ ràng sang trạng thái cụ thể (expired vs superseded) không? [Ambiguity, Spec §FR-013, §FR-019] — Đã làm rõ ở FR-013: expired vs không còn hiệu lực (superseded).
- [x] CHK008 Thời hạn phản hồi 15 phút có nhất quán giữa FR-010, FR-011, FR-014 và Clarifications không? [Consistency] — 15 phút nhất quán FR-010/011/014 + Clarifications.
- [x] CHK009 Yêu cầu về thời điểm phát hiện hết hạn có được lượng hóa (độ trễ tối đa từ lúc hết hạn đến lúc chuyển người kế tiếp) không? [Measurability, Gap] — Human: tối đa 60 giây (FR-014); sweeper T032 chạy mỗi 30 giây.
- [x] CHK010 Trạng thái của lượt đăng ký chờ sau khi nhận slot (đã nhận được slot) có yêu cầu cập nhật rõ ràng không? [Completeness, Spec §FR-002] — FR-002 + data-model.md: waiting → fulfilled khi accept (task T023).
- [x] CHK011 Quy tắc không đề xuất lại đúng slot đã từ chối/hết hạn có nhất quán giữa FR-015, FR-022 và US3 Scenario 4 không? [Consistency] — FR-015/FR-022/US3-S4 nhất quán.

## Đồng thời

- [x] CHK012 Yêu cầu hai "đồng ý" đồng thời có nêu kết quả mong đợi đo được (đúng một thành công, phần còn lại báo không còn hiệu lực) không? [Measurability, Spec §FR-018] — FR-018 + US2-S5: đúng một thành công.
- [x] CHK013 Có yêu cầu cho hai lượt kích hoạt đồng thời trên cùng một slot (hủy lịch và sweeper trùng thời điểm) không? [Coverage, Gap] — Đã bổ sung vào FR-017 (một offer mở trên mỗi slot, kể cả kích hoạt đồng thời).
- [x] CHK014 Yêu cầu mỗi bệnh nhân tối đa một offer đang mở có rõ phạm vi (mọi chuyên khoa) và hành vi khi vi phạm không? [Clarity, Spec §FR-017, Assumptions] — FR-017 + Assumptions.
- [x] CHK015 Hành vi khi slot bị đổi bởi luồng khác giữa lúc gửi offer và lúc phản hồi có được quy định không? [Edge Case, Spec §FR-013] — FR-013 + Edge Case slot bị đổi.

## Thông báo

- [x] CHK016 Cơ chế "thông báo" cho bệnh nhân (polling trong ứng dụng, không email/SMS) có được nêu rõ và nhất quán giữa FR-011, FR-019 không? [Clarity, Spec §FR-011] — FR-011: polling GET /api/my-offers, không email/SMS.
- [x] CHK017 Yêu cầu "thông báo nhân viên" khi slot được lấp hoặc thử hết có xác định hình thức và nơi nhân viên nhìn thấy không? [Ambiguity, Spec §FR-020] — Đã làm rõ ở FR-020: xem trong ứng dụng, theo slot.
- [x] CHK018 Có yêu cầu về trạng thái đã đọc/chưa đọc của đề xuất, hoặc loại trừ rõ ràng nó khỏi phạm vi không? [Gap] — Human: KHÔNG làm, ngoài phạm vi (Clarifications).
- [x] CHK019 Có yêu cầu về việc nhân viên xem lịch sử từ chối/hết hạn của từng lượt đăng ký, hoặc loại trừ rõ ràng nó không? [Gap, Spec §FR-021] — Human: KHÔNG làm, ngoài phạm vi (Clarifications).

## Quyền sở hữu dữ liệu

- [x] CHK020 Yêu cầu kiểm tra quyền sở hữu khi bệnh nhân đồng ý/từ chối/rời danh sách chờ có được nêu rõ ở mức yêu cầu (không chỉ ở thiết kế) không? [Completeness, Gap] — Đã bổ sung vào FR-011 (chỉ phản hồi đề xuất của chính mình); T008, T019a, T029a.
- [x] CHK021 Vai trò được phép thêm bệnh nhân vào danh sách chờ và xem danh sách chờ (staff) có được quy định rõ không? [Completeness, Spec §FR-001, §FR-021] — FR-001 + FR-021 (staff); contracts requireRole(staff).

## Tiêu chí chấp nhận và phạm vi

- [x] CHK022 Mọi Functional Requirement có ít nhất một Acceptance Scenario hoặc Success Criterion tương ứng không? [Traceability] — Kết quả /speckit-analyze: 23 FR đều có AC/SC/task.
- [x] CHK023 Các Success Criteria có đo được mà không phụ thuộc công nghệ không (đặc biệt SC-001, SC-004)? [Measurability, Spec §SC] — SC-001..007 đo được, không nêu công nghệ.
- [x] CHK024 Có chỉ số vận hành theo thời gian (ví dụ tỉ lệ lấp slot) nằm trong hay ngoài phạm vi, và được nói rõ chưa? [Gap] — Human: đo theo tuần, không build trong phạm vi này (Clarifications).
- [x] CHK025 Yêu cầu giữ nguyên hành vi cũ (16 endpoint, 14 test) có được đo được và gắn với tiêu chí kiểm tra không? [Measurability, Spec §FR-023, §SC-005] — FR-023 + SC-005 + task T043.

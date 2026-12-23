# Spec Quality Checklist: Waiting List (`001-waiting-list`)

- [x] **Tính đầy đủ (Completeness)**: Phủ đủ 5 User Stories (`US1` → `US5`), 12 Business Rules (`BR-WL-01` → `BR-WL-12`), và các yêu cầu chức năng (`FR-001` → `FR-004`).
- [x] **Khả năng kiểm thử (Testability)**: Mọi User Story đều có *Independent Test* và *Acceptance Scenarios* dạng `GIVEN-WHEN-THEN`, kèm kịch bản đồng thời (`FOR UPDATE`, `UNIQUE INDEX`) và kiểm tra quyền sở hữu ở tầng Service.
- [x] **Không mơ hồ (No Ambiguity)**: Toàn bộ 11 câu hỏi làm rõ (`Q-01` → `Q-11`, `Q-02b`) và 3 điểm biên nghiệp vụ đều đã được chốt trong `requirement-clarification.md` và phản ánh vào `spec.md`.
- [x] **Tuân thủ Constitution**:
  - Giữ nguyên 16 endpoint & 14 test cũ (`tests/api.test.js`).
  - Không thêm dependency runtime ngoài `express` và `pg`.
  - Kiến trúc `Route → Service → Repository`, SQL thuần tham số hóa.
  - Thông báo lỗi tiếng Việt ngắn gọn, không lộ SQL/tên bảng.
  - Tuân thủ đủ 6 UI/UX Rules.
- [x] **Sẵn sàng cho bước tiếp theo**: Đủ điều kiện để chạy `/speckit.tasks`.

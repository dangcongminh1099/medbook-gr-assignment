# Test case hồi quy — chức năng cũ của MedBook

Đặc tả test case dạng bảng, suy từ spec hiện trạng: `context/boi-canh-chung/02-quy-tac-nghiep-vu.md` (HT-BR-01..16) và `03-user-story-va-tieu-chi.md` (HT-AC-*). Mỗi dòng ứng đúng **một** test tự động; cột cuối ghi `file :: tiêu đề test` (khớp từng ký tự).

| File | Phạm vi | Tầng | Số ca |
| --- | --- | --- | ---: |
| [a-auth-catalog-lists.md](./a-auth-catalog-lists.md) | Đăng nhập, phân quyền, tìm bác sĩ, slot trống, danh sách lịch (US-01, 02, 03, 05, 07, 10) | API | 63 |
| [b-booking-cancel-slots.md](./b-booking-cancel-slots.md) | Đặt, hủy, xác nhận lịch, quản lý slot, đồng thời (US-04, 06, 08, 09, 11, 12) | API | 44 |
| [c-e2e-ui.md](./c-e2e-ui.md) | Mọi AC có nguồn kiểm chứng `UI` + nút quản lý slot + múi giờ | E2E (Playwright) | 34 |
| **Tổng** | 54/54 AC · 16/16 BR | | **141** |

**Loại ca:**
- `API` / `E2E`: kiểm một luật hoặc tiêu chí có chủ ý.
- `·CHAR` (characterization): khóa hành vi **hiện có** của một khoảng trống đã biết (`HT-GAP-*` trong `08-khoang-trong.md`), chưa chắc đúng ý định. Muốn đổi phải có quyết định của Human ghi trong spec (nêu mã HT-AC/HT-BR bị đổi) → sửa test mang mã đó → `node scripts/check-traceability.js --update-manifest`, tất cả trong cùng một PR. Ví dụ đã làm: HT-GAP-24 ở bảng dưới.

**Mã TC:** `TC-<số US>-<nn>` (API), `TC-<số US>-U<nn>` (E2E), `TC-BR<xx>-<nn>` (ca chỉ phục vụ một quy tắc), `TC-SYS-<nn>` (hệ thống).

**Ma trận AC/BR ↔ test** (sinh tự động, luôn đúng với code): `npm run test:trace` → `test-results/traceability.md`.

## Điểm lệch spec phát hiện khi viết test

| Mã | Hiện tượng | Xử lý |
| --- | --- | --- |
| HT-GAP-24 | AC-05.1 / AC-07.2 nói "mới nhất trước". API đúng, nhưng **giao diện** sắp **giờ tăng dần trong cùng ngày**. | **Đã sửa** theo quyết định của Human (2026-12-16): sửa `public/js/ui.js` (`renderRail` `order: "desc"` cho danh sách lịch hẹn); 2 test `[CHARACTERIZATION]` chuyển thành test thường TC-05-U04, TC-07-U03; ghi vào `08-khoang-trong.md` |

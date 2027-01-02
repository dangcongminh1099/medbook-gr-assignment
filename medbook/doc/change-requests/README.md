# Change Request — Hồ sơ yêu cầu thay đổi

Thư mục này ghi lại các **Change Request (CR)** mà giảng viên bổ sung trong quá trình làm bài
tập lớn, kèm phân tích ảnh hưởng và các cập nhật tương ứng.

## Vì sao cần viết?

Đề bài yêu cầu: khi có yêu cầu thay đổi, nhóm phải **phân tích ảnh hưởng và cập nhật đặc tả
trước khi sửa mã nguồn**, đồng thời nộp kèm phần "Change Request — Phân tích ảnh hưởng và các
cập nhật tương ứng". Một CR được chấm theo tiêu chí *"Đáp ứng Change Request và duy trì sự nhất
quán giữa đặc tả và mã nguồn"*.

## Nguyên tắc viết

- **Trung thực về trình tự.** Ngày và mã commit lấy đúng theo lịch sử git; không viết lại để
  trông như đặc tả được sửa trước nếu thực tế không phải vậy.
- **Nêu rõ ảnh hưởng, không chỉ liệt kê việc đã làm.** Mỗi khu vực (đặc tả, dữ liệu, hợp đồng
  API, mã nguồn, giao diện, kiểm thử) phải chỉ ra file cụ thể bị tác động.
- **Không bỏ qua rủi ro.** Phần bảo toàn chức năng cũ là phần quan trọng nhất với bài tập này.

## Danh sách Change Request

| Mã | Nội dung | Bộ đặc tả | Trạng thái |
| --- | --- | --- | --- |
| *(Chưa có CR phát sinh từ giảng viên)* | | | |

## Cách thêm CR mới

1. Chép mẫu bên dưới thành file `CR-NNN-ten-ngan-gon.md` (số tăng dần).
2. Điền nội dung, giữ nguyên thứ tự mục.
3. Thêm một dòng vào bảng phía trên.

### Mẫu

```markdown
# CR-NNN: <Tiêu đề yêu cầu thay đổi>

| Trường | Giá trị |
| --- | --- |
| Mã | `CR-NNN` |
| Chức năng | |
| Bộ đặc tả | |
| Ngày tiếp nhận | |
| Trạng thái | |

## 1. Nội dung yêu cầu thay đổi (nguyên văn)
## 2. Hiện trạng trước CR
## 3. Phân tích ảnh hưởng
## 4. Quyết định làm rõ phát sinh trong khi xử lý CR
## 5. Bảo toàn chức năng cũ
## 6. Trình tự thực hiện (theo lịch sử git)
## 7. Việc còn lại
## 8. Tham chiếu
```

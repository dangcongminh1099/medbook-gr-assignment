# Test case hồi quy — Giao diện (E2E, Playwright)

Phạm vi: mọi tiêu chí có nguồn kiểm chứng `UI` — HT-AC-01.1, 01.6, 01.7, 02.4, 03.1, 03.3, 03.4, 04.1, 05.1, 05.2, 05.3, 06.5, 06.6, 07.1, 08.4, 10.1, 13.1, 13.2, 14.1, 14.2. Thêm (kiểm qua giao diện cho AC vốn kiểm bằng API): HT-AC-07.2, 11.1, 12.1, 12.2, 12.3; và múi giờ người dùng (HT-GAP-23).
Dữ liệu: seed chuẩn (`src/db/seed.js`), nạp lại trước mỗi test. "Hôm nay" là ngày theo DB (UTC); trình duyệt chạy múi giờ UTC nên "hôm nay" của giao diện trùng "hôm nay" của DB (HT-GAP-23). Riêng `timezone.spec.js` chạy múi giờ `Asia/Ho_Chi_Minh` với đồng hồ cố định để kiểm "hôm nay" theo giờ máy người dùng.
Seed hôm nay: lịch 1 của An (BS. Phạm Mạnh Hùng, 08:30, Chờ xác nhận, trực tiếp), lịch 2 của Linh (BS. Hoàng Anh Tuấn, 15:00, Đã xác nhận, online); 6 bác sĩ, 10 slot trống từ hôm nay (5 trong hôm nay, 4 ngày mai, 1 ngày kia).
Thư mục test tự động: `tests/e2e/`. Chạy: `DATABASE_URL=... npx playwright test`. Loại `E2E·CHAR` = khóa hành vi hiện tại của một khoảng trống đã biết (HT-GAP-*), không phải luật.

## HT-US-01 — Đăng nhập và giữ phiên

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện (thao tác trên giao diện) | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-01-U01 | Đăng nhập bằng email và mật khẩu | HT-AC-01.1 | HT-BR-01 | Seed; chưa đăng nhập | Mở trang; nhập Email `an@medbook.local`, Mật khẩu `demo123`; bấm "Đăng nhập" | Thông báo "Xin chào Nguyễn Minh An"; màn hình đăng nhập ẩn; khung bên hiện tên, email, nhãn "Bệnh nhân"; tiêu đề "Đặt lịch khám" | E2E | `auth.spec.js :: [HT-AC-01.1] [HT-BR-01] nhập email + mật khẩu đúng ⇒ vào ứng dụng, hiện "Xin chào <tên>"` |
| TC-01-U02 | Đăng nhập bằng chọn nhanh tài khoản | HT-AC-01.1 | HT-BR-01 | Seed; chưa đăng nhập | Chọn "Điều phối viên Mai - mai.staff@medbook.local" ở "Tài khoản có sẵn"; bấm "Đăng nhập" | Ô Email, Mật khẩu tự điền; "Xin chào Điều phối viên Mai"; nhãn "Nhân viên"; tiêu đề "Điều phối trong ngày"; có khu "Lịch làm việc" | E2E | `auth.spec.js :: [HT-AC-01.1] [HT-BR-01] chọn nhanh tài khoản có sẵn ⇒ tự điền email, đăng nhập vào màn hình nhân viên` |
| TC-01-U03 | Tải lại trang giữ phiên | HT-AC-01.6 | HT-BR-02 | Đã đăng nhập An | Tải lại trang (F5) | Vào thẳng ứng dụng, không hiện nút "Đăng nhập"; tên An, trạng thái "Đã kết nối", chỉ số "Lịch của tôi" = 1 | E2E | `auth.spec.js :: [HT-AC-01.6] [HT-BR-02] đã đăng nhập, tải lại trang ⇒ vào thẳng ứng dụng, không qua màn hình đăng nhập` |
| TC-01-U04 | Phiên đã lưu không hợp lệ | HT-AC-01.6 | HT-BR-02 | Trình duyệt lưu mã người dùng `999` (không tồn tại) | Tải lại trang | Hiện màn hình đăng nhập, ứng dụng ẩn; mã đã lưu bị xóa | E2E | `auth.spec.js :: [HT-AC-01.6] [HT-BR-02] mã người dùng đã lưu không còn hợp lệ ⇒ về màn hình đăng nhập và xóa mã đã lưu` |
| TC-01-U05 | Đăng xuất | HT-AC-01.7 | — | Đã đăng nhập An | Bấm "Đăng xuất"; tải lại trang | Về màn hình đăng nhập; mã người dùng đã lưu bị xóa; tải lại vẫn ở màn hình đăng nhập | E2E | `auth.spec.js :: [HT-AC-01.7] bấm "Đăng xuất" ⇒ xóa mã người dùng đã lưu, về màn hình đăng nhập (tải lại vẫn ở đó)` |

## HT-US-02 — Tìm bác sĩ

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện (thao tác trên giao diện) | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-02-U01 | Tìm tên không khớp ai | HT-AC-02.4 | HT-BR-13 | Đăng nhập An (thấy 6 bác sĩ) | Nhập "Không có ai tên này" vào "Tên bác sĩ"; bấm "Tìm" | Hiện "Không có bác sĩ nào khớp bộ lọc hiện tại."; không còn thẻ bác sĩ; chỉ số "Bác sĩ hiển thị" = 0, "Khung giờ trống" = 0 | E2E | `patient.spec.js :: [HT-AC-02.4] [HT-BR-13] tìm tên không khớp bác sĩ nào ⇒ hiện "Không có bác sĩ nào khớp bộ lọc hiện tại."` |

## HT-US-03 — Xem khung giờ trống

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện (thao tác trên giao diện) | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-03-U01 | Xem giờ trống của bác sĩ | HT-AC-03.1 | HT-BR-12 | Đăng nhập An; ô "Ngày khám" mặc định hôm nay | Bấm "Xem giờ" ở BS. Phạm Mạnh Hùng; sau đó xóa ô "Ngày khám" | Dòng gợi ý "BS. Phạm Mạnh Hùng · Tim mạch · Phòng A-201"; hôm nay chỉ có slot 08:00 có nút "Giữ chỗ", slot 08:30 (đã đặt) không hiện; bỏ ngày: nhóm "Hôm nay · …" rồi "Ngày mai · …", slot 08:00 rồi 09:00, mỗi slot có "Giữ chỗ" | E2E | `patient.spec.js :: [HT-AC-03.1] [HT-BR-12] bấm "Xem giờ" ⇒ thấy slot còn trống sắp theo ngày, giờ, mỗi slot có nút "Giữ chỗ"` |
| TC-03-U02 | Bác sĩ hết giờ trống sau khi đặt slot cuối | HT-AC-03.3 | HT-BR-12 | Đăng nhập An; BS. Lê Minh Quân chỉ còn 1 slot trống (14:00 hôm nay) | Xóa ô "Ngày khám"; "Xem giờ" ở BS. Lê Minh Quân; bấm "Giữ chỗ" | Hiện "Bác sĩ này không còn giờ trống cho lựa chọn hiện tại."; thẻ bác sĩ hiện "0 giờ trống" | E2E | `patient.spec.js :: [HT-AC-03.3] [HT-BR-12] bác sĩ hết giờ trống (vừa đặt slot cuối) ⇒ hiện "Bác sĩ này không còn giờ trống cho lựa chọn hiện tại."` |
| TC-03-U03 | Ngày đã chọn không có giờ trống | HT-AC-03.3 | HT-BR-12 | Đăng nhập An | Chọn "Ngày khám" = ngày mai; "Xem giờ" ở BS. Lê Minh Quân | Dòng gợi ý "BS. Lê Minh Quân · Nhi khoa · Phòng C-302"; hiện "Bác sĩ này không còn giờ trống cho lựa chọn hiện tại." | E2E | `patient.spec.js :: [HT-AC-03.3] [HT-BR-12] ngày đã chọn bác sĩ không có slot trống ⇒ hiện thông báo không còn giờ trống` |
| TC-03-U04 | Nhóm "Hôm nay" và vạch "Bây giờ" | HT-AC-03.4 | — | Thêm slot 16:00 hôm nay cho BS. Hùng; đồng hồ trình duyệt cố định 12:00 hôm nay | Đăng nhập An; "Xem giờ" ở BS. Hùng; đổi đồng hồ sang 07:15 rồi 17:45, mỗi lần bấm lại "Xem giờ" | Tiêu đề nhóm "Hôm nay · <thứ>, dd/mm"; thứ tự: 08:00 · "Bây giờ 12:00" · 16:00; lúc 07:15 vạch đứng đầu; lúc 17:45 vạch đứng cuối | E2E | `patient.spec.js :: [HT-AC-03.4] slot hôm nay nhóm dưới "Hôm nay · …", vạch "Bây giờ" chen đúng vị trí giờ hiện tại` |
| TC-03-U05 | Ô "Ngày khám" mặc định theo giờ máy người dùng (HT-GAP-23) | HT-AC-03.1 | — | Trình duyệt múi giờ Asia/Ho_Chi_Minh; đồng hồ cố định 2026-12-31 17:30 UTC (= 00:30 ngày 01/01/2027 giờ VN) | Đăng nhập An; xem ô "Ngày khám" | Ô "Ngày khám" = 2027-01-01 (ngày theo giờ VN), KHÔNG phải 2026-12-31 (ngày UTC) | E2E | `timezone.spec.js :: [HT-AC-03.1] bệnh nhân lúc 00:30 giờ VN ⇒ ô "Ngày khám" mặc định là ngày theo giờ VN, không phải ngày UTC` |

## HT-US-04 — Đặt lịch

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện (thao tác trên giao diện) | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-04-U01 | Giữ chỗ tư vấn online | HT-AC-04.1 | HT-BR-05, 06 | Đăng nhập An (Lịch của tôi = 1, Khung giờ trống = 10) | Chọn "Tư vấn online"; "Xem giờ" ở BS. Hùng; bấm "Giữ chỗ" ở slot 08:00 | Thông báo "Đã giữ chỗ, chờ nhân viên xác nhận"; slot biến khỏi danh sách (hiện thông báo hết giờ); "Lịch của tôi" có lịch 08:00 BS. Hùng · Tư vấn online · Chờ xác nhận; chỉ số Lịch của tôi = 2, Khung giờ trống = 9; thẻ BS. Hùng "1 giờ trống" | E2E | `patient.spec.js :: [HT-AC-04.1] [HT-BR-05] [HT-BR-06] giữ chỗ online ⇒ hiện "Đã giữ chỗ, chờ nhân viên xác nhận" và làm mới các danh sách` |

## HT-US-05 — Lịch của tôi

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện (thao tác trên giao diện) | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-05-U01 | Danh sách lịch của tôi đủ thông tin, mới nhất trước | HT-AC-05.1 | HT-BR-11 | An có thêm: lịch Đã xác nhận online ngày mai (BS. Hùng), lịch Đã hủy trực tiếp ngày kia (BS. Đặng Quốc Bảo) | Đăng nhập An; xem "Lịch của tôi" | Ba nhóm theo thứ tự ngày kia → "Ngày mai · …" → "Hôm nay · …"; mỗi dòng có bác sĩ, "chuyên khoa · Phòng … · hình thức", nhãn Đã hủy / Đã xác nhận / Chờ xác nhận; lịch đã hủy không có nút Hủy; không thấy lịch của Linh | E2E | `patient.spec.js :: [HT-AC-05.1] [HT-BR-11] "Lịch của tôi" hiện lịch của mình, mới nhất trước, đủ bác sĩ, chuyên khoa, phòng, hình thức, nhãn trạng thái` |
| TC-05-U04 | Hai lịch cùng một ngày: giờ muộn trước (HT-GAP-24 đã sửa) | HT-AC-05.1 | HT-BR-11 | Ngoài lịch 08:30 hôm nay của seed, An có thêm lịch Đã xác nhận online 08:00 hôm nay (slot 1); đồng hồ trình duyệt cố định 08:15 | Gọi `GET /api/my-appointments` (An); đăng nhập An; xem "Lịch của tôi" | API trả mới nhất trước: 08:30 rồi 08:00. Giao diện cùng thứ tự: một nhóm "Hôm nay · …", dòng 08:30 (Khám trực tiếp, Chờ xác nhận), vạch "Bây giờ 08:15", rồi dòng 08:00 (Tư vấn online, Đã xác nhận) | E2E | `patient.spec.js :: [HT-AC-05.1] [HT-BR-11] hai lịch cùng một ngày ⇒ giờ muộn trước như API (mới nhất trước), vạch Bây giờ đứng đúng chỗ` |
| TC-05-U02 | Bệnh nhân chưa có lịch | HT-AC-05.2 | HT-BR-11 | Seed (Phạm Thảo Nhi không có lịch) | Đăng nhập `nhi@medbook.local` | Hiện "Bạn chưa có lịch hẹn nào. Chọn một bác sĩ để bắt đầu."; chỉ số Lịch của tôi = 0 | E2E | `patient.spec.js :: [HT-AC-05.2] [HT-BR-11] bệnh nhân chưa có lịch ⇒ hiện "Bạn chưa có lịch hẹn nào. Chọn một bác sĩ để bắt đầu."` |
| TC-05-U03 | Chỉ số không tính lịch đã hủy | HT-AC-05.3 | — | Đăng nhập An (chỉ số = 1) | Giữ chỗ slot 09:30 của BS. Vũ Ngọc Hà; bấm "Hủy" ở lịch của BS. Hùng | Sau khi đặt: chỉ số = 2; sau khi hủy: danh sách vẫn 2 dòng (1 dòng "Đã hủy") nhưng chỉ số = 1 | E2E | `patient.spec.js :: [HT-AC-05.3] chỉ số "Lịch của tôi" không tính lịch đã hủy` |

## HT-US-06 — Hủy lịch của tôi

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện (thao tác trên giao diện) | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-06-U01 | Lịch đã hủy không còn nút Hủy | HT-AC-06.5 | HT-BR-09 | Đăng nhập An; lịch 1 Chờ xác nhận, có nút Hủy | Bấm "Hủy" ở lịch BS. Hùng | Thông báo "Đã hủy lịch hẹn"; nhãn "Đã hủy"; dòng đó không còn nút Hủy; thẻ BS. Hùng tăng lên "3 giờ trống" | E2E | `patient.spec.js :: [HT-AC-06.5] [HT-BR-09] hủy lịch ⇒ nhãn "Đã hủy", lịch đó không còn nút Hủy` |
| TC-06-U02 | Bệnh nhân hủy lịch đã xác nhận (HT-GAP-19) | HT-AC-06.6 | HT-BR-09 | Lịch 1 của An ở trạng thái Đã xác nhận | Đăng nhập An; bấm "Hủy" ở lịch "Đã xác nhận" | Có nút Hủy trên lịch đã xác nhận; hủy thành công, nhãn "Đã hủy", hết nút Hủy | E2E·CHAR | `patient.spec.js :: [HT-AC-06.6] [HT-BR-09] [CHARACTERIZATION] bệnh nhân vẫn thấy nút Hủy và hủy được lịch đã xác nhận` |

## HT-US-07 / 08 — Nhân viên xem và xác nhận lịch hẹn

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện (thao tác trên giao diện) | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-07-U01 | Lịch hẹn hôm nay đủ thông tin | HT-AC-07.1 | HT-BR-11 | Seed | Đăng nhập Mai; xem cột "Lịch hẹn" | Ô ngày = hôm nay; nhóm "Hôm nay · …"; 2 dòng: "Nguyễn Minh An · BS. Phạm Mạnh Hùng" 08:30, 0901 000 001, Phòng A-201 · Khám trực tiếp, Chờ xác nhận; "Trần Hà Linh · BS. Hoàng Anh Tuấn" 15:00, 0901 000 002, Phòng A-204 · Tư vấn online, Đã xác nhận | E2E | `staff.spec.js :: [HT-AC-07.1] [HT-BR-11] mặc định hôm nay: thấy lịch của mọi bệnh nhân kèm tên, SĐT, bác sĩ, phòng, hình thức, trạng thái` |
| TC-07-U02 | Đổi ngày xem lịch hẹn | HT-AC-07.1 | HT-BR-11 | Nam có lịch ngày mai với BS. Nguyễn Thu Mai | Đăng nhập Mai; đổi ngày sang ngày mai; rồi sang ngày kia | Ngày mai: chỉ 1 dòng "Đỗ Hoàng Nam · BS. Nguyễn Thu Mai", 0901 000 005, không có lịch của An; ngày kia: "Không có lịch hẹn nào trong ngày đã chọn." | E2E | `staff.spec.js :: [HT-AC-07.1] [HT-BR-11] đổi ngày ⇒ chỉ thấy lịch của ngày đó; ngày không có lịch ⇒ hiện thông báo rỗng` |
| TC-07-U03 | Bỏ ngày: mọi lịch mới nhất trước, kể cả trong cùng ngày (HT-GAP-24 đã sửa) | HT-AC-07.2 | HT-BR-11 | Nam có lịch 10:30 ngày mai với BS. Nguyễn Thu Mai (ngoài 2 lịch hôm nay của seed) | Gọi `GET /api/appointments` (Mai, không lọc ngày); đăng nhập Mai; xóa ô ngày | API trả mới nhất trước: ngày mai 10:30, hôm nay 15:00, hôm nay 08:30. Giao diện cùng thứ tự: nhóm "Ngày mai · …" rồi "Hôm nay · …"; giờ hiện 10:30, 15:00 (Linh), 08:30 (An) | E2E | `staff.spec.js :: [HT-AC-07.2] [HT-BR-11] bỏ ngày ⇒ mọi lịch mới nhất trước: ngày mai trước hôm nay, trong cùng ngày giờ muộn trước (như API)` |
| TC-07-U04 | Ô ngày mặc định theo giờ máy người dùng (HT-GAP-23) | HT-AC-07.1 | — | Trình duyệt múi giờ Asia/Ho_Chi_Minh; đồng hồ cố định 2026-12-31 17:30 UTC (= 00:30 ngày 01/01/2027 giờ VN) | Đăng nhập Mai; xem ô ngày của "Lịch hẹn" và ô "Ngày" của form "Thêm khung giờ" | Cả hai ô = 2027-01-01 (ngày theo giờ VN), KHÔNG phải 2026-12-31 (ngày UTC) | E2E | `timezone.spec.js :: [HT-AC-07.1] nhân viên lúc 00:30 giờ VN ⇒ ô ngày lịch hẹn và ô ngày "Thêm khung giờ" mặc định là ngày theo giờ VN, không phải ngày UTC` |
| TC-08-U01 | Lịch đã xác nhận không có nút Xác nhận | HT-AC-08.4 | HT-BR-10 | Seed | Đăng nhập Mai; bấm "Xác nhận" ở lịch của An | Trước: lịch của Linh (Đã xác nhận) không có "Xác nhận", vẫn có "Hủy"; lịch của An có "Xác nhận". Sau: thông báo "Đã xác nhận lịch hẹn"; lịch An "Đã xác nhận", mất nút "Xác nhận", còn "Hủy" | E2E | `staff.spec.js :: [HT-AC-08.4] [HT-BR-10] lịch đã xác nhận không có nút Xác nhận; xác nhận lịch đang chờ ⇒ nút biến mất` |

## HT-US-10 — Lịch làm việc

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện (thao tác trên giao diện) | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-10-U01 | Slot của mọi bác sĩ trong ngày | HT-AC-10.1 | HT-BR-03 | Seed | Đăng nhập Mai; xem cột "Lịch làm việc" | Nhóm "Hôm nay · …"; 7 slot của cả 6 bác sĩ, 5 "Còn trống" + 2 "Đã đặt"; sắp theo giờ: 08:00 Còn trống có "Chặn giờ", 08:30 Đã đặt có "Mở lại" | E2E | `staff.spec.js :: [HT-AC-10.1] [HT-BR-03] nhân viên thấy slot của mọi bác sĩ trong ngày, cả trống lẫn đã đặt` |
| TC-10-U02 | Lọc ngày, bỏ ngày, không thấy slot quá khứ | HT-AC-10.1 | HT-BR-03 | Thêm 1 slot 07:00 hôm qua | Đăng nhập Mai; chọn ngày mai; rồi xóa ô ngày | Ngày mai: 4 slot, chỉ số Khung giờ trống = 4; bỏ ngày: nhóm Hôm nay → Ngày mai → ngày kia, tổng 12 slot; không có nhóm "Hôm qua", không có slot 07:00 | E2E | `staff.spec.js :: [HT-AC-10.1] [HT-BR-03] lọc theo ngày; bỏ ngày ⇒ thấy mọi slot từ hôm nay, không thấy slot quá khứ` |
| TC-10-U03 | Bệnh nhân không thấy khu vực nhân viên | — | HT-BR-03 | Seed | Đăng nhập An | Không thấy "Lịch làm việc", nút "Thêm khung giờ", nút "Xác nhận" | E2E | `staff.spec.js :: [HT-BR-03] bệnh nhân không thấy khu vực lịch hẹn / lịch làm việc của nhân viên` |

## HT-US-11 / 12 — Thêm khung giờ, chặn giờ / mở lại

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện (thao tác trên giao diện) | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-11-U01 | Thêm khung giờ bằng form | HT-AC-11.1 | HT-BR-14 | Seed; đăng nhập Mai (7 slot hôm nay, Khung giờ trống = 5) | Ở form "Thêm khung giờ": chọn "BS. Nguyễn Thu Mai · Da liễu", Ngày = hôm nay, Bắt đầu 11:00, Kết thúc 11:30; bấm "Thêm khung giờ" | Thông báo "Đã thêm khung giờ"; 8 slot, dòng thứ 5 (giữa 10:00 và 14:00) là 11:00–11:30 BS. Nguyễn Thu Mai · Phòng B-105 · Da liễu, "Còn trống", có nút "Chặn giờ"; Khung giờ trống = 6; DB có đúng 1 slot bác sĩ 2, hôm nay, 11:00–11:30, còn trống | E2E | `staff.spec.js :: [HT-AC-11.1] [HT-BR-14] điền bác sĩ, ngày, giờ rồi bấm "Thêm khung giờ" ⇒ dòng mới đúng giờ, còn trống, có trong DB` |
| TC-12-U01 | Chặn giờ rồi mở lại | HT-AC-12.1, 12.3 | HT-BR-15, 16 | Seed; đăng nhập Mai; slot 1 (BS. Phạm Mạnh Hùng 08:00 hôm nay) còn trống, Khung giờ trống = 5 | Bấm "Chặn giờ" ở slot 08:00; rồi bấm "Mở lại" ở chính dòng đó | Sau chặn: thông báo "Đã chặn khung giờ"; dòng "Đã đặt", có "Mở lại", hết "Chặn giờ"; Khung giờ trống = 4; DB slot 1 đã đặt, không có lịch hẹn. Sau mở lại: thông báo "Đã mở lại khung giờ"; dòng "Còn trống", nút "Chặn giờ" hiện lại; Khung giờ trống = 5; DB slot 1 còn trống, không có lịch hẹn | E2E | `staff.spec.js :: [HT-AC-12.1] [HT-AC-12.3] [HT-BR-15] [HT-BR-16] bấm "Chặn giờ" ⇒ slot đã đặt (không có lịch hẹn); bấm "Mở lại" ⇒ slot còn trống lại` |
| TC-12-U02 | Mở lại slot đang có lịch hẹn bị từ chối | HT-AC-12.2 | HT-BR-15 | Seed; đăng nhập Mai; slot 2 (BS. Phạm Mạnh Hùng 08:30 hôm nay) đang giữ lịch 1 của An | Bấm "Mở lại" ở slot 08:30 | Thông báo "Không thể mở lại khung giờ đang có lịch hẹn"; dòng vẫn "Đã đặt", còn nút "Mở lại"; Khung giờ trống vẫn 5; DB slot 2 vẫn đã đặt, lịch 1 vẫn chờ xác nhận | E2E | `staff.spec.js :: [HT-AC-12.2] [HT-BR-15] bấm "Mở lại" ở slot đang có lịch hẹn ⇒ báo "Không thể mở lại khung giờ đang có lịch hẹn", slot vẫn đã đặt` |

## HT-US-13 — Chỉ số tổng quan

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện (thao tác trên giao diện) | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-13-U01 | Tổng quan bệnh nhân theo bộ lọc | HT-AC-13.1 | — | An có thêm 1 lịch Đã hủy (ngày kia) | Đăng nhập An; chọn chuyên khoa "Tim mạch"; gõ "hùng" vào "Tên bác sĩ", Enter | Ban đầu: Bác sĩ hiển thị 6 · Lịch của tôi 1 (danh sách 2 dòng) · Khung giờ trống 10; Tim mạch: 2 · 1 · 3; Tim mạch + "hùng": 1 bác sĩ, 2 giờ trống | E2E | `patient.spec.js :: [HT-AC-13.1] tổng quan bệnh nhân: số bác sĩ và giờ trống theo bộ lọc, số lịch của tôi không tính lịch đã hủy` |
| TC-13-U02 | Tổng quan nhân viên tính cả lịch đã hủy | HT-AC-13.2 | — | Seed | Đăng nhập Mai; bấm "Hủy" ở lịch của An; đổi ngày sang ngày mai | Ban đầu: Lịch trong ngày 2 · Khung giờ trống 5 · Bác sĩ 6; sau hủy: lịch An "Đã hủy" không còn nút, Lịch trong ngày VẪN 2, Khung giờ trống 6; ngày mai: 0 · 4 · 6 | E2E | `staff.spec.js :: [HT-AC-13.2] tổng quan nhân viên: lịch trong ngày tính cả lịch đã hủy, giờ trống trong ngày, số bác sĩ` |

## HT-US-14 — Giao diện sáng / tối

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện (thao tác trên giao diện) | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-14-U01 | Mặc định sáng dù máy đặt chế độ tối | HT-AC-14.1 | — | Trình duyệt mới, hệ điều hành ở chế độ tối | Mở trang; đăng nhập An | Nền sáng (#eef1f5) ở cả màn hình đăng nhập và ứng dụng; nút "Giao diện tối" chưa bật; chưa lưu lựa chọn | E2E | `theme.spec.js :: [HT-AC-14.1] lần đầu vào là giao diện sáng dù máy đặt chế độ tối` |
| TC-14-U02 | Chuyển sang tối và nhớ lựa chọn | HT-AC-14.2 | — | Đăng nhập An, giao diện sáng | Bấm "Giao diện tối"; tải lại trang | Nền tối (#080d13); nhãn nút đổi thành "Giao diện sáng" (đang bật); lựa chọn "dark" lưu trong trình duyệt; tải lại vẫn tối | E2E | `theme.spec.js :: [HT-AC-14.2] bấm "Giao diện tối" ⇒ chuyển tối, lưu trong trình duyệt, nhãn nút đổi; tải lại vẫn tối` |
| TC-14-U03 | Chuyển lại sáng | HT-AC-14.2 | — | Đăng nhập Mai | Bấm "Giao diện tối" rồi "Giao diện sáng"; tải lại trang | Nền sáng; nút "Giao diện tối" tắt; lựa chọn "light" được lưu; tải lại vẫn sáng | E2E | `theme.spec.js :: [HT-AC-14.2] bấm lần nữa ⇒ trở lại giao diện sáng và lưu lựa chọn sáng` |

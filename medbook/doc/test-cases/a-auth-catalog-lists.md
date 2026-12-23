# Test case hồi quy — Đăng nhập, phân quyền, danh mục, danh sách

Phạm vi: HT-US-01, 02, 03, 05, 07, 10 (hành vi API) · HT-BR-01, 02, 03, 04, 11, 12, 13.
Dữ liệu: seed chuẩn (`src/db/seed.js`), nạp lại trước mỗi test. "Hôm nay" là ngày theo DB (UTC).
Thư mục test tự động: `tests/regression/`. Slot ở ngày quá khứ và bác sĩ chưa có slot được dựng thẳng bằng SQL (API không tạo được, hoặc chỉ tạo được nhờ lỗ hổng HT-GAP-05). Loại `API·CHAR` = khóa hành vi hiện tại của một khoảng trống đã biết (HT-GAP-*), không phải luật.

## HT-US-01 — Đăng nhập, header người dùng, không lộ mật khẩu

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-01-01 | Đăng nhập đúng | HT-AC-01.1 | HT-BR-01, 04 | Seed | POST `/api/demo-login` `{email: an@medbook.local, password: demo123}` | 200; `data` chỉ có `user` = `{id 1, name, email, role patient, patientId 1}`; không có chữ password/demo123 trong phản hồi | API | `auth-rbac.test.js :: [HT-AC-01.1] [HT-BR-01] [HT-BR-04] đăng nhập an@medbook.local / demo123 ⇒ 200, đúng người dùng, không có mật khẩu` |
| TC-01-02 | Email viết hoa | HT-AC-01.2 | HT-BR-01 | Seed | Đăng nhập `AN@medbook.local` / demo123 | 200, người dùng An | API | `auth-rbac.test.js :: [HT-AC-01.2] [HT-BR-01] email viết hoa AN@medbook.local vẫn đăng nhập được` |
| TC-01-03 | Email có khoảng trắng, viết hoa toàn bộ | HT-AC-01.2 | HT-BR-01 | Seed | Đăng nhập `"   LINH@MEDBOOK.LOCAL  "` / demo123 | 200, người dùng Linh | API | `auth-rbac.test.js :: [HT-AC-01.2] [HT-BR-01] email có khoảng trắng hai đầu và viết hoa toàn bộ vẫn đăng nhập được` |
| TC-01-04 | Staff đăng nhập | — | HT-BR-01, 04 | Seed | Đăng nhập `mai.staff@medbook.local` / demo123 | 200; role `staff`, `patientId` null; không lộ mật khẩu | API | `auth-rbac.test.js :: [HT-BR-01] [HT-BR-04] staff đăng nhập ⇒ vai trò staff, patientId null` |
| TC-01-05 | Sai mật khẩu | HT-AC-01.3 | HT-BR-01 | Seed | Đăng nhập An với mật khẩu sai | 401 `Sai email hoặc mật khẩu demo` | API | `auth-rbac.test.js :: [HT-AC-01.3] [HT-BR-01] sai mật khẩu ⇒ 401 Sai email hoặc mật khẩu demo` |
| TC-01-06 | Mật khẩu phân biệt hoa thường | HT-AC-01.3 | HT-BR-01 | Seed | Đăng nhập An với `DEMO123` | 401 `Sai email hoặc mật khẩu demo` | API | `auth-rbac.test.js :: [HT-AC-01.3] [HT-BR-01] mật khẩu phân biệt hoa thường: DEMO123 ⇒ 401` |
| TC-01-07 | Email không tồn tại | HT-AC-01.3 | HT-BR-01 | Seed | Đăng nhập `khong-co@medbook.local` / demo123 | 401, cùng thông báo như sai mật khẩu | API | `auth-rbac.test.js :: [HT-AC-01.3] [HT-BR-01] email không tồn tại ⇒ 401 cùng thông báo, không tiết lộ email có tồn tại hay không` |
| TC-01-08 | Chỉ gửi userId | HT-AC-01.4 | HT-BR-01 | Seed | Đăng nhập với body `{userId: 1}` | 400 `Vui lòng nhập email và mật khẩu` | API | `auth-rbac.test.js :: [HT-AC-01.4] [HT-BR-01] chỉ gửi userId, không có email và mật khẩu ⇒ 400 Vui lòng nhập email và mật khẩu` |
| TC-01-09 | Thiếu email hoặc mật khẩu | HT-AC-01.4 | HT-BR-01 | Seed | Đăng nhập với: body rỗng; chỉ email; chỉ mật khẩu; email toàn khoảng trắng; mật khẩu rỗng; userId + mật khẩu | Mọi trường hợp 400 `Vui lòng nhập email và mật khẩu` | API | `auth-rbac.test.js :: [HT-AC-01.4] [HT-BR-01] thiếu email hoặc thiếu mật khẩu ⇒ 400 Vui lòng nhập email và mật khẩu` |
| TC-01-10 | Thiếu header | HT-AC-01.5 | HT-BR-02 | Seed | GET `/api/me` không có `X-Demo-User-Id` | 401 `Thiếu tài khoản demo` | API | `auth-rbac.test.js :: [HT-AC-01.5] [HT-BR-02] GET /api/me không có header ⇒ 401 Thiếu tài khoản demo` |
| TC-01-11 | Header không phải số | — | HT-BR-02 | Seed | GET `/api/me` với header `abc` | 401 `Tài khoản demo không hợp lệ` | API | `auth-rbac.test.js :: [HT-BR-02] header không đọc ra số (abc) ⇒ 401 Tài khoản demo không hợp lệ` |
| TC-01-12 | Header trỏ tới người dùng không có | — | HT-BR-02 | Seed | GET `/api/me` với header `999` | 401 `Không tìm thấy tài khoản demo` | API | `auth-rbac.test.js :: [HT-BR-02] header là số nhưng không có người dùng (999) ⇒ 401 Không tìm thấy tài khoản demo` |
| TC-01-13 | Header `1abc` (HT-GAP-11) | — | HT-BR-02 | Seed | GET `/api/me` với header `1abc` | 200, người dùng An (parseInt) | API·CHAR | `auth-rbac.test.js :: [HT-BR-02] [CHARACTERIZATION] header 1abc được đọc thành người dùng 1` |
| TC-01-14 | Header gắn đúng người dùng | — | HT-BR-02, 04 | Seed | GET `/api/me` với header 1 (An), rồi 2 (Mai) | 200; `data` đúng từng người dùng, đủ 5 khóa | API | `auth-rbac.test.js :: [HT-BR-02] [HT-BR-04] /api/me gắn đúng người dùng theo header cho cả patient và staff` |
| TC-01-15 | Mọi endpoint cần đăng nhập | — | HT-BR-02 | Seed | Gọi 13 endpoint được bảo vệ (đọc và ghi) không có header | Đều 401 `Thiếu tài khoản demo`; bảng slots và appointments không đổi | API | `auth-rbac.test.js :: [HT-BR-02] mọi endpoint cần đăng nhập đều trả 401 Thiếu tài khoản demo khi không có header, không đổi dữ liệu` |
| TC-01-16 | Danh sách tài khoản demo | — | HT-BR-04 | Seed | GET `/api/demo-users` | 200; đúng 8 tài khoản id 1–8; mỗi tài khoản chỉ có `id, name, email, role, patientId`; không lộ mật khẩu | API | `auth-rbac.test.js :: [HT-BR-04] /api/demo-users ⇒ đủ 8 tài khoản, mỗi tài khoản chỉ có id, name, email, role, patientId` |
| TC-01-17 | Thứ tự tài khoản demo (hợp đồng HT-API-02, không thuộc luật nghiệp vụ) | — | — | Seed | GET `/api/demo-users` | 5 patient trước, 3 staff sau; trong mỗi vai trò tên sắp theo collation của DB | API | `auth-rbac.test.js :: [HT-API-02] /api/demo-users sắp theo vai trò rồi tên` |
| TC-01-18 | `/api/me` không lộ mật khẩu | — | HT-BR-04 | Seed | GET `/api/me` lần lượt với cả 8 tài khoản | 200; đúng 5 khóa; không có password/demo123 | API | `auth-rbac.test.js :: [HT-BR-04] /api/me không bao giờ trả mật khẩu, với cả 8 tài khoản` |

## HT-BR-03 — Ma trận phân quyền

Hai ô còn lại của ma trận: patient gọi GET `/api/appointments` (TC-07-04) và GET `/api/slots` (TC-10-04). Hủy lịch thuộc bộ cancel-confirm.

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-BR03-01 | Patient xác nhận lịch | — | HT-BR-03 | Lịch 1 đang `booked` | An POST `/api/appointments/1/confirm` | 403 `Không đủ quyền`; lịch 1 vẫn `booked` | API | `auth-rbac.test.js :: [HT-BR-03] patient xác nhận lịch ⇒ 403 Không đủ quyền, lịch vẫn chờ xác nhận` |
| TC-BR03-02 | Patient thêm slot | — | HT-BR-03 | Seed (12 slot) | An POST `/api/slots` với body hợp lệ | 403 `Không đủ quyền`; số slot không đổi | API | `auth-rbac.test.js :: [HT-BR-03] patient thêm slot ⇒ 403 Không đủ quyền, không slot nào được tạo` |
| TC-BR03-03 | Kiểm vai trò trước kiểm dữ liệu | — | HT-BR-03 | Seed | Linh POST `/api/slots` body rỗng | 403 `Không đủ quyền` (không phải 400 `Thiếu ...`) | API | `auth-rbac.test.js :: [HT-BR-03] patient thêm slot với body rỗng ⇒ 403 trước khi kiểm dữ liệu (không phải 400)` |
| TC-BR03-04 | Patient sửa slot | — | HT-BR-03 | Slot 3 còn trống | An PUT `/api/slots/3` `{status booked, startTime, endTime}` | 403 `Không đủ quyền`; slot 3 giữ nguyên trạng thái và giờ | API | `auth-rbac.test.js :: [HT-BR-03] patient sửa slot ⇒ 403 Không đủ quyền, slot giữ nguyên` |
| TC-BR03-05 | Staff đặt lịch | — | HT-BR-03 | Slot 1 còn trống | Mai POST `/api/appointments` `{slotId 1}` | 403 `Không đủ quyền`; không thêm lịch; slot 1 vẫn `available` | API | `auth-rbac.test.js :: [HT-BR-03] staff đặt lịch ⇒ 403 Không đủ quyền, không tạo lịch, slot vẫn trống` |
| TC-BR03-06 | Staff xem lịch của tôi | — | HT-BR-03 | Seed | Mai, Khánh, Lan GET `/api/my-appointments` | 403 `Không đủ quyền` | API | `auth-rbac.test.js :: [HT-BR-03] staff xem lịch của tôi ⇒ 403 Không đủ quyền` |
| TC-BR03-07 | Endpoint dùng chung | — | HT-BR-03 | Seed | An và Mai cùng gọi `/api/specializations`, `/api/doctors`, `/api/doctors?specializationId=1`, `/api/doctors/1/slots`, `/api/slots/available`, `/api/me` | Đều 200; dữ liệu danh mục của hai vai trò giống hệt nhau | API | `auth-rbac.test.js :: [HT-BR-03] patient và staff đều xem được /api/me, chuyên khoa, bác sĩ, slot trống với cùng dữ liệu` |
| TC-BR03-08 | Quyền theo vai trò, không theo tài khoản | — | HT-BR-03 | Seed | 3 staff và 5 patient gọi GET `/api/slots`, `/api/appointments`; 5 patient gọi `/api/my-appointments` | Staff 200; patient 403 `Không đủ quyền` ở endpoint staff, 200 ở lịch của tôi | API | `auth-rbac.test.js :: [HT-BR-03] quyền theo vai trò chứ không theo tài khoản: mọi staff 200, mọi patient 403 ở endpoint staff` |

## Hệ thống

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-SYS-01 | Health check | — | HT-BR-02 | DB chạy | GET `/health` không header | 200 `{ok: true, service: "medbook"}` | API | `auth-rbac.test.js :: [HT-BR-02] GET /health ⇒ 200 ok true, service medbook, không cần header` |
| TC-SYS-02 | Endpoint công khai | — | HT-BR-02 | Seed | GET `/api/demo-users`, POST `/api/demo-login` không header | Đều 200 | API | `auth-rbac.test.js :: [HT-BR-02] /api/demo-users và /api/demo-login không cần header` |
| TC-SYS-03 | API không tồn tại | — | HT-BR-02 | Seed | GET `/api/khong-ton-tai` không header, với header An, với header Mai; POST cùng đường dẫn | Đều 404 `Không tìm thấy API` (không phải 401) | API | `auth-rbac.test.js :: [HT-BR-02] /api/khong-ton-tai ⇒ 404 Không tìm thấy API, có hay không có header` |

## HT-US-02 — Tìm bác sĩ

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-02-01 | Danh sách chuyên khoa | — | HT-BR-13 | Seed | GET `/api/specializations` | 200; 5 chuyên khoa theo tên: Cơ xương khớp, Da liễu, Nhi khoa, Tai mũi họng, Tim mạch | API | `catalog.test.js :: [HT-BR-13] /api/specializations ⇒ 5 chuyên khoa sắp theo tên` |
| TC-02-02 | Không lọc | HT-AC-02.1 | HT-BR-13 | Seed | GET `/api/doctors` | 200; 6 bác sĩ thứ tự id 6, 2, 3, 5, 4, 1; mỗi người đúng chuyên khoa, phòng, title, `Number(availableSlots)` 2, 2, 1, 2, 1, 2 | API | `catalog.test.js :: [HT-AC-02.1] [HT-BR-13] không lọc ⇒ đủ 6 bác sĩ, sắp theo chuyên khoa rồi tên, kèm chuyên khoa, phòng, số giờ trống` |
| TC-02-03 | Kiểu của availableSlots (HT-GAP-16) | HT-AC-02.1 | HT-BR-13 | Seed | GET `/api/doctors` | `availableSlots` là chuỗi chữ số (BS1 = `"2"`) | API·CHAR | `catalog.test.js :: [HT-AC-02.1] [HT-BR-13] [CHARACTERIZATION] availableSlots trả về dạng chuỗi số` |
| TC-02-04 | Số giờ trống chỉ tính từ hôm nay | HT-AC-02.1 | HT-BR-13 | Seed | Chèn thẳng DB slot trống hôm qua cho BS1 (không dựa vào API — HT-GAP-05); staff tạo slot +5 ngày; chặn slot 3; An đặt slot 1; sau mỗi bước GET `/api/doctors` | BS1: 2 → 2 → 3 → 2 → 1; BS4 giữ 1 | API | `catalog.test.js :: [HT-AC-02.1] [HT-BR-13] availableSlots chỉ đếm slot còn trống có ngày từ hôm nay` |
| TC-02-05 | Lọc chuyên khoa Tim mạch | HT-AC-02.2 | HT-BR-13 | Seed | GET `/api/doctors?specializationId=1`, rồi `=3` | Tim mạch: đúng 2 bác sĩ id 4, 1; Nhi khoa: id 3 | API | `catalog.test.js :: [HT-AC-02.2] [HT-BR-13] lọc chuyên khoa Tim mạch (mã 1) ⇒ chỉ 2 bác sĩ Tim mạch` |
| TC-02-06 | Mã chuyên khoa không phải số | HT-AC-02.2 | HT-BR-13 | Seed | GET `/api/doctors?specializationId=abc` | 200; đủ 6 bác sĩ (bộ lọc bị bỏ qua) | API | `catalog.test.js :: [HT-AC-02.2] [HT-BR-13] specializationId không đọc ra số bị bỏ qua ⇒ đủ 6 bác sĩ` |
| TC-02-07 | Tìm tên không phân biệt hoa thường | HT-AC-02.3 | HT-BR-13 | Seed | GET `/api/doctors?q=` với `hùng`, `Hùng`, `"  Hùng  "` | Mỗi lần chỉ BS. Phạm Mạnh Hùng | API | `catalog.test.js :: [HT-AC-02.3] [HT-BR-13] tìm tên hùng hoặc Hùng (không phân biệt hoa thường, cắt khoảng trắng) ⇒ chỉ BS. Phạm Mạnh Hùng` |
| TC-02-12 | Không phân biệt hoa thường với chữ có dấu | HT-AC-02.3 | HT-BR-13 | Seed | GET `/api/doctors?q=` với `HÙNG`, `phạm mạnh`, `PHẠM MẠNH HÙNG` | Mỗi lần chỉ BS. Phạm Mạnh Hùng | API | `catalog.test.js :: [HT-AC-02.3] [HT-BR-13] tìm tên có dấu viết hoa HÙNG hoặc cụm phạm mạnh ⇒ chỉ BS. Phạm Mạnh Hùng` |
| TC-02-08 | Tìm chuỗi con | HT-AC-02.3 | HT-BR-13 | Seed | GET `/api/doctors?q=minh`, rồi `q=bs.` | `minh` ⇒ chỉ id 3; `bs.` ⇒ cả 6 | API | `catalog.test.js :: [HT-AC-02.3] [HT-BR-13] tìm theo chuỗi con giữa tên: minh ⇒ chỉ BS. Lê Minh Quân` |
| TC-02-09 | Kết hợp lọc AND | HT-AC-02.3 | HT-BR-13 | Seed | `specializationId=1&q=hùng`; `specializationId=1&q=tuấn`; `specializationId=2&q=hùng` | [1]; [4]; [] | API | `catalog.test.js :: [HT-AC-02.3] [HT-BR-13] kết hợp chuyên khoa và tên theo AND` |
| TC-02-10 | Không khớp ai | HT-AC-02.4 | HT-BR-13 | Seed | GET `/api/doctors?q=khongaiten`; `?specializationId=999` | 200 `{data: []}` cả hai | API | `catalog.test.js :: [HT-AC-02.4] [HT-BR-13] tên không khớp ai ⇒ 200, danh sách rỗng` |
| TC-02-13 | Bác sĩ chưa có slot nào | — | HT-BR-13 | Chèn thẳng DB bác sĩ `BS. Trịnh Văn Mới` (Nhi khoa, phòng C-999), không có slot (không có API thêm bác sĩ) | GET `/api/doctors?q=Trịnh Văn Mới`; GET `/api/doctors`; GET `/api/doctors?specializationId=3` | Tìm tên: đúng 1 kết quả, `Number(availableSlots)` = 0; không lọc: 7 bác sĩ thứ tự 6, 2, 3, mới, 5, 4, 1, bác sĩ cũ giữ số giờ trống; Nhi khoa: [3, mới] | API | `catalog.test.js :: [HT-BR-13] bác sĩ chưa có slot nào vẫn hiện trong danh sách với availableSlots = 0` |
| TC-02-11 | Ký tự đại diện trong q (HT-GAP-17) | — | HT-BR-13 | Seed | GET `/api/doctors?q=%25` và `?q=_` | Cả hai trả đủ 6 bác sĩ | API·CHAR | `catalog.test.js :: [HT-BR-13] [CHARACTERIZATION] q=% hoặc q=_ khớp mọi bác sĩ (ký tự đại diện không được thoát)` |

## HT-US-03 — Khung giờ còn trống

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-03-01 | Slot trống của một bác sĩ | HT-AC-03.1 | HT-BR-12 | Seed | GET `/api/doctors/1/slots` | 200; [1, 3]; slot 1 đủ 11 trường đúng giá trị (bác sĩ, phòng, chuyên khoa, ngày hôm nay, 08:00–08:30, available) | API | `catalog.test.js :: [HT-AC-03.1] [HT-BR-12] slot trống của bác sĩ 1 ⇒ chỉ slot còn trống từ hôm nay, sắp theo ngày giờ, đủ trường` |
| TC-03-02 | Slot quá khứ bị ẩn (biên của HT-BR-12) | — | HT-BR-12 | Chèn thẳng DB slot hôm qua (available) cho BS1 | GET `/api/doctors/1/slots`, `?date=<hôm qua>`, `/api/slots/available` | Slot hôm qua tồn tại trong DB nhưng không xuất hiện ở cả ba | API | `catalog.test.js :: [HT-BR-12] slot còn trống ở ngày quá khứ không xuất hiện ở danh sách bệnh nhân (biên từ hôm nay)` |
| TC-03-03 | Slot mới xếp đúng vị trí | HT-AC-03.1 | HT-BR-12 | Staff tạo slot BS1 ngày mai 07:00 | GET `/api/doctors/1/slots` | [1, slot mới, 3] | API | `catalog.test.js :: [HT-AC-03.1] [HT-BR-12] slot trống mới tạo cho ngày tương lai xuất hiện đúng vị trí theo ngày giờ` |
| TC-03-04 | Lọc theo ngày | HT-AC-03.2 | HT-BR-12 | Seed | `/api/doctors/1/slots?date=` hôm nay, +1; BS6 +2, hôm nay; BS1 +3 | [1]; [3]; [12]; [11]; []; mọi slot trả về có đúng ngày lọc | API | `catalog.test.js :: [HT-AC-03.2] [HT-BR-12] lọc theo ngày ⇒ chỉ slot còn trống của đúng ngày đó` |
| TC-03-05 | Slot đã đặt bị ẩn | HT-AC-03.5 | HT-BR-12 | Slot 2, 7 đã đặt (seed) | GET `/api/doctors/1/slots`, `/api/doctors/4/slots`, `/api/slots/available` | Không có slot 2, 7; BS4 chỉ [8]; mọi slot `available` | API | `catalog.test.js :: [HT-AC-03.5] [HT-BR-12] slot đã đặt theo seed không xuất hiện ở danh sách trống` |
| TC-03-06 | Slot vừa đặt / bị chặn bị ẩn | HT-AC-03.5 | HT-BR-12 | Huy đặt slot 1; staff chặn slot 3 | GET `/api/doctors/1/slots` (có và không lọc ngày), `/api/slots/available` | BS1 rỗng; danh sách chung mất slot 1 và 3, thứ tự còn lại giữ nguyên | API | `catalog.test.js :: [HT-AC-03.5] [HT-BR-12] slot vừa được đặt hoặc bị staff chặn biến mất khỏi danh sách trống` |
| TC-03-07 | Mọi slot trống | — | HT-BR-12 | Seed | GET `/api/slots/available` | 200; [1, 9, 4, 6, 11, 3, 5, 10, 8, 12]; có đủ 6 bác sĩ; slot 9 đúng trường | API | `catalog.test.js :: [HT-BR-12] /api/slots/available ⇒ mọi slot còn trống từ hôm nay của mọi bác sĩ, sắp theo ngày rồi giờ` |
| TC-03-08 | Cùng giờ sắp theo tên bác sĩ | — | HT-BR-12 | Staff tạo slot +3 ngày 07:00 cho BS1 rồi BS4 | GET `/api/slots/available`, GET `/api/slots?date=` (staff) | Slot của BS. Hoàng Anh Tuấn đứng trước BS. Phạm Mạnh Hùng ở cả hai | API | `catalog.test.js :: [HT-BR-12] cùng ngày cùng giờ thì sắp theo tên bác sĩ` |
| TC-03-09 | Mã bác sĩ không phải số | — | HT-BR-12 | Seed | GET `/api/doctors/abc/slots` | 200 `{data: []}` | API | `catalog.test.js :: [HT-BR-12] /api/doctors/abc/slots ⇒ 200, mảng rỗng` |

## HT-US-05 — Lịch của tôi

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-05-01 | An xem lịch của mình | HT-AC-05.1 | HT-BR-11 | Seed | An GET `/api/my-appointments` | 200; chỉ lịch 1 với bác sĩ, chuyên khoa, phòng, `type in_person`, `status booked`, ngày giờ, `createdAt` dạng `YYYY-MM-DD HH:MM` | API | `appointment-lists.test.js :: [HT-AC-05.1] [HT-BR-11] An xem lịch của tôi ⇒ chỉ lịch của An, kèm bác sĩ, chuyên khoa, phòng, hình thức, trạng thái` |
| TC-05-02 | Mới nhất trước | HT-AC-05.1 | HT-BR-11 | An đặt thêm slot 3 (+1d, online), 12 (+2d), 1 (hôm nay 08:00) | An GET `/api/my-appointments` | Thứ tự: slot 12, slot 3, lịch 1 (08:30), slot 1 (08:00); trường đúng | API | `appointment-lists.test.js :: [HT-AC-05.1] [HT-BR-11] lịch của tôi sắp mới nhất trước theo ngày rồi giờ giảm dần` |
| TC-05-03 | Hiện cả lịch đã xác nhận / đã hủy | HT-AC-05.1 | HT-BR-11 | Staff xác nhận lịch 1; An đặt slot 3 rồi hủy | An GET `/api/my-appointments` | [lịch mới `cancelled`, lịch 1 `confirmed`] | API | `appointment-lists.test.js :: [HT-AC-05.1] [HT-BR-11] lịch đã xác nhận và đã hủy vẫn hiện trong lịch của tôi với đúng trạng thái` |
| TC-05-04 | Không thấy lịch người khác | — | HT-BR-11 | Seed; Huy đặt slot 4 | Linh, Huy (trước và sau khi đặt), An GET `/api/my-appointments` | Linh chỉ lịch 2; Huy [] rồi chỉ lịch mới; An vẫn chỉ lịch 1 | API | `appointment-lists.test.js :: [HT-BR-11] bệnh nhân chỉ thấy lịch của mình, không thấy lịch người khác` |

## HT-US-07 — Staff xem lịch hẹn

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-07-01 | Lịch hẹn hôm nay | HT-AC-07.1 | HT-BR-11 | Seed | Mai GET `/api/appointments?date=<hôm nay>` | 200; [lịch 2 (15:00), lịch 1 (08:30)]; có `patientName`, `patientPhone`, bác sĩ, phòng, hình thức, trạng thái đúng | API | `appointment-lists.test.js :: [HT-AC-07.1] [HT-BR-11] staff xem lịch hẹn hôm nay ⇒ có tên, số điện thoại bệnh nhân, bác sĩ, phòng, hình thức, trạng thái` |
| TC-07-02 | Lọc theo ngày | HT-AC-07.1 | HT-BR-11 | Huy đặt slot 5 (+1d) | GET `?date=` +1 (trước và sau khi đặt), hôm nay, +2 | +1: [] rồi chỉ lịch của Huy (đủ trường); hôm nay [2, 1]; +2 [] | API | `appointment-lists.test.js :: [HT-AC-07.1] [HT-BR-11] lọc theo ngày chỉ trả lịch của đúng ngày đó` |
| TC-07-03 | Không chọn ngày | HT-AC-07.2 | HT-BR-11 | An đặt slot 12, Huy slot 3, Nhi slot 4 rồi hủy | Lan GET `/api/appointments` | 5 lịch mới nhất trước: An +2d, Huy +1d, lịch 2, Nhi (cancelled), lịch 1; đều có số điện thoại | API | `appointment-lists.test.js :: [HT-AC-07.2] [HT-BR-11] không chọn ngày ⇒ mọi lịch của mọi bệnh nhân kể cả đã hủy, mới nhất trước` |
| TC-07-04 | Patient gọi danh sách staff | HT-AC-07.3 | HT-BR-03 | Seed | An, Linh GET `/api/appointments` (có và không `date`) | 403 `Không đủ quyền` | API | `appointment-lists.test.js :: [HT-AC-07.3] [HT-BR-03] patient gọi danh sách lịch hẹn của staff ⇒ 403 Không đủ quyền` |

## HT-US-10 — Staff xem khung giờ

| TC | Tên ca kiểm thử | AC | BR | Tiền điều kiện | Bước thực hiện | Kết quả mong đợi | Loại | Test tự động |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-10-01 | Mọi slot từ hôm nay | HT-AC-10.1 | HT-BR-03 | Chèn thẳng DB thêm slot hôm qua | Mai GET `/api/slots` | 200; 12 slot [1, 2, 9, 4, 6, 7, 11, 3, 5, 10, 8, 12]; slot 2, 7 `booked`, 10 slot `available`; không có slot hôm qua | API | `catalog.test.js :: [HT-AC-10.1] [HT-BR-03] staff xem slot ⇒ mọi bác sĩ từ hôm nay, cả còn trống lẫn đã đặt, đúng thứ tự` |
| TC-10-02 | Lọc theo ngày | HT-AC-10.1 | HT-BR-03 | Chèn thẳng DB slot hôm qua | GET `/api/slots?date=` hôm nay, +1, +2, hôm qua | [1, 2, 9, 4, 6, 7, 11]; [3, 5, 10, 8]; [12]; [] | API | `catalog.test.js :: [HT-AC-10.1] [HT-BR-03] staff lọc slot theo ngày, ngày quá khứ ⇒ rỗng` |
| TC-10-03 | Slot bị chặn vẫn hiện | HT-AC-10.1 | HT-BR-03 | Staff chặn slot 3 | GET `/api/slots?date=<+1>` | Slot 3 có mặt với `booked`; 5, 10, 8 `available` | API | `catalog.test.js :: [HT-AC-10.1] [HT-BR-03] slot bị chặn vẫn hiện với staff ở trạng thái đã đặt` |
| TC-10-04 | Patient gọi slot quản lý | HT-AC-10.2 | HT-BR-03 | Seed | An, Linh GET `/api/slots` (có và không `date`) | 403 `Không đủ quyền` | API | `catalog.test.js :: [HT-AC-10.2] [HT-BR-03] patient xem slot quản lý ⇒ 403 Không đủ quyền` |

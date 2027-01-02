# Hướng dẫn Test thủ công Step-by-Step — `medbookv2` (`002-booking-reservation-expiration`)

> **Môi trường test:** `http://localhost:4301` (`medbookv2-app-1`)
> **Database:** `medbookv2-db-1` (host port `15433`, user `medbook`, db `medbook`)
> **Tài khoản mẫu (mật khẩu `demo123`):**
> - **Bệnh nhân 1 (Tab thường):** `an@medbook.local` (Nguyễn Minh An · `0901 000 001`)
> - **Bệnh nhân 2 (Tab ẩn danh):** `linh@medbook.local` (Trần Hà Linh · `0901 000 002`)
> - **Nhân viên (Tab ẩn danh 2 hoặc trình duyệt khác):** `mai.staff@medbook.local`

---

## Công cụ kiểm tra nhanh DB (mở 1 cửa sổ PowerShell song song)

```powershell
# Xem trạng thái bảng reservations và slots
docker exec medbookv2-db-1 psql -U medbook -d medbook -c "select id, slot_id, patient_id, status, to_char(expires_at at time zone 'Asia/Ho_Chi_Minh','HH24:MI:SS') as expires_vn, appointment_id from reservations order by id desc;"
docker exec medbookv2-db-1 psql -U medbook -d medbook -c "select id, doctor_id, date, start_time, status from slots where id in (1,3,4,5,6) order by id;"
```

---

## Kịch bản 1 — Giữ chỗ tạm thời (Bước 1) & Kiểm tra đa người dùng / Staff

### Bước 1.1: Bệnh nhân An giữ chỗ 1 khung giờ ngày mai
1. Mở `http://localhost:4301` → đăng nhập `an@medbook.local` / `demo123`.
2. Ở phần **Tìm bác sĩ**, bấm **"Xem giờ"** tại **BS. Phạm Mạnh Hùng**.
3. Chọn ô **Ngày khám** = *Ngày mai* (hoặc xóa trắng ô ngày để thấy slot `09:00–09:30` ngày mai), chọn **Hình thức khám** = `Tư vấn online`, rồi bấm **"Giữ chỗ"** ở slot `09:00`.

- **Giao diện mong đợi:**
  - Toast hiện: *"Đã giữ chỗ trong 5 phút — vui lòng bấm Xác nhận đặt lịch để hoàn tất"*.
  - Màn hình tự cuộn lên panel **"Giữ chỗ hiện tại (Bước 2/2)"**.
  - Thẻ hiện: `BS. Phạm Mạnh Hùng · Tim mạch`, chip vàng `Đang giữ chỗ`, `Bệnh nhân: Nguyễn Minh An (0901 000 001)`, đồng hồ đếm ngược từ `05:00`, dropdown hình thức khám đã chọn sẵn `Tư vấn online`, nút **`Xác nhận đặt lịch`** và **`Hủy giữ chỗ`**.
  - Số `Khung giờ trống` trên thanh tổng quan và trên thẻ `BS. Phạm Mạnh Hùng` giảm đi **1**; slot `09:00` biến mất khỏi danh sách khung giờ trống.
  - Bấm **F5** tải lại trang: thẻ giữ chỗ vẫn còn nguyên và đồng hồ tiếp tục đếm ngược đúng thời gian còn lại.
- **Backend xử lý:**
  - `POST /api/reservations` → `201 Created`: khóa dòng `slots` (`FOR UPDATE`), lazy-expire bản ghi quá hạn, kiểm tra 7 bước (`REV-03`), `INSERT` vào `reservations` với `expires_at = now() + 300s`.
- **DB mong đợi:**
  - `reservations`: có 1 dòng `status = 'active'`, `appointment_id = NULL`.
  - `slots`: dòng `slot_id = 3` **vẫn** giữ `status = 'available'` (trạng thái giữ chỗ suy ra từ `reservations`).

### Bước 1.2: Bệnh nhân Linh kiểm tra cùng khung giờ
1. Mở **Tab ẩn danh**, đăng nhập `linh@medbook.local` / `demo123`.
2. Bấm **"Xem giờ"** của **BS. Phạm Mạnh Hùng**, chọn *Ngày mai*.

- **Giao diện mong đợi:**
  - Slot `09:00` **không hiển thị** trong danh sách trống của Linh; số giờ trống của BS. Hùng giảm 1.
- **Backend & DB:**
  - `GET /api/doctors/1/slots` và `GET /api/doctors` lọc `NOT EXISTS (SELECT 1 FROM reservations ... WHERE status = 'active' AND expires_at > now())`.

### Bước 1.3: Nhân viên Mai xem và thử "Chặn giờ" slot đang giữ
1. Mở trình duyệt khác (hoặc cửa sổ ẩn danh khác), đăng nhập `mai.staff@medbook.local` / `demo123`.
2. Kéo xuống mục **Lịch làm việc**, xóa trắng ô ngày (hoặc chọn ngày mai).

- **Giao diện mong đợi:**
  - Chỉ số **Khung giờ trống** ở tổng quan nhân viên **không tính** slot đang bị An giữ.
  - Dòng `09:00` của BS. Hùng hiện chip **`Đang được giữ`** và dòng phụ: `Giữ bởi Nguyễn Minh An (0901 000 001) · Còn 04:xx`.
  - Bấm nút **"Chặn giờ"** trên dòng đó ⇒ hiện toast lỗi: *"Khung giờ đang được bệnh nhân giữ chỗ, vui lòng liên hệ bệnh nhân hủy giữ chỗ trước hoặc chờ giữ chỗ hết hạn"*.
- **Backend & DB:**
  - `PUT /api/slots/3` → `409 Conflict` (bọc transaction + `FOR UPDATE` ở `slotService.updateSlot`); bảng `slots` và `reservations` không thay đổi.

---

## Kịch bản 2 — Xác nhận đặt lịch (Bước 2)

1. Quay lại tab của **An** (`an@medbook.local`).
2. Có thể đổi lại hình thức khám ở dropdown Bước 2 (hoặc giữ `Tư vấn online`), bấm **`Xác nhận đặt lịch`**.

- **Giao diện mong đợi:**
  - Toast hiện: *"Đã xác nhận đặt lịch thành công, chờ nhân viên xác nhận"*.
  - Panel **"Giữ chỗ hiện tại (Bước 2/2)"** ẩn đi.
  - Mục **"Lịch của tôi"** xuất hiện lịch hẹn mới `09:00` · `BS. Phạm Mạnh Hùng` · `Tư vấn online` · `Chờ xác nhận`.
- **Backend xử lý:**
  - `POST /api/reservations/:id/confirm` → `201 Created`: trong 1 transaction khóa `slots → reservations`, kiểm tra `expires_at > now()`, cập nhật `slots.status = 'booked'`, chèn `appointments` (`status = 'booked'`), cập nhật `reservations.status = 'converted'`.
- **DB mong đợi:**
  - `reservations`: `status = 'converted'`, `appointment_id = <id lịch mới>`.
  - `appointments`: có bản ghi mới `status = 'booked'`.
  - `slots`: `status = 'booked'`.

---

## Kịch bản 3 — Tự hủy giữ chỗ & Giữ chỗ thứ 2 khi đang giữ chỗ 1

1. Ở tab của **An**, chọn 1 slot trống khác (VD: `BS. Nguyễn Thu Mai`, ngày mai `10:30`) → bấm **"Giữ chỗ"**.
2. Không hủy, bấm tiếp **"Giữ chỗ"** ở một bác sĩ khác (VD: `BS. Hoàng Anh Tuấn`, ngày mai `15:30`).
   - **Mong đợi:** Toast `409` *"Bạn đang giữ một khung giờ khác"* và trang cuộn lên thẻ giữ chỗ hiện tại.
3. Trên thẻ giữ chỗ hiện tại, bấm **`Hủy giữ chỗ`**.
   - **Mong đợi:** Toast *"Đã hủy giữ chỗ, khung giờ đã trống trở lại"*; thẻ giữ chỗ biến mất; slot `10:30` xuất hiện lại ngay ở cả tab An và tab Linh.
   - **DB:** `reservations.status = 'cancelled'`, `slots.status = 'available'`.

---

## Kịch bản 4 — Tự động hết hạn & Giải phóng (test nhanh không cần chờ 5 phút)

> Để test nhanh hết hạn mà không phải chờ đủ 5 phút, bạn có thể giữ chỗ xong rồi chạy 1 câu SQL ép `expires_at` về còn 5 giây nữa:

1. Ở tab **An**, bấm **"Giữ chỗ"** một slot trống bất kỳ (VD `slot_id = 5`).
2. Chạy lệnh cập nhật hạn còn 5 giây:
   ```powershell
   docker exec medbookv2-db-1 psql -U medbook -d medbook -c "update reservations set expires_at = now() + interval '5 seconds' where status = 'active';"
   ```
3. Bấm nút **"Tải lại"** ở panel giữ chỗ trên tab An (để đồng hồ nhảy về `00:05`) và quan sát:
   - **Tại giây `00:00`:** Giao diện chuyển sang chip **`Đã hết hạn`**, nút **`Xác nhận đặt lịch` bị vô hiệu hóa**, xuất hiện nút **`Giữ chỗ lại`** và **`Đóng`**.
   - **Sau tối đa 30 giây:** Sweeper `setInterval` trong `medbookv2-app-1` tự động chạy `UPDATE reservations SET status = 'expired' WHERE status = 'active' AND expires_at <= now()`.
   - Kiểm tra lại DB (`status = 'expired'`) và kiểm tra tab **Linh** (bấm xem lại khung giờ) ⇒ slot đã trống trở lại!

---

## Kịch bản 5 — Xử lý đồng thời (Test nhanh từ PowerShell khi 2 người bấm cùng lúc)

Để giả lập **5 bệnh nhân cùng bấm giữ 1 slot (`slot_id = 8`) tại đúng 1 thời điểm** (khó bấm tay cùng mili-giây trên 5 trình duyệt):

```powershell
$jobs = 1,3,4,5,6 | ForEach-Object {
  Start-Job -ArgumentList $_ -ScriptBlock {
    param($uid)
    try {
      $r = Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:4301/api/reservations" -Method POST `
        -Headers @{ "Content-Type"="application/json"; "X-Demo-User-Id"="$uid" } `
        -Body '{"slotId":8}'
      "User $uid => $($r.StatusCode)"
    } catch {
      "User $uid => $($_.Exception.Response.StatusCode.value__)"
    }
  }
}
$jobs | Wait-Job | Receive-Job
$jobs | Remove-Job
```

- **Kết quả mong đợi:**
  - Đúng **1** user nhận **`201`**, **4** user còn lại nhận **`409`**, **0** lỗi `500`.
  - Kiểm tra DB `reservations`: chỉ có đúng **1** dòng `status = 'active'` cho `slot_id = 8`.

---

## Kịch bản 6 — Idempotency (2 tab), Dữ liệu sai & Bảo mật Ownership 403 (`US1.AS4`–`AS8`)

- **Phần test trên Giao diện (2 tab cùng 1 tài khoản An):**
  1. Mở 2 tab cùng đăng nhập `an@medbook.local`.
  2. Ở **Tab 1**, bấm **"Giữ chỗ"** slot `8` (BS. Tuấn) → thấy thẻ giữ chỗ đếm ngược từ `05:00`.
  3. Ở **Tab 2**, bấm **Tải lại** (hoặc F5) → thấy đúng thẻ giữ chỗ `8` và cùng thời gian còn lại (không tạo 2 giữ chỗ, không reset lại `05:00`).

- **Phần test API bằng PowerShell** *(các ca mà giao diện đã ẩn/chặn nút nên phải gọi API để kiểm chứng backend)*:
  - `US1.AS4` (bấm đúp gửi lại `POST /api/reservations` trả `200` cùng `id` & `expiresAt`)
  - `US1.AS5` (gửi `type` sai khi confirm trả `400` và giữ nguyên giữ chỗ)
  - `US1.AS6` (confirm lần 2 trả `200` không tạo lịch trùng)
  - `US1.AS7` (nhân viên gọi giữ chỗ → `403`, slot không tồn tại → `404`)
  - `US1.AS8` (Linh cố hủy/confirm giữ chỗ của An → `403` *"Không đủ quyền"*)

```powershell
$hAn   = @{ "Content-Type"="application/json"; "X-Demo-User-Id"="1" }
$hLinh = @{ "Content-Type"="application/json"; "X-Demo-User-Id"="3" }
$hMai  = @{ "Content-Type"="application/json"; "X-Demo-User-Id"="2" }

# 1. [US1.AS4] Idempotent khi An giữ lại đúng slot 8 (lần 1 -> 201 hoặc 200, lần 2 -> 200 cùng id & expiresAt)
$r1 = (Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:4301/api/reservations" -Method POST -Headers $hAn -Body '{"slotId":8}').Content | ConvertFrom-Json
$r2 = Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:4301/api/reservations" -Method POST -Headers $hAn -Body '{"slotId":8}'
$d2 = ($r2.Content | ConvertFrom-Json).data
"AS4 Status=$($r2.StatusCode) SameId=$($r1.data.id -eq $d2.id) SameExp=$($r1.data.expiresAt -eq $d2.expiresAt)"

$rid = $d2.id

# 2. [US1.AS8] Linh (User 3) cố hủy hoặc xác nhận giữ chỗ của An -> 403 "Không đủ quyền"
try { Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:4301/api/reservations/$rid" -Method DELETE -Headers $hLinh } catch { "AS8 Delete by Linh => $($_.Exception.Response.StatusCode.value__)" }
try { Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:4301/api/reservations/$rid/confirm" -Method POST -Headers $hLinh -Body '{"type":"online"}' } catch { "AS8 Confirm by Linh => $($_.Exception.Response.StatusCode.value__)" }

# 3. [US1.AS7] Nhân viên Mai (User 2) thử giữ chỗ -> 403; slot không tồn tại -> 404
try { Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:4301/api/reservations" -Method POST -Headers $hMai -Body '{"slotId":8}' } catch { "AS7 Staff hold => $($_.Exception.Response.StatusCode.value__)" }
try { Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:4301/api/reservations" -Method POST -Headers $hAn -Body '{"slotId":99999}' } catch { "AS7 Missing slot => $($_.Exception.Response.StatusCode.value__)" }

# 4. [US1.AS5] Xác nhận với type sai -> 400 "Hình thức khám không hợp lệ", giữ chỗ vẫn active
try { Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:4301/api/reservations/$rid/confirm" -Method POST -Headers $hAn -Body '{"type":"weird"}' } catch { "AS5 Invalid type => $($_.Exception.Response.StatusCode.value__)" }

# 5. [US1.AS6] Xác nhận đúng 2 lần liên tiếp -> lần 1: 201, lần 2: 200 (trả lại đúng lịch hẹn cũ, không tạo lịch thứ 2)
$c1 = Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:4301/api/reservations/$rid/confirm" -Method POST -Headers $hAn -Body '{"type":"online"}'
$c2 = Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:4301/api/reservations/$rid/confirm" -Method POST -Headers $hAn -Body '{"type":"online"}'
"AS6 C1=$($c1.StatusCode) C2=$($c2.StatusCode) SameAppt=$((($c1.Content|ConvertFrom-Json).data.id) -eq (($c2.Content|ConvertFrom-Json).data.id))"
```

---

## Kịch bản 7 — Sát giờ `<= 30 phút`, Xác nhận muộn `410` & Restart Docker (`US2.AS2`, `AS4`, `AS5`)

1. **[US2.AS4] Kiểm tra ngưỡng 30 phút trên Giao diện (`UTC+7`):**
   - Ở tab **Nhân viên Mai** (`mai.staff@medbook.local`), vào form **Thêm khung giờ** (chọn ngày **Hôm nay** theo giờ VN):
     - Tạo Slot A bắt đầu sau giờ hiện tại **20 phút** (VD: hiện tại `15:45` thì tạo `16:05`–`16:35`).
     - Tạo Slot B bắt đầu sau giờ hiện tại **32 phút** (VD: `16:17`–`16:47`).
   - Sang tab **Linh** (`linh@medbook.local`), chọn bác sĩ vừa thêm slot, chọn ngày **Hôm nay**:
     - Slot A hiện chip mờ **`Sát giờ khám`**; bấm **"Giữ chỗ"** ⇒ toast lỗi **`422`** (*"Khung giờ đã quá thời hạn đặt lịch"*).
     - Slot B bấm **"Giữ chỗ"** ⇒ giữ thành công, đồng hồ đếm ngược bắt đầu từ **`02:00`** (bị cắt còn 2 phút theo mốc `giờ bắt đầu - 30 phút`, không phải `05:00`).
2. **[US2.AS2] Xác nhận muộn trên Giao diện (Lazy Expiration trước khi sweeper chạy):**
   - Giữ chỗ 1 slot trống bằng An trên giao diện, rồi ép `expires_at` về quá khứ 2 giây:
     ```powershell
     docker exec medbookv2-db-1 psql -U medbook -d medbook -c "update reservations set expires_at = now() - interval '2 seconds' where status = 'active';"
     ```
   - Quay lại tab An (khoan bấm F5), bấm ngay **`Xác nhận đặt lịch`** ⇒ toast lỗi **`410`** (*"Giữ chỗ đã hết hạn"*), thẻ chuyển sang **"Đã hết hạn"**, không tạo lịch hẹn.
3. **[US2.AS5] Bền vững khi khởi động lại (`docker restart`):**
   - Trên tab An, bấm **Giữ chỗ** 1 slot (đếm ngược `04:xx`), chạy `docker restart medbookv2-app-1`.
   - Đợi 5 giây rồi bấm **F5** trên tab An ⇒ thẻ giữ chỗ **vẫn còn nguyên**, đồng hồ tiếp tục đếm ngược theo `expiresAt` cũ (không bị reset hoặc xóa mất).

---

## Kịch bản 8 — 1 người giữ 2 slot (2 tab), Trùng giờ trên UI & Guard đường cũ (`US3.AS2`, `AS5`, `CHK014`)

1. **[US3.AS2] Test trên Giao diện (2 tab cùng user Linh):**
   - Mở 2 tab cùng đăng nhập `linh@medbook.local`: Tab 1 mở **BS. Hùng** (slot 1), Tab 2 mở **BS. Mai** (slot 4).
   - Bấm **"Giữ chỗ"** gần như đồng thời ở cả 2 tab ⇒ 1 tab giữ thành công, tab còn lại báo toast **`409`** (*"Bạn đang giữ một khung giờ khác"*).
2. **[US3.AS5 — phần Trùng giờ] Test trên Giao diện:**
   - Giả sử An đã có lịch hẹn lúc `09:00–09:30` ngày mai (`BS. Hùng`).
   - Sang tab **Nhân viên Mai**, thêm 1 slot cho **BS. Hoàng Anh Tuấn** (hoặc bác sĩ khác) đúng **`09:00–09:30` ngày mai**.
   - Quay lại tab **An**, tìm bác sĩ đó và bấm **"Giữ chỗ"** đúng slot `09:00` ngày mai ⇒ toast **`409`** (*"Bạn đã có lịch hẹn trùng giờ"*).
3. **[CHK014] Guard đường đặt lịch 1 bước cũ `POST /api/appointments` (PowerShell, vì UI mới không gọi đường cũ nữa):**

```powershell
# 1. [US3.AS2] Test song song bằng PowerShell (nếu muốn giả lập đúng mili-giây)
$jobs = 10,11 | ForEach-Object {
  Start-Job -ArgumentList $_ -ScriptBlock {
    param($sid)
    try {
      $r = Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:4301/api/reservations" -Method POST `
        -Headers @{ "Content-Type"="application/json"; "X-Demo-User-Id"="3" } -Body "{`"slotId`":$sid}"
      "Slot $sid => $($r.StatusCode)"
    } catch { "Slot $sid => $($_.Exception.Response.StatusCode.value__)" }
  }
}
$jobs | Wait-Job | Receive-Job; $jobs | Remove-Job

# 2. [CHK014] Gọi đường đặt lịch 1 bước cũ POST /api/appointments vào đúng slot đang có reservation hiệu lực (kể cả chính chủ Linh)
# Mong đợi: 409 "Khung giờ đang được giữ chỗ, vui lòng xác nhận qua giữ chỗ hiện có"
try {
  Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:4301/api/appointments" -Method POST `
    -Headers @{ "Content-Type"="application/json"; "X-Demo-User-Id"="3" } -Body '{"slotId":10,"type":"in_person"}'
} catch { "CHK014 Legacy endpoint on held slot => $($_.Exception.Response.StatusCode.value__)" }
```

---

## Kịch bản 9 — Mở lại slot có lịch hẹn (`US4.AS3`) & Đối chiếu bằng bộ test tự động

1. **[US4.AS3] Staff mở lại slot đang có lịch hẹn trên Giao diện:**
   - Ở màn hình Nhân viên (`mai.staff@medbook.local`), mục **Lịch làm việc**, tìm một slot đang ở trạng thái **`Đã đặt`** (có lịch hẹn hoạt động) và bấm **`Mở lại`** ⇒ toast lỗi **`409`** (*"Không thể mở lại khung giờ đang có lịch hẹn"*).
2. **Xác nhận toàn bộ 21 Acceptance Scenarios + không phá chức năng cũ bằng bộ test tự động:**
   ```powershell
   # Trỏ vào DB test riêng (CẢNH BÁO: lệnh test sẽ truncate dữ liệu trên DB được trỏ tới)
   $env:DATABASE_URL="postgres://medbook:medbook@localhost:15433/medbook_test"
   node scripts/check-traceability.js
   node scripts/run-tests.js all
   ```

---

## Kịch bản 10 — Tương tác chéo giữa Danh sách chờ (`001`) & Giữ chỗ tạm thời (`002`) trên Giao diện

> Chuẩn bị 3 cửa sổ trình duyệt tại `http://localhost:4301`:
> - **Cửa sổ 1 (Nhân viên Mai):** `mai.staff@medbook.local`
> - **Cửa sổ 2 (Bệnh nhân Linh — người nằm trong Danh sách chờ):** `linh@medbook.local`
> - **Cửa sổ 3 (Bệnh nhân Huy — người đặt trực tiếp từ bên ngoài):** `huy@medbook.local`

### Bước 10.1: Kích hoạt `pending offer` từ Danh sách chờ (`001`)
1. Ở **Cửa sổ 1 (Mai)**, kéo xuống mục **Danh sách chờ**, chọn bệnh nhân **Trần Hà Linh**, chuyên khoa **Tim mạch**, bác sĩ **Bất kỳ bác sĩ**, ưu tiên **Cao** → bấm **"Thêm vào danh sách chờ"**.
2. Ở **Cửa sổ 1 (Mai)**, mục **Lịch hẹn** (hoặc **Lịch làm việc**), **Hủy** một lịch hẹn Tim mạch đang có (hoặc bấm **Chặn giờ** rồi **Mở lại** một slot Tim mạch trống, VD: `15:30` ngày mai của BS. Tuấn).
3. Sang **Cửa sổ 2 (Linh)**, kéo xuống mục **Đề xuất của bạn** (bấm *Tải lại* nếu chưa tới chu kỳ 20s) ⇒ Linh thấy **đề xuất 15 phút (`Chờ phản hồi`)** cho slot Tim mạch vừa trống.

### Bước 10.2: Người ngoài vẫn giữ chỗ & xác nhận đè lên `pending offer` (`US3.AS5`, `FR-014`)
1. Sang **Cửa sổ 3 (Huy)**, tìm đúng bác sĩ/khung giờ đó (`15:30` ngày mai của BS. Tuấn) ⇒ slot **vẫn hiển thị** ở *Khung giờ trống* và số giờ trống **không bị trừ**.
2. **Huy** bấm **"Giữ chỗ"** ⇒ giữ thành công 5 phút (`201`), **rồi bấm `Xác nhận đặt lịch`** ⇒ đặt lịch thành công (`booked`).
3. Quay lại **Cửa sổ 2 (Linh)**, bấm **"Chấp nhận"** trên đề xuất đang hiện ⇒ hệ thống báo lỗi **`409`** (*"Khung giờ đã được đặt"*), trạng thái đề xuất chuyển thành **`Không còn hiệu lực` (`superseded`)**.

### Bước 10.3: Hủy / Hết hạn giữ chỗ KHÔNG tự kích hoạt Offer Engine (`Clarify 4`, `FR-006`)
1. Đảm bảo trong Danh sách chờ vẫn còn ít nhất 1 bệnh nhân đang chờ (VD: thêm **Phạm Thảo Nhi** vào Danh sách chờ Tim mạch ở **Cửa sổ 1**).
2. Ở **Cửa sổ 3 (Huy)**, bấm **"Giữ chỗ"** một slot Tim mạch còn trống khác → **không xác nhận**, mà bấm **`Hủy giữ chỗ`** (hoặc chờ hết hạn).
3. Kiểm tra tài khoản **Nhi** (mục *Đề xuất của bạn*) và **Cửa sổ 1 (Mai)** (mục *Hoạt động đề xuất*) ⇒ **không có đề xuất nào mới được tạo**; slot chỉ mở lại trống bình thường cho mọi người đặt.

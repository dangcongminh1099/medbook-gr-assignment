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

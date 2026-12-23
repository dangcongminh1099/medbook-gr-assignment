# Phase 1 Data Model: Quản lý linh hoạt danh sách chờ

**Nguồn**: `spec.md` Key Entities, FR-001…FR-023; quy ước đặt bảng/cột theo
`context/boi-canh-chung/04-du-lieu.md` (6 bảng hiện có, giữ nguyên không đổi).

Hai bảng mới, thêm vào `src/db/migrate.js` bằng `create table if not exists` (idempotent, giống
cách 6 bảng hiện có được tạo — chạy lại nhiều lần không lỗi, không ghi đè dữ liệu người dùng).

## 1. `waitlist_entries` — Lượt đăng ký danh sách chờ

| Cột | Kiểu | Null | Ghi chú |
| --- | --- | :---: | --- |
| `id` | serial | ✗ | PK |
| `patient_id` | integer | ✗ | FK → `patients(id)` |
| `specialization_id` | integer | ✗ | FK → `specializations(id)` — chuyên khoa mong muốn |
| `doctor_id` | integer | ✓ | FK → `doctors(id)` — bác sĩ cụ thể (tùy chọn); `null` = bất kỳ bác sĩ trong chuyên khoa |
| `priority` | varchar(10) | ✗ | CHECK `in ('urgent', 'high', 'normal')` — nhân viên gán khi thêm (FR-005) |
| `status` | varchar(20) | ✗ | Mặc định `'waiting'`; CHECK `in ('waiting', 'left', 'fulfilled')` |
| `created_at` | timestamptz | ✗ | `now()` — **không bao giờ cập nhật lại**; đây là mốc tính thời gian chờ ở FR-007/FR-022 |

**Ràng buộc nghiệp vụ → mã**:

| Mã | Quy tắc | Cơ chế | Nguồn |
| --- | --- | --- | --- |
| `WL-BR-01` | Một bệnh nhân không có hai lượt đăng ký `waiting` cùng chuyên khoa và cùng lựa chọn bác sĩ (hoặc cùng không chọn) | Unique index từng phần (xem dưới) + kiểm tra ở service trước khi insert | spec FR-003 |
| `WL-BR-02` | `doctor_id` (nếu có) phải thuộc đúng `specialization_id` đã chọn | Kiểm tra ở `waitlistService` trước khi insert (hai bảng khác nhau, không biểu diễn được bằng CHECK constraint) | spec FR-001 và Clarifications 2026-10-09 ("có thể kèm chọn một bác sĩ cụ thể **trong chuyên khoa đó**") — quyết định của Human, không phải suy diễn |
| `WL-BR-03` | `priority` chỉ nhận 3 giá trị `urgent`/`high`/`normal`, do nhân viên gán tại thời điểm thêm | CHECK constraint ở DB + validate ở service | spec FR-005, Clarifications 2026-10-09 |

**Unique index (last line of defense, theo Nguyên tắc V)**:

```text
create unique index one_active_waitlist_entry
  on waitlist_entries (patient_id, specialization_id, coalesce(doctor_id, 0))
  where status = 'waiting';
```

*Dùng `coalesce(doctor_id, 0)` vì Postgres coi nhiều `NULL` là phân biệt nhau trong unique index —
nếu không có `coalesce`, hai lượt đăng ký "không chọn bác sĩ cụ thể" cho cùng bệnh nhân/chuyên khoa
sẽ không bị chặn trùng. `0` không bao giờ là một `doctors.id` thật (serial bắt đầu từ 1) nên an
toàn làm giá trị thế.*

**Vòng đời trạng thái**:

```text
[*] → waiting      : nhân viên thêm bệnh nhân vào danh sách chờ
waiting → left     : bệnh nhân chủ động rời (FR-004)
waiting → fulfilled: một đề xuất cho lượt đăng ký này được đồng ý (FR-012)
left, fulfilled → [*]  (trạng thái cuối, không quay lại 'waiting')
```

*`waiting` là trạng thái duy nhất còn được xét khi tìm ứng viên (FR-007). Từ chối hoặc hết hạn một
đề xuất **không** đổi trạng thái của `waitlist_entries` — lượt đăng ký vẫn `waiting` (FR-022); chỉ
bản ghi `appointment_offers` tương ứng đổi trạng thái.*

## 2. `appointment_offers` — Đề xuất slot

Entity độc lập theo đúng yêu cầu thiết kế — **không** là một giá trị của `appointments.status` hay
`slots.status`; là một bảng lịch sử riêng, mỗi dòng là một lần hệ thống mời một bệnh nhân cụ thể
nhận một slot cụ thể.

| Cột | Kiểu | Null | Ghi chú |
| --- | --- | :---: | --- |
| `id` | serial | ✗ | PK |
| `slot_id` | integer | ✗ | FK → `slots(id)` |
| `waitlist_entry_id` | integer | ✗ | FK → `waitlist_entries(id)` — lượt đăng ký được chọn |
| `patient_id` | integer | ✗ | FK → `patients(id)` — denormalized từ `waitlist_entries` để tra cứu nhanh (`GET /api/my-offers`), theo đúng cách `appointments.patient_id` đã denormalized tương tự trong hệ thống hiện có |
| `status` | varchar(20) | ✗ | Mặc định `'pending'`; CHECK `in ('pending', 'accepted', 'declined', 'expired', 'superseded')` |
| `created_at` | timestamptz | ✗ | `now()` — thời điểm gửi đề xuất |
| `expires_at` | timestamptz | ✗ | `created_at + interval '15 minutes'` (giá trị phút lấy từ `OFFER_TTL_MINUTES`, tính tại thời điểm tạo) |

**Ràng buộc nghiệp vụ → mã**:

| Mã | Quy tắc | Cơ chế | Nguồn |
| --- | --- | --- | --- |
| `OF-BR-01` | Tại một thời điểm, mỗi slot có tối đa một đề xuất `pending` | Unique index từng phần (xem dưới) | spec FR-017 (áp dụng theo slot để tránh đề xuất trùng khi 2 lượt kích hoạt cùng lúc) |
| `OF-BR-02` | Tại một thời điểm, mỗi bệnh nhân có tối đa một đề xuất `pending` (bất kể slot nào) | Unique index từng phần + loại trừ ở câu truy vấn chọn ứng viên | spec FR-017 |
| `OF-BR-03` | Một bệnh nhân đã `declined`/`expired` cho một `slot_id` cụ thể không bao giờ nhận lại đề xuất `pending` mới cho đúng `slot_id` đó | Câu truy vấn chọn ứng viên loại trừ theo lịch sử `appointment_offers` | spec FR-015, Clarifications 2026-10-09 |
| `OF-BR-04` | Đồng ý chỉ thành công nếu `status = 'pending'` VÀ `expires_at > now()` VÀ slot vẫn `available` tại thời điểm xử lý | Transaction + khóa dòng (slot và offer), câu lệnh cập nhật có điều kiện | spec FR-011, FR-012, FR-013, FR-018 |
| `OF-BR-05` | Không tạo đề xuất mới nếu slot bắt đầu trong dưới 30 phút | Kiểm tra trong `offerService.triggerForSlot` trước khi insert | spec FR-009 |

**Unique index (last line of defense, theo Nguyên tắc V — cùng kiểu với `one_active_appointment_per_slot` đã có)**:

```text
create unique index one_pending_offer_per_slot
  on appointment_offers (slot_id) where status = 'pending';

create unique index one_pending_offer_per_patient
  on appointment_offers (patient_id) where status = 'pending';
```

*Hai chỉ mục này là lớp phòng thủ cuối cho `OF-BR-01`/`OF-BR-02`: nếu sweeper và một lệnh hủy lịch
cùng kích hoạt `triggerForSlot` cho cùng slot gần như đồng thời, câu `insert` thứ hai sẽ vi phạm
unique index và bị bắt (mã lỗi Postgres `23505`), xử lý như một no-op — không lộ lỗi 500, không
tạo đề xuất trùng.*

**Vòng đời trạng thái**:

```text
[*] → pending      : offerService.triggerForSlot tạo đề xuất cho ứng viên phù hợp nhất
pending → accepted : bệnh nhân đồng ý, slot vẫn available tại thời điểm xử lý (FR-012)
pending → declined : bệnh nhân từ chối trong hạn (FR-013/014)
pending → expired  : sweeper phát hiện expires_at <= now() mà vẫn pending (FR-014)
pending → superseded : bệnh nhân đồng ý nhưng slot không còn available (một luồng khác đã đổi slot) (FR-013)
accepted, declined, expired, superseded → [*]  (trạng thái cuối, không quay lại 'pending')
```

*`declined` và `expired` đều kích hoạt `offerService.triggerForSlot(slotId)` ngay sau khi chuyển
trạng thái, để chuyển đề xuất cho ứng viên kế tiếp (FR-013). `superseded` không kích hoạt lại —
slot không còn `available` nên không có gì để đề xuất.*

## 3. Quan hệ với dữ liệu hiện có

```mermaid
erDiagram
    PATIENTS ||--o{ WAITLIST_ENTRIES : "đăng ký chờ"
    SPECIALIZATIONS ||--o{ WAITLIST_ENTRIES : "chuyên khoa mong muốn"
    DOCTORS ||--o{ WAITLIST_ENTRIES : "bác sĩ cụ thể (tùy chọn)"
    WAITLIST_ENTRIES ||--o{ APPOINTMENT_OFFERS : "được chọn cho"
    SLOTS ||--o{ APPOINTMENT_OFFERS : "được đề xuất"
    PATIENTS ||--o{ APPOINTMENT_OFFERS : "nhận đề xuất (denormalized)"
    APPOINTMENT_OFFERS ||--o| APPOINTMENTS : "accepted → tạo đúng 1 lịch hẹn (không có FK trực tiếp; liên kết qua slot_id + patient_id + thời điểm)"
```

Không có cột nào của 6 bảng hiện có (`patients`, `users`, `specializations`, `doctors`, `slots`,
`appointments`) bị thêm, sửa hay xóa — đúng theo Nguyên tắc I. `appointment_offers` **không** có
FK trực tiếp tới `appointments`; việc một đề xuất "đã dẫn tới lịch hẹn nào" được xác định bằng
truy vấn join qua `slot_id` + khoảng thời gian, chỉ phục vụ hiển thị cho nhân viên (US4 Scenario 2
— "nhân viên thấy rõ slot đó đã được lấp bởi bệnh nhân nào, qua danh sách chờ"), không phải một
ràng buộc dữ liệu cần thực thi.

## 4. Thuật toán chọn ứng viên (tham khảo, không phải SQL cuối cùng)

Dùng trong `offerService.triggerForSlot(slotId)` — mô tả logic, việc viết SQL/implementation cụ
thể thuộc `/speckit-tasks` + `/speckit-implement`:

1. Đọc slot (khóa dòng `for update`): `doctorId`, `specializationId`, `date`, `startTime`,
   `status`.
2. Nếu `status !== 'available'` → dừng, không làm gì (đã được xử lý bởi luồng khác).
3. Nếu `date + startTime` còn dưới 30 phút kể từ `now()` → dừng, không tạo đề xuất (`OF-BR-05`,
   FR-009).
4. Chọn ứng viên: trong `waitlist_entries` có `status = 'waiting'` và
   `specialization_id = slot.specializationId` và (`doctor_id is null` hoặc
   `doctor_id = slot.doctorId`), loại trừ:
   - bệnh nhân có lịch hẹn khác (`appointments.status in ('booked','confirmed')`) trùng đúng
     `date` + `startTime` với slot này (FR-008);
   - bệnh nhân đã có một `appointment_offers` cho đúng `slot_id` này với `status in ('declined',
     'expired')` (`OF-BR-03`, FR-015);
   - bệnh nhân hiện đang có một `appointment_offers` khác với `status = 'pending'`
     (`OF-BR-02`, FR-017);

   sắp theo `priority` (`urgent` < `high` < `normal`), rồi `waitlist_entries.created_at` tăng dần,
   rồi `waitlist_entries.id` tăng dần (FR-007); lấy dòng đầu tiên.
5. Nếu không có ứng viên → dừng, slot giữ `available` (FR-016).
6. Nếu có → `insert into appointment_offers (...)` với `expires_at = now() + interval
   'OFFER_TTL_MINUTES minutes'`. Nếu insert vi phạm `one_pending_offer_per_slot` hoặc
   `one_pending_offer_per_patient` → bắt lỗi `23505`, coi như no-op (một luồng khác đã xử lý
   trước).

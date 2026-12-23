// Hồi quy — HT-US-04 Đặt lịch · HT-BR-05, 06, 07, 08.
// Khóa hành vi hiện tại của POST /api/appointments trước khi thêm tính năng danh sách chờ
// (tính năng mới chạm đúng luồng giữ chỗ / mở lại slot).
//
// Mọi test chạy trên dữ liệu mẫu đã reset (useServer). Tác dụng phụ được kiểm trực tiếp trong DB bằng sql().

const { test, assert, useServer, api, dbDate, sql, USERS, PATIENT_IDS, SLOTS, APPOINTMENTS } = require("../helpers/harness");
// Cùng instance pool với harness (module đã được cache). CHỈ dùng cho bước "gây lỗi có chủ đích"
// của test giao dịch ở cuối file; dữ liệu được reset lại trước mỗi test nên không rò rỉ.
const { pool } = require("../../server");

useServer();

// ---- Tiện ích nhỏ (chỉ đọc) ----
async function slotRow(id) {
  const rows = await sql(
    `select id, doctor_id as "doctorId", to_char(date, 'YYYY-MM-DD') as date,
            to_char(start_time, 'HH24:MI') as "startTime", to_char(end_time, 'HH24:MI') as "endTime", status
       from slots where id = $1`,
    [id],
  );
  return rows[0] || null;
}

async function appointmentsOfSlot(slotId) {
  return sql(
    `select id, patient_id as "patientId", slot_id as "slotId", status, type
       from appointments where slot_id = $1 order by id`,
    [slotId],
  );
}

async function activeAppointmentsOfSlot(slotId) {
  return sql(
    `select id, patient_id as "patientId", status from appointments
      where slot_id = $1 and status in ('booked', 'confirmed') order by id`,
    [slotId],
  );
}

async function countAppointments() {
  const rows = await sql("select count(*)::int as n from appointments");
  return rows[0].n;
}

async function availableSlotIds() {
  const r = await api("GET", "/api/slots/available", { as: USERS.AN });
  assert.equal(r.status, 200);
  return r.body.data.map((s) => s.id);
}

const book = (as, body) => api("POST", "/api/appointments", { as, body });

// ---------------------------------------------------------------------------

test("[HT-AC-04.1] [HT-BR-05] [HT-BR-06] An đặt slot trống hình thức online ⇒ 201, lịch đã đặt, slot chuyển đã đặt", async () => {
  const today = await dbDate(0);
  const before = await countAppointments();
  assert.ok((await availableSlotIds()).includes(SLOTS.FREE_TODAY), "tiền điều kiện: slot 1 phải đang trống");

  const r = await book(USERS.AN, { slotId: SLOTS.FREE_TODAY, type: "online" });

  assert.equal(r.status, 201);
  const a = r.body.data;
  assert.equal(typeof a.id, "number");
  assert.equal(a.status, "booked");
  assert.equal(a.slotId, SLOTS.FREE_TODAY);
  assert.equal(a.type, "online");
  assert.equal(a.patientId, PATIENT_IDS.AN);
  assert.equal(a.patientName, "Nguyễn Minh An");
  assert.equal(a.doctorId, 1);
  assert.equal(a.date, today);
  assert.equal(a.startTime, "08:00");
  assert.equal(a.endTime, "08:30");

  // DB: đúng 1 lịch mới, đúng chủ, đúng slot; slot đã đặt
  assert.equal(await countAppointments(), before + 1);
  assert.deepEqual(await appointmentsOfSlot(SLOTS.FREE_TODAY), [
    { id: a.id, patientId: PATIENT_IDS.AN, slotId: SLOTS.FREE_TODAY, status: "booked", type: "online" },
  ]);
  assert.equal((await slotRow(SLOTS.FREE_TODAY)).status, "booked");

  // Slot biến mất khỏi danh sách trống (cả danh sách chung lẫn danh sách theo bác sĩ)
  assert.ok(!(await availableSlotIds()).includes(SLOTS.FREE_TODAY));
  const byDoctor = await api("GET", "/api/doctors/1/slots", { as: USERS.AN });
  assert.equal(byDoctor.status, 200);
  assert.ok(!byDoctor.body.data.map((s) => s.id).includes(SLOTS.FREE_TODAY));
});

test("[HT-AC-04.1] [HT-BR-06] lịch thuộc về bệnh nhân đang đăng nhập, bỏ qua patientId gửi trong body", async () => {
  const r = await book(USERS.LINH, { slotId: SLOTS.FREE_TOMORROW, type: "in_person", patientId: PATIENT_IDS.AN });

  assert.equal(r.status, 201);
  assert.equal(r.body.data.patientId, PATIENT_IDS.LINH);
  assert.equal(r.body.data.patientName, "Trần Hà Linh");
  const rows = await appointmentsOfSlot(SLOTS.FREE_TOMORROW);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].patientId, PATIENT_IDS.LINH);
});

test("[HT-AC-04.2] [HT-BR-06] không gửi hình thức khám ⇒ mặc định trực tiếp (in_person)", async () => {
  const r = await book(USERS.AN, { slotId: SLOTS.FREE_TOMORROW });

  assert.equal(r.status, 201);
  assert.equal(r.body.data.type, "in_person");
  assert.equal(r.body.data.status, "booked");
  const rows = await appointmentsOfSlot(SLOTS.FREE_TOMORROW);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].type, "in_person");
  assert.equal((await slotRow(SLOTS.FREE_TOMORROW)).status, "booked");
});

test("[HT-AC-04.7] [HT-BR-06] [CHARACTERIZATION] hình thức khám lạ weird ⇒ vẫn 201 và thành in_person", async () => {
  // HT-GAP-09: type không hợp lệ bị đổi âm thầm thành in_person thay vì báo 400.
  // Nếu tính năng mới cố ý đổi hành vi này, cập nhật test kèm quyết định đã duyệt.
  const r = await book(USERS.AN, { slotId: SLOTS.FREE_TODAY, type: "weird" });

  assert.equal(r.status, 201);
  assert.equal(r.body.data.type, "in_person");
  assert.equal(r.body.data.status, "booked");
  const rows = await appointmentsOfSlot(SLOTS.FREE_TODAY);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].type, "in_person");
  assert.equal((await slotRow(SLOTS.FREE_TODAY)).status, "booked");
});

test("[HT-AC-04.3] [HT-BR-05] [HT-BR-06] đặt slot đã có lịch ⇒ 409, không tạo lịch mới, lịch cũ giữ nguyên", async () => {
  const before = await countAppointments();
  const slotBefore = await slotRow(SLOTS.BOOKED_BY_APPT1);

  for (const [user, slotId] of [
    [USERS.LINH, SLOTS.BOOKED_BY_APPT1], // slot giữ lịch 1 (booked)
    [USERS.AN, SLOTS.BOOKED_BY_APPT1], // chính chủ đặt lại slot của mình
    [USERS.HUY, SLOTS.BOOKED_BY_APPT2], // slot giữ lịch 2 (confirmed)
  ]) {
    const r = await book(user, { slotId, type: "online" });
    assert.equal(r.status, 409, `user ${user} slot ${slotId}`);
    assert.equal(r.body.error, "Khung giờ đã được đặt");
  }

  assert.equal(await countAppointments(), before);
  assert.deepEqual(await slotRow(SLOTS.BOOKED_BY_APPT1), slotBefore);
  assert.equal((await slotRow(SLOTS.BOOKED_BY_APPT2)).status, "booked");
  assert.deepEqual(await appointmentsOfSlot(SLOTS.BOOKED_BY_APPT1), [
    { id: APPOINTMENTS.AN_BOOKED, patientId: PATIENT_IDS.AN, slotId: SLOTS.BOOKED_BY_APPT1, status: "booked", type: "in_person" },
  ]);
  assert.deepEqual(await appointmentsOfSlot(SLOTS.BOOKED_BY_APPT2), [
    { id: APPOINTMENTS.LINH_CONFIRMED, patientId: PATIENT_IDS.LINH, slotId: SLOTS.BOOKED_BY_APPT2, status: "confirmed", type: "online" },
  ]);
});

test("[HT-AC-04.4] [HT-BR-05] không gửi slotId ⇒ 400 Thiếu slotId, không tạo lịch", async () => {
  const before = await countAppointments();

  for (const body of [{}, { type: "online" }]) {
    const r = await book(USERS.AN, body);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal(r.body.error, "Thiếu slotId");
  }

  assert.equal(await countAppointments(), before);
});

test("[HT-BR-05] [HT-BR-06] đặt slot không tồn tại ⇒ 404, không tạo lịch", async () => {
  const before = await countAppointments();

  const r = await book(USERS.AN, { slotId: 9999, type: "online" });

  assert.equal(r.status, 404);
  assert.equal(r.body.error, "Không tìm thấy khung giờ");
  assert.equal(await countAppointments(), before);
  assert.equal((await appointmentsOfSlot(9999)).length, 0);
});

test("[HT-AC-04.6] [HT-BR-03] staff gọi đặt lịch ⇒ 403, slot vẫn trống", async () => {
  const before = await countAppointments();

  for (const staff of [USERS.MAI, USERS.KHANH, USERS.LAN]) {
    const r = await book(staff, { slotId: SLOTS.FREE_TODAY, type: "in_person" });
    assert.equal(r.status, 403, `staff ${staff}`);
    assert.equal(r.body.error, "Không đủ quyền");
  }

  assert.equal(await countAppointments(), before);
  assert.equal((await slotRow(SLOTS.FREE_TODAY)).status, "available");
  assert.ok((await availableSlotIds()).includes(SLOTS.FREE_TODAY));
});

test("[HT-AC-04.5] [HT-BR-07] [HT-BR-08] hai yêu cầu đặt cùng slot cùng lúc ⇒ đúng một 201, một 409", async () => {
  const before = await countAppointments();

  const results = await Promise.all([
    book(USERS.AN, { slotId: SLOTS.FREE_TODAY, type: "in_person" }),
    book(USERS.AN, { slotId: SLOTS.FREE_TODAY, type: "in_person" }),
  ]);

  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const loser = results.find((r) => r.status === 409);
  assert.equal(loser.body.error, "Khung giờ đã được đặt");
  assert.equal(await countAppointments(), before + 1);
  const active = await activeAppointmentsOfSlot(SLOTS.FREE_TODAY);
  assert.equal(active.length, 1);
  assert.equal(active[0].patientId, PATIENT_IDS.AN);
  assert.equal((await slotRow(SLOTS.FREE_TODAY)).status, "booked");
});

test("[HT-BR-08] [HT-BR-07] An và Linh đặt cùng một slot cùng lúc (5 vòng) ⇒ mỗi vòng đúng một 201, một 409, không 500", async () => {
  // 5 slot trống khác nhau theo seed ⇒ 5 vòng độc lập, không cần reset giữa các vòng.
  const rounds = [SLOTS.FREE_TODAY, SLOTS.FREE_TOMORROW, 4, 5, 6];
  const before = await countAppointments();

  for (const slotId of rounds) {
    const [rAn, rLinh] = await Promise.all([
      book(USERS.AN, { slotId, type: "in_person" }),
      book(USERS.LINH, { slotId, type: "online" }),
    ]);
    const statuses = [rAn.status, rLinh.status];
    assert.deepEqual([...statuses].sort(), [201, 409], `slot ${slotId}: ${statuses}`);

    const winner = rAn.status === 201 ? { r: rAn, patientId: PATIENT_IDS.AN } : { r: rLinh, patientId: PATIENT_IDS.LINH };
    const loser = rAn.status === 201 ? rLinh : rAn;
    assert.equal(loser.body.error, "Khung giờ đã được đặt");
    assert.equal(winner.r.body.data.patientId, winner.patientId);

    const active = await activeAppointmentsOfSlot(slotId);
    assert.equal(active.length, 1, `slot ${slotId} phải có đúng 1 lịch hoạt động`);
    assert.equal(active[0].id, winner.r.body.data.id);
    assert.equal(active[0].patientId, winner.patientId);
    assert.equal((await slotRow(slotId)).status, "booked");
  }

  assert.equal(await countAppointments(), before + rounds.length);
});

test("[HT-BR-07] sau khi hủy, slot đặt lại được (lịch đã hủy không tính là đang hoạt động)", async () => {
  const cancel = await api("POST", `/api/appointments/${APPOINTMENTS.AN_BOOKED}/cancel`, { as: USERS.AN, body: {} });
  assert.equal(cancel.status, 200);

  const r = await book(USERS.LINH, { slotId: SLOTS.BOOKED_BY_APPT1, type: "online" });

  assert.equal(r.status, 201);
  assert.equal(r.body.data.patientId, PATIENT_IDS.LINH);
  assert.equal(r.body.data.slotId, SLOTS.BOOKED_BY_APPT1);
  assert.equal(r.body.data.status, "booked");
  assert.deepEqual(await appointmentsOfSlot(SLOTS.BOOKED_BY_APPT1), [
    { id: APPOINTMENTS.AN_BOOKED, patientId: PATIENT_IDS.AN, slotId: SLOTS.BOOKED_BY_APPT1, status: "cancelled", type: "in_person" },
    { id: r.body.data.id, patientId: PATIENT_IDS.LINH, slotId: SLOTS.BOOKED_BY_APPT1, status: "booked", type: "online" },
  ]);
  assert.equal((await slotRow(SLOTS.BOOKED_BY_APPT1)).status, "booked");
});

test("[HT-BR-07] DB có partial unique index one_active_appointment_per_slot (lớp phòng thủ cuối)", async () => {
  const rows = await sql(
    "select tablename, indexdef from pg_indexes where indexname = 'one_active_appointment_per_slot'",
  );
  assert.equal(rows.length, 1, "thiếu chỉ mục one_active_appointment_per_slot");
  const { tablename, indexdef } = rows[0];
  assert.equal(tablename, "appointments");
  assert.match(indexdef, /^CREATE UNIQUE INDEX one_active_appointment_per_slot ON \S*appointments /);
  assert.ok(indexdef.includes("(slot_id)"), indexdef);
  assert.ok(indexdef.includes("WHERE"), indexdef);
  assert.ok(indexdef.includes("'booked'"), indexdef);
  assert.ok(indexdef.includes("'confirmed'"), indexdef);
  assert.ok(!indexdef.includes("'cancelled'"), indexdef);
});

test("[HT-BR-06] [HT-BR-07] chỉ mục duy nhất chặn lịch hoạt động thứ hai và giao dịch hoàn tác việc đổi trạng thái slot", async () => {
  // Gây lỗi có chủ đích: tạo trạng thái lệch "slot còn trống nhưng đã có lịch hoạt động"
  // (đúng tình huống HT-GAP-10 có thể sinh ra). Khi An đặt slot này: bước đổi slot → booked
  // chạy được, bước tạo lịch va chỉ mục duy nhất ⇒ cả giao dịch phải bị hoàn tác.
  // Nếu ai đó bỏ transaction, slot sẽ kẹt ở "booked" và test này đỏ.
  const slotId = SLOTS.FREE_TODAY;
  const { rows } = await pool.query(
    "insert into appointments (patient_id, slot_id, status, type) values ($1, $2, 'booked', 'in_person') returning id",
    [PATIENT_IDS.HUY, slotId],
  );
  const injectedId = rows[0].id;
  const before = await countAppointments();
  assert.equal((await slotRow(slotId)).status, "available");

  const r = await book(USERS.AN, { slotId, type: "online" });

  // Mã lỗi cụ thể (hiện là 500 — HT-GAP-06) không phải điều test này khóa; chỉ khóa "bị từ chối".
  assert.notEqual(r.status, 201);
  assert.ok(r.status >= 400, `status ${r.status}`);
  assert.equal(await countAppointments(), before);
  assert.deepEqual(await activeAppointmentsOfSlot(slotId), [{ id: injectedId, patientId: PATIENT_IDS.HUY, status: "booked" }]);
  assert.equal((await slotRow(slotId)).status, "available", "slot phải được hoàn tác về available");
});

// Hồi quy — HT-US-11 Thêm khung giờ · HT-US-12 Chặn / mở lại khung giờ · HT-BR-14, 15, 16.
// PUT /api/slots/:id là đường đổi slots.status thứ hai (ngoài đặt / hủy) — tính năng danh sách chờ
// dựa vào "slot trở nên trống", nên khóa kỹ quy tắc mở lại / chặn giờ.

const { test, assert, useServer, api, dbDate, sql, USERS, SLOTS, APPOINTMENTS } = require("../helpers/harness");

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

async function countRows(table) {
  const rows = await sql(`select count(*)::int as n from ${table}`);
  return rows[0].n;
}

async function appointmentsOfSlot(slotId) {
  return sql("select id, status from appointments where slot_id = $1 order by id", [slotId]);
}

async function availableSlotIds() {
  const r = await api("GET", "/api/slots/available", { as: USERS.AN });
  assert.equal(r.status, 200);
  return r.body.data.map((s) => s.id);
}

async function availableSlotIdsOfDoctor(doctorId) {
  const r = await api("GET", `/api/doctors/${doctorId}/slots`, { as: USERS.AN });
  assert.equal(r.status, 200);
  return r.body.data.map((s) => s.id);
}

const createSlot = (body, as = USERS.MAI) => api("POST", "/api/slots", { as, body });
const updateSlot = (id, body, as = USERS.MAI) => api("PUT", `/api/slots/${id}`, { as, body });

// ---------------------------------------------------------------- Thêm slot (HT-US-11)

test("[HT-AC-11.1] [HT-BR-14] staff thêm slot ⇒ 201, slot mới còn trống, đúng bác sĩ, ngày, giờ", async () => {
  const date = await dbDate(30);
  const before = await countRows("slots");

  const r = await createSlot({ doctorId: 2, date, startTime: "11:00", endTime: "11:30" });

  assert.equal(r.status, 201);
  const s = r.body.data;
  assert.equal(typeof s.id, "number");
  assert.equal(s.doctorId, 2);
  assert.equal(s.doctorName, "BS. Nguyễn Thu Mai");
  assert.equal(s.date, date);
  assert.equal(s.startTime, "11:00");
  assert.equal(s.endTime, "11:30");
  assert.equal(s.status, "available");

  assert.equal(await countRows("slots"), before + 1);
  assert.deepEqual(await slotRow(s.id), { id: s.id, doctorId: 2, date, startTime: "11:00", endTime: "11:30", status: "available" });
  assert.deepEqual(await appointmentsOfSlot(s.id), []);
  assert.ok((await availableSlotIds()).includes(s.id));
  assert.ok((await availableSlotIdsOfDoctor(2)).includes(s.id));
});

test("[HT-AC-11.1] [HT-BR-14] body gửi status booked ⇒ slot mới vẫn còn trống", async () => {
  const date = await dbDate(31);

  const r = await createSlot({ doctorId: 3, date, startTime: "07:00", endTime: "07:30", status: "booked" });

  assert.equal(r.status, 201);
  assert.equal(r.body.data.status, "available");
  assert.equal((await slotRow(r.body.data.id)).status, "available");
  assert.ok((await availableSlotIds()).includes(r.body.data.id));
});

test("[HT-AC-11.2] [HT-BR-14] thiếu từng trường doctorId/date/startTime/endTime ⇒ 400 Thiếu <tên trường>", async () => {
  const full = { doctorId: 2, date: await dbDate(30), startTime: "11:00", endTime: "11:30" };
  const before = await countRows("slots");

  for (const field of ["doctorId", "date", "startTime", "endTime"]) {
    const body = { ...full };
    delete body[field];
    const r = await createSlot(body);
    assert.equal(r.status, 400, `thiếu ${field}`);
    assert.equal(r.body.error, `Thiếu ${field}`);
  }

  assert.equal(await countRows("slots"), before);
});

test("[HT-AC-11.3] [HT-BR-14] [CHARACTERIZATION] giờ kết thúc trước giờ bắt đầu vẫn tạo được slot", async () => {
  // HT-GAP-05: tạo slot không kiểm tra giá trị (10:00 → 09:00 vẫn được nhận).
  // Nếu tính năng mới cố ý đổi hành vi này, cập nhật test kèm quyết định đã duyệt.
  const date = await dbDate(32);
  const before = await countRows("slots");

  const r = await createSlot({ doctorId: 2, date, startTime: "10:00", endTime: "09:00" });

  assert.equal(r.status, 201);
  assert.equal(r.body.data.startTime, "10:00");
  assert.equal(r.body.data.endTime, "09:00");
  assert.equal(r.body.data.status, "available");
  assert.equal(await countRows("slots"), before + 1);
  assert.deepEqual(await slotRow(r.body.data.id), { id: r.body.data.id, doctorId: 2, date, startTime: "10:00", endTime: "09:00", status: "available" });
});

test("[HT-BR-14] [CHARACTERIZATION] staff tạo được slot ở ngày quá khứ", async () => {
  // HT-GAP-05: tạo slot không kiểm tra giá trị — ngày đã qua vẫn được nhận (slot chỉ bị ẩn khi hiển thị, HT-BR-12).
  // Các test khác cần slot quá khứ đều dựng thẳng trong DB, KHÔNG dựa vào hành vi này.
  // Nếu tính năng mới cố ý đổi hành vi này (từ chối ngày quá khứ), cập nhật test kèm quyết định đã duyệt.
  const yesterday = await dbDate(-1);
  const before = await countRows("slots");

  const r = await createSlot({ doctorId: 1, date: yesterday, startTime: "07:00", endTime: "07:30" });

  assert.equal(r.status, 201);
  assert.equal(r.body.data.date, yesterday);
  assert.equal(r.body.data.status, "available");
  assert.equal(await countRows("slots"), before + 1);
  assert.deepEqual(await slotRow(r.body.data.id), { id: r.body.data.id, doctorId: 1, date: yesterday, startTime: "07:00", endTime: "07:30", status: "available" });
});

test("[HT-BR-14] [HT-BR-03] bệnh nhân thêm slot ⇒ 403, không tạo slot", async () => {
  const before = await countRows("slots");

  const r = await createSlot({ doctorId: 2, date: await dbDate(30), startTime: "11:00", endTime: "11:30" }, USERS.AN);

  assert.equal(r.status, 403);
  assert.equal(r.body.error, "Không đủ quyền");
  assert.equal(await countRows("slots"), before);
});

// ---------------------------------------------------------------- Chặn / mở lại (HT-US-12)

test("[HT-AC-12.1] [HT-BR-16] [HT-BR-15] staff chặn slot trống ⇒ 200 đã đặt, không tạo lịch hẹn, slot biến mất khỏi danh sách trống", async () => {
  const before = await slotRow(SLOTS.FREE_TOMORROW);
  const apptBefore = await countRows("appointments");
  assert.equal(before.status, "available");

  const r = await updateSlot(SLOTS.FREE_TOMORROW, { status: "booked" });

  assert.equal(r.status, 200);
  assert.equal(r.body.data.id, SLOTS.FREE_TOMORROW);
  assert.equal(r.body.data.status, "booked");
  // Trường không gửi giữ nguyên
  assert.equal(r.body.data.startTime, before.startTime);
  assert.equal(r.body.data.endTime, before.endTime);
  assert.equal(r.body.data.date, before.date);

  assert.deepEqual(await slotRow(SLOTS.FREE_TOMORROW), { ...before, status: "booked" });
  assert.equal(await countRows("appointments"), apptBefore);
  assert.deepEqual(await appointmentsOfSlot(SLOTS.FREE_TOMORROW), []);
  assert.ok(!(await availableSlotIds()).includes(SLOTS.FREE_TOMORROW));
  assert.ok(!(await availableSlotIdsOfDoctor(1)).includes(SLOTS.FREE_TOMORROW));
});

test("[HT-AC-12.1] [HT-BR-16] [HT-BR-05] bệnh nhân đặt slot bị chặn ⇒ 409, không tạo lịch", async () => {
  assert.equal((await updateSlot(SLOTS.FREE_TOMORROW, { status: "booked" })).status, 200);
  const apptBefore = await countRows("appointments");

  const r = await api("POST", "/api/appointments", { as: USERS.AN, body: { slotId: SLOTS.FREE_TOMORROW, type: "online" } });

  assert.equal(r.status, 409);
  assert.equal(r.body.error, "Khung giờ đã được đặt");
  assert.equal(await countRows("appointments"), apptBefore);
  assert.deepEqual(await appointmentsOfSlot(SLOTS.FREE_TOMORROW), []);
  assert.equal((await slotRow(SLOTS.FREE_TOMORROW)).status, "booked");
});

test("[HT-BR-16] [HT-BR-15] mở lại slot bị chặn (không có lịch) ⇒ 200 còn trống, đặt lại được", async () => {
  assert.equal((await updateSlot(SLOTS.FREE_TOMORROW, { status: "booked" })).status, 200);

  const r = await updateSlot(SLOTS.FREE_TOMORROW, { status: "available" });

  assert.equal(r.status, 200);
  assert.equal(r.body.data.status, "available");
  assert.equal((await slotRow(SLOTS.FREE_TOMORROW)).status, "available");
  assert.ok((await availableSlotIds()).includes(SLOTS.FREE_TOMORROW));
  const book = await api("POST", "/api/appointments", { as: USERS.AN, body: { slotId: SLOTS.FREE_TOMORROW } });
  assert.equal(book.status, 201);
});

test("[HT-AC-12.2] [HT-BR-15] mở lại slot đang có lịch đã đặt ⇒ 409, slot và lịch không đổi (kể cả trường giờ gửi kèm)", async () => {
  const before = await slotRow(SLOTS.BOOKED_BY_APPT1);

  for (const body of [{ status: "available" }, { status: "available", startTime: "07:00", endTime: "07:30" }]) {
    const r = await updateSlot(SLOTS.BOOKED_BY_APPT1, body);
    assert.equal(r.status, 409, JSON.stringify(body));
    assert.equal(r.body.error, "Không thể mở lại khung giờ đang có lịch hẹn");
  }

  assert.deepEqual(await slotRow(SLOTS.BOOKED_BY_APPT1), before);
  assert.equal(before.status, "booked");
  assert.deepEqual(await appointmentsOfSlot(SLOTS.BOOKED_BY_APPT1), [{ id: APPOINTMENTS.AN_BOOKED, status: "booked" }]);
  assert.ok(!(await availableSlotIds()).includes(SLOTS.BOOKED_BY_APPT1));
});

test("[HT-AC-12.2] [HT-BR-15] mở lại slot đang có lịch đã xác nhận ⇒ 409, slot và lịch không đổi", async () => {
  const before = await slotRow(SLOTS.BOOKED_BY_APPT2);

  const r = await updateSlot(SLOTS.BOOKED_BY_APPT2, { status: "available" }, USERS.KHANH);

  assert.equal(r.status, 409);
  assert.equal(r.body.error, "Không thể mở lại khung giờ đang có lịch hẹn");
  assert.deepEqual(await slotRow(SLOTS.BOOKED_BY_APPT2), before);
  assert.deepEqual(await appointmentsOfSlot(SLOTS.BOOKED_BY_APPT2), [{ id: APPOINTMENTS.LINH_CONFIRMED, status: "confirmed" }]);
});

test("[HT-AC-12.3] [HT-BR-15] sau khi hủy lịch, staff mở lại slot ⇒ 200 còn trống", async () => {
  assert.equal((await api("POST", `/api/appointments/${APPOINTMENTS.AN_BOOKED}/cancel`, { as: USERS.MAI, body: {} })).status, 200);
  // Chặn lại trước để lần mở lại thật sự đổi trạng thái (booked → available)
  assert.equal((await updateSlot(SLOTS.BOOKED_BY_APPT1, { status: "booked" })).status, 200);

  const r = await updateSlot(SLOTS.BOOKED_BY_APPT1, { status: "available" });

  assert.equal(r.status, 200);
  assert.equal(r.body.data.id, SLOTS.BOOKED_BY_APPT1);
  assert.equal(r.body.data.status, "available");
  assert.equal((await slotRow(SLOTS.BOOKED_BY_APPT1)).status, "available");
  assert.deepEqual(await appointmentsOfSlot(SLOTS.BOOKED_BY_APPT1), [{ id: APPOINTMENTS.AN_BOOKED, status: "cancelled" }]);
  assert.ok((await availableSlotIds()).includes(SLOTS.BOOKED_BY_APPT1));
});

test("[HT-AC-12.4] [HT-BR-15] trạng thái slot không hợp lệ ⇒ 400, slot không đổi", async () => {
  const before = await slotRow(SLOTS.FREE_TOMORROW);

  for (const status of ["cancelled", "blocked", "AVAILABLE", "confirmed"]) {
    const r = await updateSlot(SLOTS.FREE_TOMORROW, { status, startTime: "07:00" });
    assert.equal(r.status, 400, status);
    assert.equal(r.body.error, "Trạng thái slot không hợp lệ");
  }

  assert.deepEqual(await slotRow(SLOTS.FREE_TOMORROW), before);
});

test("[HT-AC-12.5] [HT-BR-15] sửa slot không tồn tại hoặc mã không phải số ⇒ 404", async () => {
  const before = await countRows("slots");

  for (const id of ["9999", "abc"]) {
    for (const body of [{ status: "booked" }, { status: "available" }, { startTime: "07:00" }]) {
      const r = await updateSlot(id, body);
      assert.equal(r.status, 404, `${id} ${JSON.stringify(body)}`);
      assert.equal(r.body.error, "Không tìm thấy khung giờ");
    }
  }

  assert.equal(await countRows("slots"), before);
});

test("[HT-BR-15] sửa giờ bắt đầu ⇒ giờ kết thúc, trạng thái, ngày, bác sĩ giữ nguyên", async () => {
  const before = await slotRow(SLOTS.FREE_TOMORROW);

  const r = await updateSlot(SLOTS.FREE_TOMORROW, { startTime: "09:15" });

  assert.equal(r.status, 200);
  assert.equal(r.body.data.startTime, "09:15");
  assert.equal(r.body.data.endTime, before.endTime);
  assert.equal(r.body.data.status, before.status);
  assert.deepEqual(await slotRow(SLOTS.FREE_TOMORROW), { ...before, startTime: "09:15" });

  const r2 = await updateSlot(SLOTS.FREE_TOMORROW, { endTime: "09:45" });
  assert.equal(r2.status, 200);
  assert.deepEqual(await slotRow(SLOTS.FREE_TOMORROW), { ...before, startTime: "09:15", endTime: "09:45" });
});

test("[HT-BR-15] [HT-BR-16] chỉ sửa giờ của slot bị chặn ⇒ 200, slot vẫn đã đặt (không tự mở lại)", async () => {
  const blocked = await updateSlot(SLOTS.FREE_TOMORROW, { status: "booked" });
  assert.equal(blocked.status, 200, `tiền điều kiện: chặn slot 3: ${blocked.text}`);
  const before = await slotRow(SLOTS.FREE_TOMORROW);
  assert.equal(before.status, "booked");

  const r = await updateSlot(SLOTS.FREE_TOMORROW, { startTime: "09:05" });

  assert.equal(r.status, 200);
  assert.equal(r.body.data.startTime, "09:05");
  assert.equal(r.body.data.status, "booked");
  assert.deepEqual(await slotRow(SLOTS.FREE_TOMORROW), { ...before, startTime: "09:05" });
  assert.ok(!(await availableSlotIds()).includes(SLOTS.FREE_TOMORROW), "slot bị chặn không được hiện lại trong danh sách trống");
  assert.deepEqual(await appointmentsOfSlot(SLOTS.FREE_TOMORROW), []);
});

test("[HT-BR-15] chỉ sửa giờ của slot đang giữ lịch ⇒ 200, slot vẫn đã đặt, lịch giữ nguyên, đúng một lịch hoạt động", async () => {
  const before = await slotRow(SLOTS.BOOKED_BY_APPT1);
  assert.equal(before.status, "booked");

  const r = await updateSlot(SLOTS.BOOKED_BY_APPT1, { startTime: "08:35" });

  assert.equal(r.status, 200);
  assert.equal(r.body.data.startTime, "08:35");
  assert.equal(r.body.data.status, "booked");
  assert.deepEqual(await slotRow(SLOTS.BOOKED_BY_APPT1), { ...before, startTime: "08:35" });
  assert.deepEqual(await appointmentsOfSlot(SLOTS.BOOKED_BY_APPT1), [{ id: APPOINTMENTS.AN_BOOKED, status: "booked" }]);
  assert.ok(!(await availableSlotIds()).includes(SLOTS.BOOKED_BY_APPT1));
  // Slot vẫn "đã đặt" ⇒ người khác không chen vào được (không sinh lịch hoạt động thứ hai)
  const rebook = await api("POST", "/api/appointments", { as: USERS.LINH, body: { slotId: SLOTS.BOOKED_BY_APPT1 } });
  assert.equal(rebook.status, 409);
  assert.equal(rebook.body.error, "Khung giờ đã được đặt");
  assert.deepEqual(await appointmentsOfSlot(SLOTS.BOOKED_BY_APPT1), [{ id: APPOINTMENTS.AN_BOOKED, status: "booked" }]);
});

test("[HT-BR-15] [HT-BR-03] bệnh nhân sửa slot ⇒ 403, slot không đổi", async () => {
  const before = await slotRow(SLOTS.FREE_TOMORROW);

  const r = await updateSlot(SLOTS.FREE_TOMORROW, { status: "booked" }, USERS.AN);

  assert.equal(r.status, 403);
  assert.equal(r.body.error, "Không đủ quyền");
  assert.deepEqual(await slotRow(SLOTS.FREE_TOMORROW), before);
});

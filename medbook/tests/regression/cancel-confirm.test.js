// Hồi quy — HT-US-06 Hủy lịch của tôi · HT-US-08 Xác nhận lịch · HT-US-09 Staff hủy lịch · HT-BR-09, 10.
// Luồng hủy lịch ⇒ slot trống lại chính là điểm tính năng danh sách chờ sẽ móc vào: khóa kỹ tác dụng phụ trên DB.

const { test, assert, useServer, api, sql, USERS, PATIENT_IDS, SLOTS, APPOINTMENTS } = require("../helpers/harness");

useServer();

// ---- Tiện ích nhỏ (chỉ đọc) ----
async function appointmentRow(id) {
  const rows = await sql(
    `select id, patient_id as "patientId", slot_id as "slotId", status, type
       from appointments where id = $1`,
    [id],
  );
  return rows[0] || null;
}

async function slotStatus(id) {
  const rows = await sql("select status from slots where id = $1", [id]);
  return rows[0] ? rows[0].status : null;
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

const cancel = (id, as) => api("POST", `/api/appointments/${id}/cancel`, { as, body: {} });
const confirm = (id, as) => api("POST", `/api/appointments/${id}/confirm`, { as, body: {} });

const APPT1 = { id: APPOINTMENTS.AN_BOOKED, patientId: PATIENT_IDS.AN, slotId: SLOTS.BOOKED_BY_APPT1, type: "in_person" };
const APPT2 = { id: APPOINTMENTS.LINH_CONFIRMED, patientId: PATIENT_IDS.LINH, slotId: SLOTS.BOOKED_BY_APPT2, type: "online" };

// ---------------------------------------------------------------- Hủy (bệnh nhân)

test("[HT-AC-06.1] [HT-BR-09] bệnh nhân hủy lịch của mình ⇒ 200, lịch đã hủy, slot trống lại và hiện trong danh sách trống", async () => {
  const before = await countAppointments();
  assert.ok(!(await availableSlotIds()).includes(SLOTS.BOOKED_BY_APPT1), "tiền điều kiện: slot 2 chưa trống");

  const r = await cancel(APPOINTMENTS.AN_BOOKED, USERS.AN);

  assert.equal(r.status, 200);
  assert.equal(r.body.data.id, APPOINTMENTS.AN_BOOKED);
  assert.equal(r.body.data.status, "cancelled");
  assert.equal(r.body.data.patientId, PATIENT_IDS.AN);
  assert.equal(r.body.data.slotId, SLOTS.BOOKED_BY_APPT1);

  // DB: lịch chuyển cancelled (không bị xóa), slot về available, không sinh dòng mới
  assert.deepEqual(await appointmentRow(APPOINTMENTS.AN_BOOKED), { ...APPT1, status: "cancelled" });
  assert.equal(await slotStatus(SLOTS.BOOKED_BY_APPT1), "available");
  assert.equal(await countAppointments(), before);

  assert.ok((await availableSlotIds()).includes(SLOTS.BOOKED_BY_APPT1));
  const byDoctor = await api("GET", "/api/doctors/1/slots", { as: USERS.LINH });
  assert.equal(byDoctor.status, 200);
  assert.ok(byDoctor.body.data.map((s) => s.id).includes(SLOTS.BOOKED_BY_APPT1));

  // Lịch khác không bị ảnh hưởng
  assert.deepEqual(await appointmentRow(APPOINTMENTS.LINH_CONFIRMED), { ...APPT2, status: "confirmed" });
  assert.equal(await slotStatus(SLOTS.BOOKED_BY_APPT2), "booked");
});

test("[HT-AC-06.2] [HT-BR-09] bệnh nhân hủy lịch của người khác ⇒ 403, lịch và slot không đổi", async () => {
  for (const [user, appt] of [
    [USERS.AN, APPOINTMENTS.LINH_CONFIRMED], // An hủy lịch của Linh
    [USERS.LINH, APPOINTMENTS.AN_BOOKED], // Linh hủy lịch của An
    [USERS.HUY, APPOINTMENTS.AN_BOOKED], // bệnh nhân không có lịch nào
  ]) {
    const r = await cancel(appt, user);
    assert.equal(r.status, 403, `user ${user} hủy lịch ${appt}`);
    assert.equal(r.body.error, "Không đủ quyền");
  }

  assert.deepEqual(await appointmentRow(APPOINTMENTS.AN_BOOKED), { ...APPT1, status: "booked" });
  assert.deepEqual(await appointmentRow(APPOINTMENTS.LINH_CONFIRMED), { ...APPT2, status: "confirmed" });
  assert.equal(await slotStatus(SLOTS.BOOKED_BY_APPT1), "booked");
  assert.equal(await slotStatus(SLOTS.BOOKED_BY_APPT2), "booked");
  const free = await availableSlotIds();
  assert.ok(!free.includes(SLOTS.BOOKED_BY_APPT1));
  assert.ok(!free.includes(SLOTS.BOOKED_BY_APPT2));
});

test("[HT-AC-06.3] [HT-BR-09] hủy lịch đã hủy ⇒ 409, không mở lại slot đã có người khác đặt", async () => {
  const first = await cancel(APPOINTMENTS.AN_BOOKED, USERS.AN);
  assert.equal(first.status, 200);
  // Linh đặt ngay slot vừa trống ⇒ slot 2 lại đang có lịch hoạt động
  const rebook = await api("POST", "/api/appointments", { as: USERS.LINH, body: { slotId: SLOTS.BOOKED_BY_APPT1 } });
  assert.equal(rebook.status, 201);

  // Hủy lần nữa (bởi chủ lịch, và bởi staff) ⇒ 409; "đã hủy" là trạng thái cuối
  for (const user of [USERS.AN, USERS.MAI]) {
    const r = await cancel(APPOINTMENTS.AN_BOOKED, user);
    assert.equal(r.status, 409, `user ${user}`);
    assert.equal(r.body.error, "Lịch hẹn đã bị hủy");
  }

  assert.equal((await appointmentRow(APPOINTMENTS.AN_BOOKED)).status, "cancelled");
  // Nếu bỏ kiểm "đã hủy", lần hủy thứ hai sẽ đặt slot về available dù lịch của Linh vẫn hoạt động
  assert.equal(await slotStatus(SLOTS.BOOKED_BY_APPT1), "booked");
  assert.equal((await appointmentRow(rebook.body.data.id)).status, "booked");
  assert.ok(!(await availableSlotIds()).includes(SLOTS.BOOKED_BY_APPT1));
});

test("[HT-AC-06.4] [HT-BR-09] hủy lịch không tồn tại ⇒ 404, dữ liệu không đổi", async () => {
  const before = await countAppointments();

  for (const user of [USERS.AN, USERS.MAI]) {
    const r = await cancel(9999, user);
    assert.equal(r.status, 404, `user ${user}`);
    assert.equal(r.body.error, "Không tìm thấy lịch hẹn");
  }

  assert.equal(await countAppointments(), before);
  assert.equal((await appointmentRow(APPOINTMENTS.AN_BOOKED)).status, "booked");
  assert.equal((await appointmentRow(APPOINTMENTS.LINH_CONFIRMED)).status, "confirmed");
});

test("[HT-AC-06.6] [HT-BR-09] [CHARACTERIZATION] bệnh nhân vẫn hủy được lịch đã xác nhận của mình", async () => {
  // HT-GAP-19: ý định chưa rõ — bệnh nhân hủy được cả lịch đã xác nhận (chỉ lịch đã hủy bị chặn).
  // Nếu tính năng mới cố ý đổi hành vi này, cập nhật test kèm quyết định đã duyệt.
  const r = await cancel(APPOINTMENTS.LINH_CONFIRMED, USERS.LINH);

  assert.equal(r.status, 200);
  assert.equal(r.body.data.id, APPOINTMENTS.LINH_CONFIRMED);
  assert.equal(r.body.data.status, "cancelled");
  assert.deepEqual(await appointmentRow(APPOINTMENTS.LINH_CONFIRMED), { ...APPT2, status: "cancelled" });
  assert.equal(await slotStatus(SLOTS.BOOKED_BY_APPT2), "available");
  assert.ok((await availableSlotIds()).includes(SLOTS.BOOKED_BY_APPT2));
});

// ---------------------------------------------------------------- Xác nhận (staff)

test("[HT-AC-08.1] [HT-BR-10] staff xác nhận lịch đang chờ ⇒ 200, lịch đã xác nhận, slot vẫn đã đặt", async () => {
  const r = await confirm(APPOINTMENTS.AN_BOOKED, USERS.MAI);

  assert.equal(r.status, 200);
  assert.equal(r.body.data.id, APPOINTMENTS.AN_BOOKED);
  assert.equal(r.body.data.status, "confirmed");
  assert.equal(r.body.data.patientId, PATIENT_IDS.AN);
  assert.equal(r.body.data.slotId, SLOTS.BOOKED_BY_APPT1);
  assert.deepEqual(await appointmentRow(APPOINTMENTS.AN_BOOKED), { ...APPT1, status: "confirmed" });
  assert.equal(await slotStatus(SLOTS.BOOKED_BY_APPT1), "booked");
});

test("[HT-AC-08.2] [HT-BR-10] xác nhận lịch đã hủy ⇒ 409, lịch vẫn đã hủy, slot vẫn trống", async () => {
  assert.equal((await cancel(APPOINTMENTS.AN_BOOKED, USERS.AN)).status, 200);

  const r = await confirm(APPOINTMENTS.AN_BOOKED, USERS.MAI);

  assert.equal(r.status, 409);
  assert.equal(r.body.error, "Chỉ xác nhận được lịch đang chờ xác nhận");
  assert.equal((await appointmentRow(APPOINTMENTS.AN_BOOKED)).status, "cancelled");
  assert.equal(await slotStatus(SLOTS.BOOKED_BY_APPT1), "available");
});

test("[HT-BR-10] xác nhận lịch đã xác nhận ⇒ 409, lịch giữ nguyên", async () => {
  const r = await confirm(APPOINTMENTS.LINH_CONFIRMED, USERS.KHANH);

  assert.equal(r.status, 409);
  assert.equal(r.body.error, "Chỉ xác nhận được lịch đang chờ xác nhận");
  assert.deepEqual(await appointmentRow(APPOINTMENTS.LINH_CONFIRMED), { ...APPT2, status: "confirmed" });
  assert.equal(await slotStatus(SLOTS.BOOKED_BY_APPT2), "booked");
});

test("[HT-AC-08.3] [HT-BR-10] [CHARACTERIZATION] xác nhận lịch không tồn tại ⇒ 409 (không phải 404)", async () => {
  // HT-GAP-08: lịch không tồn tại trả 409 cùng thông báo "không xác nhận được" thay vì 404.
  // Nếu tính năng mới cố ý đổi hành vi này, cập nhật test kèm quyết định đã duyệt.
  const before = await countAppointments();

  const r = await confirm(9999, USERS.MAI);

  assert.equal(r.status, 409);
  assert.equal(r.body.error, "Chỉ xác nhận được lịch đang chờ xác nhận");
  assert.equal(await countAppointments(), before);
});

test("[HT-BR-10] [HT-BR-03] bệnh nhân gọi xác nhận lịch ⇒ 403, lịch vẫn chờ xác nhận", async () => {
  const r = await confirm(APPOINTMENTS.AN_BOOKED, USERS.AN);

  assert.equal(r.status, 403);
  assert.equal(r.body.error, "Không đủ quyền");
  assert.deepEqual(await appointmentRow(APPOINTMENTS.AN_BOOKED), { ...APPT1, status: "booked" });
});

// ---------------------------------------------------------------- Hủy (staff)

test("[HT-AC-09.1] [HT-BR-09] staff hủy lịch của bệnh nhân bất kỳ (đã đặt và đã xác nhận) ⇒ 200, slot trống lại", async () => {
  const before = await countAppointments();

  const r1 = await cancel(APPOINTMENTS.AN_BOOKED, USERS.MAI); // lịch booked của An
  const r2 = await cancel(APPOINTMENTS.LINH_CONFIRMED, USERS.KHANH); // lịch confirmed của Linh

  for (const [r, id, patientId] of [
    [r1, APPOINTMENTS.AN_BOOKED, PATIENT_IDS.AN],
    [r2, APPOINTMENTS.LINH_CONFIRMED, PATIENT_IDS.LINH],
  ]) {
    assert.equal(r.status, 200, `lịch ${id}`);
    assert.equal(r.body.data.id, id);
    assert.equal(r.body.data.status, "cancelled");
    assert.equal(r.body.data.patientId, patientId);
  }

  assert.deepEqual(await appointmentRow(APPOINTMENTS.AN_BOOKED), { ...APPT1, status: "cancelled" });
  assert.deepEqual(await appointmentRow(APPOINTMENTS.LINH_CONFIRMED), { ...APPT2, status: "cancelled" });
  assert.equal(await slotStatus(SLOTS.BOOKED_BY_APPT1), "available");
  assert.equal(await slotStatus(SLOTS.BOOKED_BY_APPT2), "available");
  assert.equal(await countAppointments(), before);
  const free = await availableSlotIds();
  assert.ok(free.includes(SLOTS.BOOKED_BY_APPT1));
  assert.ok(free.includes(SLOTS.BOOKED_BY_APPT2));
});

// ---------------------------------------------------------------- Đồng thời (HT-BR-09 khóa dòng, HT-BR-10 câu lệnh có điều kiện)

// Các slot còn trống theo seed: mỗi vòng dùng một slot riêng ⇒ các vòng độc lập, không cần reset giữa vòng.
const FREE_SLOTS = [1, 3, 4, 5, 6, 8, 9, 10, 11, 12];

/** Tiền điều kiện của một vòng: An đặt (qua API) một slot trống ⇒ một lịch booked mới. */
async function bookAsAn(slotId) {
  const r = await api("POST", "/api/appointments", { as: USERS.AN, body: { slotId } });
  assert.equal(r.status, 201, `tiền điều kiện: An đặt slot ${slotId}: ${r.text}`);
  assert.equal(r.body.data.status, "booked");
  return r.body.data.id;
}

test("[HT-BR-09] hai yêu cầu hủy cùng một lịch cùng lúc (bệnh nhân và staff, 10 vòng) ⇒ mỗi vòng đúng một 200, một 409 Lịch hẹn đã bị hủy", async () => {
  // Khóa dòng lịch hẹn (select ... for update trong giao dịch) buộc yêu cầu thứ hai chờ, rồi thấy "đã hủy" ⇒ 409.
  // Bỏ khóa hoặc bỏ giao dịch ⇒ cả hai cùng đọc "booked" và cùng trả 200 (đã thấy [200, 200]).
  for (const slotId of FREE_SLOTS) {
    const id = await bookAsAn(slotId);

    const results = await Promise.all([cancel(id, USERS.AN), cancel(id, USERS.MAI)]);

    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409], `slot ${slotId}, lịch ${id}: ${results.map((r) => r.status)}`);
    const winner = results.find((r) => r.status === 200);
    const loser = results.find((r) => r.status === 409);
    assert.equal(winner.body.data.id, id);
    assert.equal(winner.body.data.status, "cancelled");
    assert.equal(loser.body.error, "Lịch hẹn đã bị hủy");
    assert.equal((await appointmentRow(id)).status, "cancelled");
    assert.equal(await slotStatus(slotId), "available");
  }

  assert.ok((await availableSlotIds()).includes(FREE_SLOTS[0]));
});

test("[HT-BR-10] [HT-BR-09] xác nhận và hủy cùng một lịch cùng lúc (10 vòng) ⇒ cuối cùng luôn đã hủy và slot trống, không bao giờ đã xác nhận mà slot trống", async () => {
  // Hủy luôn thắng: nếu xác nhận chạy trước thì lịch confirmed vẫn hủy được (HT-AC-06.6 / HT-AC-09.1);
  // nếu hủy chạy trước thì xác nhận gặp lịch đã hủy ⇒ 409. Không có trạng thái lệch
  // "lịch confirmed nhưng slot available" — điều HT-BR-10 dựa vào câu lệnh update có điều kiện để bảo đảm.
  // Đổi thứ tự gửi giữa các vòng để phủ cả hai kiểu xen kẽ.
  for (const [i, slotId] of FREE_SLOTS.entries()) {
    const id = await bookAsAn(slotId);

    const confirmFirst = i % 2 === 0;
    const [rConfirm, rCancel] = confirmFirst
      ? await Promise.all([confirm(id, USERS.MAI), cancel(id, USERS.AN)])
      : await Promise.all([cancel(id, USERS.AN), confirm(id, USERS.MAI)]).then(([c, k]) => [k, c]);

    assert.equal(rCancel.status, 200, `slot ${slotId}, lịch ${id}: hủy ⇒ ${rCancel.status} ${rCancel.text}`);
    assert.equal(rCancel.body.data.status, "cancelled");
    assert.ok([200, 409].includes(rConfirm.status), `slot ${slotId}, lịch ${id}: xác nhận ⇒ ${rConfirm.status} ${rConfirm.text}`);
    if (rConfirm.status === 409) assert.equal(rConfirm.body.error, "Chỉ xác nhận được lịch đang chờ xác nhận");

    const status = (await appointmentRow(id)).status;
    const slot = await slotStatus(slotId);
    assert.ok(!(status === "confirmed" && slot === "available"), `slot ${slotId}: trạng thái lệch confirmed + available`);
    assert.equal(status, "cancelled", `slot ${slotId}, lịch ${id}`);
    assert.equal(slot, "available", `slot ${slotId}`);
  }
});

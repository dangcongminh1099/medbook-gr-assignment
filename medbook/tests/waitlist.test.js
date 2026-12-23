const test = require("node:test");
const assert = require("node:assert/strict");
const { app, migrateAndSeed, pool } = require("../server");
const offerService = require("../src/services/offerService");

// Người dùng demo (seed): 1=An (patient 1), 2=Mai (staff), 3=Linh (patient 2),
// 4=Huy (patient 3), 5=Nhi (patient 4), 6=Nam (patient 5).
// Slot 3 = bác sĩ 1 (Tim mạch, chuyên khoa 1), ngày mai 09:00 — luôn ≥ 30 phút nữa.
const STAFF = 2;
const TIM_MACH = 1;
const SLOT = 3;

let server;
let baseUrl;

async function call(userId, method, path, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { "Content-Type": "application/json", "X-Demo-User-Id": String(userId) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

// Test viết theo mã user demo; đổi sang patientId của bảng patients khi gọi API.
const PATIENT_OF_USER = { 1: 1, 3: 2, 4: 3, 5: 4, 6: 5 };
const addEntry = (userId, priority = "normal", doctorId = null, specializationId = TIM_MACH) =>
  call(STAFF, "POST", "/api/waitlist", {
    patientId: PATIENT_OF_USER[userId] ?? userId,
    specializationId,
    doctorId,
    priority,
  });

// Bệnh nhân 1 đặt rồi hủy slot → slot "vừa trống lại", hook sẽ chạy Offer Engine.
async function bookAndCancel(slotId = SLOT, userId = 1) {
  const booked = await call(userId, "POST", "/api/appointments", { slotId });
  assert.equal(booked.status, 201);
  const cancelled = await call(userId, "POST", `/api/appointments/${booked.body.data.id}/cancel`, {});
  assert.equal(cancelled.status, 200);
  return cancelled.body.data;
}

const offersOf = async (userId) => (await call(userId, "GET", "/api/my-offers")).body.data;
const pendingOf = async (userId) => (await offersOf(userId)).find((o) => o.status === "pending");
const slotStatus = async (slotId) =>
  (await pool.query("select status from slots where id = $1", [slotId])).rows[0].status;

test.before(async () => {
  await migrateAndSeed({ reset: true });
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.beforeEach(async () => {
  await migrateAndSeed({ reset: true });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await pool.end();
});

/* ───────────────────────────  US1 — Thêm vào danh sách chờ  ─────────────────────────── */

test("AC-1.1 staff adds patient to waitlist with and without a specific doctor", async () => {
  const any = await addEntry(3, "urgent");
  assert.equal(any.status, 201);
  assert.equal(any.body.data.status, "waiting");
  assert.equal(any.body.data.priority, "urgent");
  assert.equal(any.body.data.doctorId, null);

  const specific = await addEntry(3, "high", 4);
  assert.equal(specific.status, 201);
  assert.equal(specific.body.data.doctorId, 4);
  assert.equal(specific.body.data.specializationId, TIM_MACH);
  assert.ok(specific.body.data.createdAt);
});

test("AC-1.2 duplicate active entry for same specialization and doctor choice is rejected", async () => {
  assert.equal((await addEntry(3, "normal")).status, 201);
  const dup = await addEntry(3, "urgent");
  assert.equal(dup.status, 409);
  assert.match(dup.body.error, /đã có trong danh sách chờ/);
  // Khác lựa chọn bác sĩ thì không phải trùng.
  assert.equal((await addEntry(3, "normal", 1)).status, 201);
});

test("AC-1.2 concurrent duplicate adds produce exactly one entry (WL-BR-01)", async () => {
  const results = await Promise.all([addEntry(3, "normal"), addEntry(3, "normal")]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
});

test("AC-1.3 patient can leave the waitlist and is then ignored for new slots", async () => {
  const entry = (await addEntry(3, "urgent")).body.data;
  const left = await call(3, "DELETE", `/api/waitlist/${entry.id}`);
  assert.equal(left.status, 200);
  assert.equal(left.body.data.status, "left");

  await bookAndCancel();
  assert.equal(await pendingOf(3), undefined);
});

test("AC-1.3 patient lists only their own waiting entries and can leave through them", async () => {
  const mine = (await addEntry(3, "high")).body.data;
  await addEntry(4, "normal");

  const listed = await call(3, "GET", "/api/my-waitlist");
  assert.equal(listed.status, 200);
  assert.deepEqual(listed.body.data.map((e) => e.id), [mine.id]);
  assert.deepEqual((await call(STAFF, "GET", "/api/my-waitlist")).body.data, []);

  await call(3, "DELETE", `/api/waitlist/${mine.id}`);
  assert.deepEqual((await call(3, "GET", "/api/my-waitlist")).body.data, []);
});

test("AC-1.3 leaving twice is rejected; leaving someone else's entry is forbidden", async () => {
  const entry = (await addEntry(3)).body.data;
  assert.equal((await call(4, "DELETE", `/api/waitlist/${entry.id}`)).status, 403);
  assert.equal((await call(3, "DELETE", `/api/waitlist/${entry.id}`)).status, 200);
  assert.equal((await call(3, "DELETE", `/api/waitlist/${entry.id}`)).status, 409);
  assert.equal((await call(3, "DELETE", "/api/waitlist/9999")).status, 404);
});

test("AC-1.1 validation and authorization errors on adding to waitlist", async () => {
  assert.equal((await call(STAFF, "POST", "/api/waitlist", { patientId: 3 })).status, 400);
  assert.equal((await addEntry(3, "critical")).status, 400);
  // WL-BR-02: bác sĩ 2 là Da liễu, không thuộc Tim mạch.
  const wrongDoctor = await addEntry(3, "normal", 2);
  assert.equal(wrongDoctor.status, 400);
  assert.match(wrongDoctor.body.error, /không thuộc chuyên khoa/);
  assert.equal((await addEntry(999, "normal")).status, 404);
  assert.equal((await call(3, "POST", "/api/waitlist", { patientId: 2, specializationId: 1, priority: "normal" })).status, 403);
});

/* ───────────────────────────  US2 — Đề xuất & phản hồi  ─────────────────────────── */

test("AC-2.1 cancelling a booking sends a 15-minute offer to the best waiting patient", async () => {
  await addEntry(3, "high");
  await bookAndCancel();

  const offer = await pendingOf(3);
  assert.ok(offer, "bệnh nhân đang chờ phải nhận được đề xuất");
  assert.equal(offer.slotId, SLOT);
  assert.ok(offer.secondsLeft > 14 * 60 && offer.secondsLeft <= 15 * 60);
});

test("AC-2.1 a waiting patient who chose another doctor is not a candidate (FR-007)", async () => {
  await addEntry(3, "urgent", 4); // chỉ muốn bác sĩ 4; slot 3 thuộc bác sĩ 1
  await addEntry(4, "normal"); // bất kỳ bác sĩ Tim mạch
  await bookAndCancel();

  assert.equal(await pendingOf(3), undefined);
  assert.ok(await pendingOf(4));
});

test("AC-2.1 ranking is priority, then waiting time, then entry id (FR-007)", async () => {
  const normal = (await addEntry(3, "normal")).body.data;
  const high = (await addEntry(4, "high")).body.data;
  const urgent = (await addEntry(5, "urgent")).body.data;
  assert.ok(normal.id < high.id && high.id < urgent.id);

  await bookAndCancel();
  assert.ok(await pendingOf(5), "urgent được xét trước dù đăng ký sau");
  assert.equal(await pendingOf(3), undefined);
  assert.equal(await pendingOf(4), undefined);
});

test("AC-2.1 tie on priority and time falls back to lowest entry id (FR-007)", async () => {
  await addEntry(3, "high");
  await addEntry(4, "high");
  await pool.query("update waitlist_entries set created_at = '2026-01-01T00:00:00Z'");
  await bookAndCancel();
  assert.ok(await pendingOf(3));
  assert.equal(await pendingOf(4), undefined);
});

test("AC-2.1 staff reopening a slot also triggers the Offer Engine (FR-006)", async () => {
  await addEntry(3, "normal");
  assert.equal((await call(STAFF, "PUT", `/api/slots/${SLOT}`, { status: "booked" })).status, 200);
  assert.equal(await pendingOf(3), undefined);
  assert.equal((await call(STAFF, "PUT", `/api/slots/${SLOT}`, { status: "available" })).status, 200);
  assert.ok(await pendingOf(3));
});

test("AC-2.2 accepting an offer books the slot and fulfils the waitlist entry", async () => {
  const entry = (await addEntry(3, "high")).body.data;
  await bookAndCancel();
  const offer = await pendingOf(3);

  const accepted = await call(3, "POST", `/api/offers/${offer.id}/accept`, {});
  assert.equal(accepted.status, 201);
  assert.equal(accepted.body.data.slotId, SLOT);
  assert.equal(accepted.body.data.patientId, 2);
  assert.equal(accepted.body.data.type, "in_person");
  assert.equal(await slotStatus(SLOT), "booked");

  const rows = (await pool.query("select status from waitlist_entries where id = $1", [entry.id])).rows;
  assert.equal(rows[0].status, "fulfilled");
  assert.equal((await offersOf(3))[0].status, "accepted");
});

test("AC-2.3 empty waitlist: no offer is created and the slot stays bookable", async () => {
  await bookAndCancel();
  const count = (await pool.query("select count(*)::int as n from appointment_offers")).rows[0].n;
  assert.equal(count, 0);
  assert.equal(await slotStatus(SLOT), "available");
  assert.equal((await call(4, "POST", "/api/appointments", { slotId: SLOT })).status, 201);
});

test("AC-2.4 a candidate with a clashing appointment is skipped for the next one (FR-008)", async () => {
  // Bệnh nhân 2 (Linh) giữ chỗ slot 5 (ngày mai 10:30); tạo slot Tim mạch trùng đúng ngày giờ.
  assert.equal((await call(3, "POST", "/api/appointments", { slotId: 5 })).status, 201);
  const clash = await pool.query(
    `insert into slots (doctor_id, date, start_time, end_time)
     select 1, date, start_time, end_time from slots where id = 5 returning id`,
  );
  const clashSlot = clash.rows[0].id;

  await addEntry(3, "urgent");
  await addEntry(4, "normal");
  await bookAndCancel(clashSlot);

  assert.equal(await pendingOf(3), undefined, "Linh trùng giờ nên bị loại");
  assert.ok(await pendingOf(4));
});

test("AC-2.5 two simultaneous accepts of one offer: exactly one succeeds (FR-018)", async () => {
  await addEntry(3, "high");
  await bookAndCancel();
  const offer = await pendingOf(3);

  const results = await Promise.all([
    call(3, "POST", `/api/offers/${offer.id}/accept`, {}),
    call(3, "POST", `/api/offers/${offer.id}/accept`, {}),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const failed = results.find((r) => r.status === 409);
  assert.match(failed.body.error, /hết hạn hoặc không còn hiệu lực/);
  const active = (await pool.query(
    "select count(*)::int as n from appointments where slot_id = $1 and status in ('booked','confirmed')",
    [SLOT],
  )).rows[0].n;
  assert.equal(active, 1);
});

test("AC-2.6 no offer when the slot starts in under 30 minutes (FR-009)", async () => {
  const soon = await pool.query(
    `insert into slots (doctor_id, date, start_time, end_time)
     select 1, (localtimestamp + interval '10 minutes')::date,
            (localtimestamp + interval '10 minutes')::time(0),
            (localtimestamp + interval '40 minutes')::time(0)
     returning id`,
  );
  await addEntry(3, "urgent");
  await bookAndCancel(soon.rows[0].id);

  assert.equal(await pendingOf(3), undefined);
  assert.equal(await slotStatus(soon.rows[0].id), "available");
});

test("AC-2.5 concurrent triggers for one slot create a single pending offer (OF-BR-01/02)", async () => {
  await addEntry(3, "high");
  await addEntry(4, "normal");
  await pool.query("update slots set status = 'available' where id = $1", [SLOT]);
  await Promise.all([offerService.triggerForSlot(SLOT), offerService.triggerForSlot(SLOT)]);

  const pending = (await pool.query(
    "select count(*)::int as n from appointment_offers where status = 'pending' and slot_id = $1",
    [SLOT],
  )).rows[0].n;
  assert.equal(pending, 1);
});

test("AC-2.2 a patient can respond only to their own offer (ownership, 403)", async () => {
  await addEntry(3, "high");
  await bookAndCancel();
  const offer = await pendingOf(3);

  assert.equal((await call(4, "POST", `/api/offers/${offer.id}/accept`, {})).status, 403);
  assert.equal((await call(4, "POST", `/api/offers/${offer.id}/decline`, {})).status, 403);
  assert.equal((await call(3, "POST", "/api/offers/9999/accept", {})).status, 404);
  assert.equal((await pendingOf(3)).id, offer.id, "đề xuất không đổi");
  assert.equal(await slotStatus(SLOT), "available");
});

test("AC-2.2 accepting after the slot was taken elsewhere is superseded (FR-013)", async () => {
  await addEntry(3, "high");
  await bookAndCancel();
  const offer = await pendingOf(3);

  // Nhân viên chặn giờ slot trước khi bệnh nhân phản hồi.
  assert.equal((await call(STAFF, "PUT", `/api/slots/${SLOT}`, { status: "booked" })).status, 200);
  const accepted = await call(3, "POST", `/api/offers/${offer.id}/accept`, {});
  assert.equal(accepted.status, 409);
  assert.match(accepted.body.error, /Khung giờ đã được đặt/);
  assert.equal((await offersOf(3))[0].status, "superseded");
  const apps = (await pool.query("select count(*)::int as n from appointments where slot_id = $1 and status in ('booked','confirmed')", [SLOT])).rows[0].n;
  assert.equal(apps, 0);
});

test("AC-2.2 accepting after the deadline is rejected (OF-BR-04)", async () => {
  await addEntry(3, "high");
  await bookAndCancel();
  const offer = await pendingOf(3);
  await pool.query("update appointment_offers set expires_at = now() - interval '1 minute' where id = $1", [offer.id]);

  const accepted = await call(3, "POST", `/api/offers/${offer.id}/accept`, {});
  assert.equal(accepted.status, 409);
  assert.match(accepted.body.error, /hết hạn hoặc không còn hiệu lực/);
  assert.equal(await slotStatus(SLOT), "available");
});

test("Principle I: a failing Offer Engine never changes the cancel response", async () => {
  const original = offerService.triggerForSlot;
  const booked = await call(1, "POST", "/api/appointments", { slotId: SLOT });
  offerService.triggerForSlot = async () => {
    throw new Error("boom");
  };
  try {
    const cancelled = await call(1, "POST", `/api/appointments/${booked.body.data.id}/cancel`, {});
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.data.status, "cancelled");
  } finally {
    offerService.triggerForSlot = original;
  }
});

test("AC-2.7 a clash created after the offer was sent blocks acceptance and passes the offer on (FR-008)", async () => {
  const clash = (await pool.query(
    "insert into slots (doctor_id,date,start_time,end_time) select 1,date,start_time,end_time from slots where id=5 returning id")).rows[0].id;
  await addEntry(3, "urgent");
  await addEntry(4, "normal");
  await bookAndCancel(clash);
  const offer = await pendingOf(3);
  assert.ok(offer);

  assert.equal((await call(3, "POST", "/api/appointments", { slotId: 5 })).status, 201);
  const accepted = await call(3, "POST", `/api/offers/${offer.id}/accept`, {});
  assert.equal(accepted.status, 409);
  assert.match(accepted.body.error, /trùng giờ/);

  const rows = (await pool.query("select count(*)::int n from appointments where patient_id = 2 and status in ('booked','confirmed')")).rows[0];
  assert.equal(rows.n, 2, "chỉ còn lịch seed + lịch đặt trực tiếp, không có lịch thứ ba cùng giờ");
  assert.equal((await offersOf(3)).find((o) => o.id === offer.id).status, "superseded");
  assert.ok(await pendingOf(4), "đề xuất chuyển cho người kế tiếp");
});

test("AC-2.1 editing the times of an already-available slot does not trigger offers (FR-006)", async () => {
  await addEntry(3, "urgent");
  const edited = await call(STAFF, "PUT", `/api/slots/${SLOT}`, { startTime: "09:10", endTime: "09:40" });
  assert.equal(edited.status, 200);
  assert.equal(await pendingOf(3), undefined);
});

test("Principle I: a failing Offer Engine never changes the reopen-slot response", async () => {
  const original = offerService.triggerForSlot;
  await call(STAFF, "PUT", `/api/slots/${SLOT}`, { status: "booked" });
  offerService.triggerForSlot = async () => {
    throw new Error("boom");
  };
  try {
    const reopened = await call(STAFF, "PUT", `/api/slots/${SLOT}`, { status: "available" });
    assert.equal(reopened.status, 200);
    assert.equal(reopened.body.data.status, "available");
  } finally {
    offerService.triggerForSlot = original;
  }
});

/* ─────────────────────  US3 — Từ chối / hết hạn → người kế tiếp  ───────────────────── */

test("AC-3.1 declining passes the offer to the next candidate immediately", async () => {
  await addEntry(3, "high");
  await addEntry(4, "normal");
  await bookAndCancel();

  const declined = await call(3, "POST", `/api/offers/${(await pendingOf(3)).id}/decline`, {});
  assert.equal(declined.status, 200);
  assert.equal(declined.body.data.status, "declined");
  const next = await pendingOf(4);
  assert.ok(next);
  assert.equal(next.slotId, SLOT);
});

test("AC-3.2 an expired offer is closed by the sweeper and moves to the next candidate", async () => {
  await addEntry(3, "high");
  await addEntry(4, "normal");
  await bookAndCancel();
  const first = await pendingOf(3);
  await pool.query("update appointment_offers set expires_at = now() - interval '1 minute' where id = $1", [first.id]);

  const swept = await offerService.sweepExpiredOffers();
  assert.equal(swept, 1);
  assert.equal((await offersOf(3))[0].status, "expired");
  assert.ok(await pendingOf(4));
});

test("AC-3.3 when everyone declined or expired the slot stays available for direct booking", async () => {
  await addEntry(3, "high");
  await addEntry(4, "normal");
  await bookAndCancel();
  await call(3, "POST", `/api/offers/${(await pendingOf(3)).id}/decline`, {});
  const second = await pendingOf(4);
  await pool.query("update appointment_offers set expires_at = now() - interval '1 minute' where id = $1", [second.id]);
  await offerService.sweepExpiredOffers();

  const pending = (await pool.query("select count(*)::int as n from appointment_offers where status = 'pending'")).rows[0].n;
  assert.equal(pending, 0, "không lặp vòng hai");
  assert.equal(await slotStatus(SLOT), "available");
  assert.equal((await call(6, "POST", "/api/appointments", { slotId: SLOT })).status, 201);
});

test("AC-3.4 a patient who declined a slot is never re-offered that exact slot (FR-015)", async () => {
  await addEntry(3, "high");
  await bookAndCancel();
  await call(3, "POST", `/api/offers/${(await pendingOf(3)).id}/decline`, {});

  // Slot trống thêm lần nữa: Linh vẫn đang chờ nhưng không được đề xuất lại slot này.
  await bookAndCancel();
  assert.equal(await pendingOf(3), undefined);
  const stillWaiting = (await pool.query("select status from waitlist_entries where patient_id = 2")).rows[0].status;
  assert.equal(stillWaiting, "waiting", "từ chối không đổi trạng thái lượt đăng ký (FR-022)");
});

test("FR-017 a patient with a pending offer is not offered a second slot", async () => {
  await addEntry(3, "urgent");
  await bookAndCancel(SLOT);
  assert.ok(await pendingOf(3));
  await bookAndCancel(8, 4);
  assert.equal((await offersOf(3)).filter((o) => o.status === "pending").length, 1);
});

/* ───────────────────────────  US4 — Nhân viên theo dõi  ─────────────────────────── */

test("AC-4.1 staff sees the waiting list ordered like the matching rule; patients cannot", async () => {
  await addEntry(3, "normal");
  await addEntry(4, "urgent");
  await addEntry(5, "high", 4);

  const listed = await call(STAFF, "GET", "/api/waitlist");
  assert.equal(listed.status, 200);
  assert.deepEqual(listed.body.data.map((e) => e.priority), ["urgent", "high", "normal"]);
  assert.equal(listed.body.data[1].doctorName, "BS. Hoàng Anh Tuấn");
  assert.equal((await call(3, "GET", "/api/waitlist")).status, 403);
  assert.equal((await call(STAFF, "GET", "/api/waitlist?specializationId=2")).body.data.length, 0);
});

test("AC-4.2 staff sees which patient filled a slot through the waitlist", async () => {
  await addEntry(3, "high");
  await bookAndCancel();
  await call(3, "POST", `/api/offers/${(await pendingOf(3)).id}/accept`, {});

  const activity = await call(STAFF, "GET", `/api/offers?slotId=${SLOT}`);
  assert.equal(activity.status, 200);
  assert.equal(activity.body.data[0].status, "accepted");
  assert.equal(activity.body.data[0].patientName, "Trần Hà Linh");
  assert.equal((await call(3, "GET", "/api/offers")).status, 403);
});

test("AC-4.3 staff sees a slot whose whole waitlist was tried without a taker", async () => {
  await addEntry(3, "high");
  await addEntry(4, "normal");
  await bookAndCancel();
  await call(3, "POST", `/api/offers/${(await pendingOf(3)).id}/decline`, {});
  await call(4, "POST", `/api/offers/${(await pendingOf(4)).id}/decline`, {});

  const activity = await call(STAFF, "GET", `/api/offers?slotId=${SLOT}`);
  assert.deepEqual(activity.body.data.map((o) => o.status).sort(), ["declined", "declined"]);
  const pendingOnly = await call(STAFF, "GET", `/api/offers?slotId=${SLOT}&status=pending`);
  assert.equal(pendingOnly.body.data.length, 0);
});

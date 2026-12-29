const test = require("node:test");
const assert = require("node:assert/strict");
const { useServer, api, USERS, SLOTS, sql } = require("./helpers/harness");
const { migrateAndSeed } = require("../server");
const reservationService = require("../src/services/reservationService");
const offerService = require("../src/services/offerService");

useServer();

async function getTomorrowSlot(doctorId = 1, start = "09:00", end = "09:30") {
  const rows = await sql(
    `insert into slots (doctor_id, date, start_time, end_time, status)
     values ($1, (now() at time zone 'Asia/Ho_Chi_Minh')::date + 1, $2, $3, 'available')
     returning id`,
    [doctorId, start, end],
  );
  return rows[0].id;
}

// ───────────────────────  US1: Giữ chỗ tạm thời & Xác nhận  ───────────────────────

test("[US1.AS1] patient holds an available slot and sees it removed from available list", async () => {
  const beforeDocs = await api("GET", "/api/doctors?specializationId=1", { as: USERS.AN });
  const beforeCount = Number(beforeDocs.body.data.find((d) => d.id === 1).availableSlots);

  const res = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.data.status, "active");
  assert.equal(res.body.data.patientName, "Nguyễn Minh An");
  assert.equal(res.body.data.patientPhone, "0901 000 001");
  assert.ok(res.body.data.secondsLeft > 250 && res.body.data.secondsLeft <= 300);

  const slots = await api("GET", "/api/doctors/1/slots", { as: USERS.LINH });
  assert.equal(slots.body.data.some((s) => s.id === SLOTS.FREE_TOMORROW), false);

  const afterDocs = await api("GET", "/api/doctors?specializationId=1", { as: USERS.LINH });
  const afterCount = Number(afterDocs.body.data.find((d) => d.id === 1).availableSlots);
  assert.equal(afterCount, beforeCount - 1);
});

test("[US1.AS2] patient confirms reservation to create booked appointment", async () => {
  const held = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });
  assert.equal(held.status, 201);

  const confirmed = await api("POST", `/api/reservations/${held.body.data.id}/confirm`, {
    as: USERS.AN,
    body: { type: "online" },
  });
  assert.equal(confirmed.status, 201);
  assert.equal(confirmed.body.data.status, "booked");
  assert.equal(confirmed.body.data.type, "online");
  assert.equal(confirmed.body.data.slotId, SLOTS.FREE_TOMORROW);

  const [r] = await sql("select status, appointment_id from reservations where id = $1", [
    held.body.data.id,
  ]);
  assert.equal(r.status, "converted");
  assert.equal(r.appointment_id, confirmed.body.data.id);

  const [s] = await sql("select status from slots where id = $1", [SLOTS.FREE_TOMORROW]);
  assert.equal(s.status, "booked");
});

test("[US1.AS3] patient cancels reservation and releases slot immediately", async () => {
  const held = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });
  const cancelled = await api("DELETE", `/api/reservations/${held.body.data.id}`, {
    as: USERS.AN,
  });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.data.status, "cancelled");

  const slots = await api("GET", "/api/doctors/1/slots", { as: USERS.LINH });
  assert.equal(slots.body.data.some((s) => s.id === SLOTS.FREE_TOMORROW), true);

  // Không cooldown: giữ lại ngay được.
  const reheld = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });
  assert.equal(reheld.status, 201);
});

test("[US1.AS4] idempotent repeat hold on same slot returns 200 with unchanged expiresAt", async () => {
  const first = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });
  assert.equal(first.status, 201);

  const second = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });
  assert.equal(second.status, 200);
  assert.equal(second.body.data.id, first.body.data.id);
  assert.equal(second.body.data.expiresAt, first.body.data.expiresAt);
});

test("[US1.AS5] [US1.AS6] invalid confirm type preserves hold; repeat confirm is idempotent", async () => {
  const held = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });
  const bad = await api("POST", `/api/reservations/${held.body.data.id}/confirm`, {
    as: USERS.AN,
    body: { type: "weird" },
  });
  assert.equal(bad.status, 400);

  const mine = await api("GET", "/api/my-reservation", { as: USERS.AN });
  assert.equal(mine.status, 200);
  assert.equal(mine.body.data.id, held.body.data.id);
  assert.equal(mine.body.data.expiresAt, held.body.data.expiresAt);

  const ok1 = await api("POST", `/api/reservations/${held.body.data.id}/confirm`, {
    as: USERS.AN,
    body: { type: "in_person" },
  });
  assert.equal(ok1.status, 201);

  const ok2 = await api("POST", `/api/reservations/${held.body.data.id}/confirm`, {
    as: USERS.AN,
    body: { type: "in_person" },
  });
  assert.equal(ok2.status, 200);
  assert.equal(ok2.body.data.id, ok1.body.data.id);
});

test("[US1.AS7] second slot hold rejected, booked/missing slot errors, staff forbidden", async () => {
  const s2 = await getTomorrowSlot(2, "11:00", "11:30");
  await api("POST", "/api/reservations", { as: USERS.AN, body: { slotId: SLOTS.FREE_TOMORROW } });

  const secondSlot = await api("POST", "/api/reservations", { as: USERS.AN, body: { slotId: s2 } });
  assert.equal(secondSlot.status, 409);
  assert.match(secondSlot.body.error, /giữ một khung giờ khác/);

  const missing = await api("POST", "/api/reservations", { as: USERS.LINH, body: { slotId: 99999 } });
  assert.equal(missing.status, 404);

  const booked = await api("POST", "/api/reservations", {
    as: USERS.LINH,
    body: { slotId: SLOTS.BOOKED_BY_APPT1 },
  });
  assert.equal(booked.status, 409);

  const staffTry = await api("POST", "/api/reservations", {
    as: USERS.MAI,
    body: { slotId: s2 },
  });
  assert.equal(staffTry.status, 403);
});

test("[US1.AS8] ownership enforced at service layer (403)", async () => {
  const held = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });
  const confirmByOther = await api("POST", `/api/reservations/${held.body.data.id}/confirm`, {
    as: USERS.LINH,
    body: { type: "online" },
  });
  assert.equal(confirmByOther.status, 403);

  const cancelByOther = await api("DELETE", `/api/reservations/${held.body.data.id}`, {
    as: USERS.LINH,
  });
  assert.equal(cancelByOther.status, 403);
});

test("[CHK014] legacy POST /api/appointments guards active reservation for everyone", async () => {
  // (a) Không có reservation → hành vi cũ giữ nguyên (201).
  const sOpen = await getTomorrowSlot(2, "11:00", "11:30");
  const legacyOk = await api("POST", "/api/appointments", {
    as: USERS.LINH,
    body: { slotId: sOpen, type: "online" },
  });
  assert.equal(legacyOk.status, 201);

  // An giữ slot FREE_TOMORROW.
  const held = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });
  assert.equal(held.status, 201);

  // (b) Người khác gọi POST /api/appointments → 409.
  const byOther = await api("POST", "/api/appointments", {
    as: USERS.LINH,
    body: { slotId: SLOTS.FREE_TOMORROW, type: "in_person" },
  });
  assert.equal(byOther.status, 409);
  assert.equal(byOther.body.error, "Khung giờ đang được giữ chỗ, vui lòng xác nhận qua giữ chỗ hiện có");

  // (c) Chính chủ giữ chỗ gọi POST /api/appointments → cũng 409 (không tự chuyển đổi).
  const byOwner = await api("POST", "/api/appointments", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW, type: "in_person" },
  });
  assert.equal(byOwner.status, 409);
  assert.equal(byOwner.body.error, "Khung giờ đang được giữ chỗ, vui lòng xác nhận qua giữ chỗ hiện có");

  const [r] = await sql("select status from reservations where id = $1", [held.body.data.id]);
  assert.equal(r.status, "active");
});

// ───────────────────────  US2: Tự động hết hạn & Giải phóng  ───────────────────────

test("[US2.AS1] sweeper marks expired reservations and frees slot", async () => {
  const held = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });
  await sql("update reservations set expires_at = now() - interval '2 seconds' where id = $1", [
    held.body.data.id,
  ]);

  const swept = await reservationService.sweepExpiredReservations();
  assert.equal(swept, 1);

  const [r] = await sql("select status from reservations where id = $1", [held.body.data.id]);
  assert.equal(r.status, "expired");

  const slots = await api("GET", "/api/doctors/1/slots", { as: USERS.LINH });
  assert.equal(slots.body.data.some((s) => s.id === SLOTS.FREE_TOMORROW), true);
});

test("[US2.AS2] lazy expiration rejects late confirm with 410 even before sweeper runs", async () => {
  const held = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });
  await sql("update reservations set expires_at = now() - interval '1 second' where id = $1", [
    held.body.data.id,
  ]);

  const late = await api("POST", `/api/reservations/${held.body.data.id}/confirm`, {
    as: USERS.AN,
    body: { type: "in_person" },
  });
  assert.equal(late.status, 410);
  assert.equal(late.body.error, "Giữ chỗ đã hết hạn");

  const [r] = await sql("select status from reservations where id = $1", [held.body.data.id]);
  assert.equal(r.status, "expired");
});

test("[US2.AS4] lead time <= 30m rejected (422) and 32m slot caps expiresAt at startTime - 30m", async () => {
  // Slot bắt đầu sau 25 phút theo giờ VN (<= 30 phút) → 422.
  const tooSoonRows = await sql(
    `insert into slots (doctor_id, date, start_time, end_time, status)
     values (
       1,
       ((now() + interval '25 minutes') at time zone 'Asia/Ho_Chi_Minh')::date,
       ((now() + interval '25 minutes') at time zone 'Asia/Ho_Chi_Minh')::time,
       ((now() + interval '55 minutes') at time zone 'Asia/Ho_Chi_Minh')::time,
       'available'
     )
     returning id`,
  );
  const res422 = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: tooSoonRows[0].id },
  });
  assert.equal(res422.status, 422);

  // Slot bắt đầu sau 32 phút (> 30 phút, khoảng cách tới ngưỡng 30p chỉ còn ~2 phút < 5 phút).
  const capRows = await sql(
    `insert into slots (doctor_id, date, start_time, end_time, status)
     values (
       1,
       ((now() + interval '32 minutes') at time zone 'Asia/Ho_Chi_Minh')::date,
       ((now() + interval '32 minutes') at time zone 'Asia/Ho_Chi_Minh')::time,
       ((now() + interval '62 minutes') at time zone 'Asia/Ho_Chi_Minh')::time,
       'available'
     )
     returning id`,
  );
  const capped = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: capRows[0].id },
  });
  assert.equal(capped.status, 201);
  assert.ok(capped.body.data.secondsLeft > 0 && capped.body.data.secondsLeft <= 130);
});

test("[US2.AS5] restart seed does not overwrite reservations and expired ones are swept", async () => {
  const s2 = await getTomorrowSlot(2, "11:00", "11:30");
  const heldActive = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });
  const heldExpired = await api("POST", "/api/reservations", {
    as: USERS.LINH,
    body: { slotId: s2 },
  });
  await sql("update reservations set expires_at = now() - interval '5 seconds' where id = $1", [
    heldExpired.body.data.id,
  ]);

  await migrateAndSeed();
  await reservationService.sweepExpiredReservations();

  const [rActive] = await sql("select status, expires_at from reservations where id = $1", [
    heldActive.body.data.id,
  ]);
  const [rExpired] = await sql("select status from reservations where id = $1", [
    heldExpired.body.data.id,
  ]);
  assert.equal(rActive.status, "active");
  assert.equal(rExpired.status, "expired");
});

// ───────────────────────  US3: Xử lý đặt lịch đồng thời  ───────────────────────

test("[US3.AS1] 10 distinct patients holding same slot concurrently produce 1 success and 9 409s", async () => {
  const extraUsers = [];
  for (let i = 6; i <= 10; i += 1) {
    const [p] = await sql("insert into patients (name, phone) values ($1, $2) returning id", [
      `Bệnh nhân ${i}`,
      `090900000${i}`,
    ]);
    const [u] = await sql(
      "insert into users (name, email, role, patient_id) values ($1, $2, 'patient', $3) returning id",
      [`Bệnh nhân ${i}`, `bn${i}@medbook.local`, p.id],
    );
    extraUsers.push(u.id);
  }
  const allUsers = [USERS.AN, USERS.LINH, USERS.HUY, USERS.NHI, USERS.NAM, ...extraUsers];

  const results = await Promise.all(
    allUsers.map((userId) =>
      api("POST", "/api/reservations", { as: userId, body: { slotId: SLOTS.FREE_TOMORROW } }),
    ),
  );

  const created = results.filter((r) => r.status === 201);
  const conflicts = results.filter((r) => r.status === 409);
  const errors5xx = results.filter((r) => r.status >= 500);
  assert.equal(created.length, 1);
  assert.equal(conflicts.length, 9);
  assert.equal(errors5xx.length, 0);
});

test("[US3.AS2] same patient holding 2 different slots concurrently gets 1 success and 1 409", async () => {
  const s2 = await getTomorrowSlot(2, "11:00", "11:30");
  const [r1, r2] = await Promise.all([
    api("POST", "/api/reservations", { as: USERS.AN, body: { slotId: SLOTS.FREE_TOMORROW } }),
    api("POST", "/api/reservations", { as: USERS.AN, body: { slotId: s2 } }),
  ]);
  const statuses = [r1.status, r2.status].sort();
  assert.deepEqual(statuses, [201, 409]);
});

test("[US3.AS3] concurrent confirm vs sweep at expiry boundary leaves consistent state", async () => {
  const held = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });
  await sql("update reservations set expires_at = now() + interval '30 milliseconds' where id = $1", [
    held.body.data.id,
  ]);

  const [confirmRes] = await Promise.all([
    api("POST", `/api/reservations/${held.body.data.id}/confirm`, {
      as: USERS.AN,
      body: { type: "in_person" },
    }),
    reservationService.sweepExpiredReservations(),
  ]);

  assert.ok([201, 410].includes(confirmRes.status));
  const [r] = await sql("select status, appointment_id from reservations where id = $1", [
    held.body.data.id,
  ]);
  const [s] = await sql("select status from slots where id = $1", [SLOTS.FREE_TOMORROW]);
  if (confirmRes.status === 201) {
    assert.equal(r.status, "converted");
    assert.equal(s.status, "booked");
  } else {
    assert.equal(r.status, "expired");
    assert.equal(s.status, "available");
  }
});

test("[US3.AS4] expired hold (not yet swept) allows B to hold concurrently while A late confirm gets 410", async () => {
  const held = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });
  await sql("update reservations set expires_at = now() - interval '1 second' where id = $1", [
    held.body.data.id,
  ]);

  const [resB, resA] = await Promise.all([
    api("POST", "/api/reservations", { as: USERS.LINH, body: { slotId: SLOTS.FREE_TOMORROW } }),
    api("POST", `/api/reservations/${held.body.data.id}/confirm`, {
      as: USERS.AN,
      body: { type: "in_person" },
    }),
  ]);
  assert.equal(resB.status, 201);
  assert.equal(resA.status, 410);
});

test("[US3.AS5] [FR-014] [REV-01] pending offer does not block reservation; clashing appointment blocked", async () => {
  // Tạo pending offer cho Linh trên FREE_TOMORROW.
  await api("POST", "/api/waitlist", {
    as: USERS.MAI,
    body: { patientId: 2, specializationId: 1, priority: "high" },
  });
  const booked = await api("POST", "/api/appointments", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });
  await api("POST", `/api/appointments/${booked.body.data.id}/cancel`, { as: USERS.AN });

  const offers = await api("GET", "/api/my-offers", { as: USERS.LINH });
  const pendingOffer = offers.body.data.find((o) => o.status === "pending");
  assert.ok(pendingOffer);

  // Huy (người ngoài) vẫn giữ chỗ và xác nhận được đè lên pending offer.
  const heldByHuy = await api("POST", "/api/reservations", {
    as: USERS.HUY,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });
  assert.equal(heldByHuy.status, 201);
  const confirmedByHuy = await api("POST", `/api/reservations/${heldByHuy.body.data.id}/confirm`, {
    as: USERS.HUY,
    body: { type: "in_person" },
  });
  assert.equal(confirmedByHuy.status, 201);

  const acceptLinh = await api("POST", `/api/offers/${pendingOffer.id}/accept`, {
    as: USERS.LINH,
    body: {},
  });
  assert.equal(acceptLinh.status, 409);

  // Bệnh nhân đã có lịch hẹn trùng giờ không giữ được slot khác cùng giờ.
  const clashSlot = await getTomorrowSlot(4, "09:00", "09:30");
  const clashHold = await api("POST", "/api/reservations", {
    as: USERS.HUY,
    body: { slotId: clashSlot },
  });
  assert.equal(clashHold.status, 409);

  // REV-01: triggerForSlot bỏ qua slot đang có reservation hiệu lực.
  const sOpen = await getTomorrowSlot(1, "11:00", "11:30");
  await api("POST", "/api/reservations", { as: USERS.NAM, body: { slotId: sOpen } });
  const triggered = await offerService.triggerForSlot(sOpen);
  assert.equal(triggered, null);
});

// ───────────────────────  US4: Nhân viên theo dõi & điều phối  ───────────────────────

test("[US4.AS1] staff sees active reservations via /api/reservations and /api/slots", async () => {
  await api("POST", "/api/reservations", { as: USERS.AN, body: { slotId: SLOTS.FREE_TOMORROW } });

  const patientForbidden = await api("GET", "/api/reservations", { as: USERS.AN });
  assert.equal(patientForbidden.status, 403);

  const staffList = await api("GET", "/api/reservations", { as: USERS.MAI });
  assert.equal(staffList.status, 200);
  assert.equal(staffList.body.data.length, 1);
  assert.equal(staffList.body.data[0].patientName, "Nguyễn Minh An");

  const staffSlots = await api("GET", "/api/slots", { as: USERS.MAI });
  const heldSlot = staffSlots.body.data.find((s) => s.id === SLOTS.FREE_TOMORROW);
  assert.ok(heldSlot.activeReservation);
  assert.equal(heldSlot.activeReservation.patientPhone, "0901 000 001");
});

test("[US4.AS2] [CHK015] staff cannot block or edit slot with active reservation (409); allowed after expiry", async () => {
  const held = await api("POST", "/api/reservations", {
    as: USERS.AN,
    body: { slotId: SLOTS.FREE_TOMORROW },
  });

  const blockTry = await api("PUT", `/api/slots/${SLOTS.FREE_TOMORROW}`, {
    as: USERS.MAI,
    body: { status: "booked" },
  });
  assert.equal(blockTry.status, 409);
  assert.equal(
    blockTry.body.error,
    "Khung giờ đang được bệnh nhân giữ chỗ, vui lòng liên hệ bệnh nhân hủy giữ chỗ trước hoặc chờ giữ chỗ hết hạn",
  );

  // Hết hạn (chưa sweep) vẫn cho phép staff chặn giờ (REV-02).
  await sql("update reservations set expires_at = now() - interval '1 second' where id = $1", [
    held.body.data.id,
  ]);
  const blockAfterExpiry = await api("PUT", `/api/slots/${SLOTS.FREE_TOMORROW}`, {
    as: USERS.MAI,
    body: { status: "booked" },
  });
  assert.equal(blockAfterExpiry.status, 200);
});

test("[US4.AS3] staff cannot reopen slot with active appointment (HT-GAP-10 fixed in transaction)", async () => {
  const reopen = await api("PUT", `/api/slots/${SLOTS.BOOKED_BY_APPT1}`, {
    as: USERS.MAI,
    body: { status: "available" },
  });
  assert.equal(reopen.status, 409);
  assert.equal(reopen.body.error, "Không thể mở lại khung giờ đang có lịch hẹn");
});

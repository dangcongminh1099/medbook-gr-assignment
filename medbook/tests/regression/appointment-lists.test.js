// Hồi quy: danh sách lịch hẹn — "Lịch của tôi" (patient) và danh sách lịch hẹn của staff.
// Phạm vi: HT-US-05 (AC 05.1), HT-US-07 (AC 07.1 → 07.3), HT-BR-11, HT-BR-03 (403 danh sách staff).
//
// Seed: lịch 1 = An, slot 2 (BS1 hôm nay 08:30), booked, in_person
//       lịch 2 = Linh, slot 7 (BS4 hôm nay 15:00), confirmed, online

const { test, assert, useServer, api, dbDate, USERS, PATIENT_IDS, SLOTS, APPOINTMENTS } = require("../helpers/harness");

useServer();

const CREATED_AT_RE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;

function assertFields(actual, expected, label) {
  for (const [key, value] of Object.entries(expected)) {
    assert.ok(Object.prototype.hasOwnProperty.call(actual, key), `${label}: thiếu trường ${key}`);
    assert.deepEqual(actual[key], value, `${label}.${key}`);
  }
}

async function expectedAppt1() {
  return {
    id: APPOINTMENTS.AN_BOOKED,
    patientId: PATIENT_IDS.AN,
    patientName: "Nguyễn Minh An",
    patientPhone: "0901 000 001",
    slotId: SLOTS.BOOKED_BY_APPT1,
    status: "booked",
    type: "in_person",
    doctorId: 1,
    doctorName: "BS. Phạm Mạnh Hùng",
    specialization: "Tim mạch",
    room: "A-201",
    date: await dbDate(0),
    startTime: "08:30",
    endTime: "09:00",
  };
}

async function expectedAppt2() {
  return {
    id: APPOINTMENTS.LINH_CONFIRMED,
    patientId: PATIENT_IDS.LINH,
    patientName: "Trần Hà Linh",
    patientPhone: "0901 000 002",
    slotId: SLOTS.BOOKED_BY_APPT2,
    status: "confirmed",
    type: "online",
    doctorId: 4,
    doctorName: "BS. Hoàng Anh Tuấn",
    specialization: "Tim mạch",
    room: "A-204",
    date: await dbDate(0),
    startTime: "15:00",
    endTime: "15:30",
  };
}

async function book(as, slotId, type) {
  const r = await api("POST", "/api/appointments", { as, body: { slotId, type } });
  assert.equal(r.status, 201, `đặt slot ${slotId}: ${r.text}`);
  return r.body.data;
}

async function cancel(as, appointmentId) {
  const r = await api("POST", `/api/appointments/${appointmentId}/cancel`, { as });
  assert.equal(r.status, 200, `hủy lịch ${appointmentId}: ${r.text}`);
}

async function confirm(appointmentId) {
  const r = await api("POST", `/api/appointments/${appointmentId}/confirm`, { as: USERS.MAI });
  assert.equal(r.status, 200, `xác nhận lịch ${appointmentId}: ${r.text}`);
}

async function list(path, as) {
  const r = await api("GET", path, { as });
  assert.equal(r.status, 200, `GET ${path}: ${r.text}`);
  assert.ok(Array.isArray(r.body.data));
  return r.body.data;
}

// ---------------------------------------------------------------- Lịch của tôi (patient)

test("[HT-AC-05.1] [HT-BR-11] An xem lịch của tôi ⇒ chỉ lịch của An, kèm bác sĩ, chuyên khoa, phòng, hình thức, trạng thái", async () => {
  const data = await list("/api/my-appointments", USERS.AN);
  assert.equal(data.length, 1);
  assertFields(data[0], await expectedAppt1(), "lịch 1");
  assert.match(data[0].createdAt, CREATED_AT_RE);
});

test("[HT-AC-05.1] [HT-BR-11] lịch của tôi sắp mới nhất trước theo ngày rồi giờ giảm dần", async () => {
  const tomorrow = await book(USERS.AN, SLOTS.FREE_TOMORROW, "online"); // +1d 09:00
  const in2days = await book(USERS.AN, 12); // +2d 08:00
  const todayEarly = await book(USERS.AN, SLOTS.FREE_TODAY); // hôm nay 08:00 (trước 08:30 của lịch 1)
  const data = await list("/api/my-appointments", USERS.AN);
  assert.deepEqual(data.map((a) => a.id), [in2days.id, tomorrow.id, APPOINTMENTS.AN_BOOKED, todayEarly.id]);
  assertFields(data[1], {
    slotId: SLOTS.FREE_TOMORROW, type: "online", status: "booked", doctorName: "BS. Phạm Mạnh Hùng",
    specialization: "Tim mạch", room: "A-201", date: await dbDate(1), startTime: "09:00", endTime: "09:30",
  }, "lịch ngày mai");
  assertFields(data[0], {
    slotId: 12, type: "in_person", doctorName: "BS. Đặng Quốc Bảo", specialization: "Cơ xương khớp",
    room: "C-118", date: await dbDate(2), startTime: "08:00",
  }, "lịch +2 ngày");
});

test("[HT-AC-05.1] [HT-BR-11] lịch đã xác nhận và đã hủy vẫn hiện trong lịch của tôi với đúng trạng thái", async () => {
  await confirm(APPOINTMENTS.AN_BOOKED);
  const extra = await book(USERS.AN, SLOTS.FREE_TOMORROW, "online");
  await cancel(USERS.AN, extra.id);
  const data = await list("/api/my-appointments", USERS.AN);
  assert.deepEqual(data.map((a) => [a.id, a.status]), [[extra.id, "cancelled"], [APPOINTMENTS.AN_BOOKED, "confirmed"]]);
});

test("[HT-BR-11] bệnh nhân chỉ thấy lịch của mình, không thấy lịch người khác", async () => {
  const linh = await list("/api/my-appointments", USERS.LINH);
  assert.equal(linh.length, 1);
  assertFields(linh[0], await expectedAppt2(), "lịch 2");

  assert.deepEqual(await list("/api/my-appointments", USERS.HUY), []);

  const huyAppt = await book(USERS.HUY, 4);
  const huy = await list("/api/my-appointments", USERS.HUY);
  assert.deepEqual(huy.map((a) => a.id), [huyAppt.id]);
  assert.equal(huy[0].patientId, PATIENT_IDS.HUY);

  const an = await list("/api/my-appointments", USERS.AN);
  assert.deepEqual(an.map((a) => a.id), [APPOINTMENTS.AN_BOOKED]);
  for (const a of an) assert.equal(a.patientId, PATIENT_IDS.AN);
});

// ---------------------------------------------------------------- Danh sách lịch hẹn của staff

test("[HT-AC-07.1] [HT-BR-11] staff xem lịch hẹn hôm nay ⇒ có tên, số điện thoại bệnh nhân, bác sĩ, phòng, hình thức, trạng thái", async () => {
  const data = await list(`/api/appointments?date=${await dbDate(0)}`, USERS.MAI);
  assert.deepEqual(data.map((a) => a.id), [APPOINTMENTS.LINH_CONFIRMED, APPOINTMENTS.AN_BOOKED]);
  assertFields(data[0], await expectedAppt2(), "lịch 2");
  assertFields(data[1], await expectedAppt1(), "lịch 1");
  for (const a of data) assert.match(a.createdAt, CREATED_AT_RE);
});

test("[HT-AC-07.1] [HT-BR-11] lọc theo ngày chỉ trả lịch của đúng ngày đó", async () => {
  const tomorrow = await dbDate(1);
  assert.deepEqual(await list(`/api/appointments?date=${tomorrow}`, USERS.MAI), []);

  const huyAppt = await book(USERS.HUY, 5, "online"); // BS2 +1d 10:30
  const data = await list(`/api/appointments?date=${tomorrow}`, USERS.KHANH);
  assert.deepEqual(data.map((a) => a.id), [huyAppt.id]);
  assertFields(data[0], {
    patientId: PATIENT_IDS.HUY, patientName: "Lê Quang Huy", patientPhone: "0901 000 003",
    doctorName: "BS. Nguyễn Thu Mai", room: "B-105", specialization: "Da liễu", type: "online",
    status: "booked", date: tomorrow, startTime: "10:30", endTime: "11:00",
  }, "lịch của Huy");

  assert.deepEqual((await list(`/api/appointments?date=${await dbDate(0)}`, USERS.MAI)).map((a) => a.id), [2, 1]);
  assert.deepEqual(await list(`/api/appointments?date=${await dbDate(2)}`, USERS.MAI), []);
});

test("[HT-AC-07.2] [HT-BR-11] không chọn ngày ⇒ mọi lịch của mọi bệnh nhân kể cả đã hủy, mới nhất trước", async () => {
  const an2d = await book(USERS.AN, 12); // +2d 08:00
  const huy1d = await book(USERS.HUY, SLOTS.FREE_TOMORROW); // +1d 09:00
  const nhiToday = await book(USERS.NHI, 4); // hôm nay 10:00
  await cancel(USERS.NHI, nhiToday.id);

  const data = await list("/api/appointments", USERS.LAN);
  assert.deepEqual(
    data.map((a) => a.id),
    [an2d.id, huy1d.id, APPOINTMENTS.LINH_CONFIRMED, nhiToday.id, APPOINTMENTS.AN_BOOKED],
  );
  assert.deepEqual(data.map((a) => a.patientName), ["Nguyễn Minh An", "Lê Quang Huy", "Trần Hà Linh", "Phạm Thảo Nhi", "Nguyễn Minh An"]);
  assert.equal(data.find((a) => a.id === nhiToday.id).status, "cancelled");
  for (const a of data) {
    assert.equal(typeof a.patientPhone, "string");
    assert.ok(a.patientPhone.length > 0);
  }
});

test("[HT-AC-07.3] [HT-BR-03] patient gọi danh sách lịch hẹn của staff ⇒ 403 Không đủ quyền", async () => {
  for (const path of ["/api/appointments", `/api/appointments?date=${await dbDate(0)}`]) {
    for (const as of [USERS.AN, USERS.LINH]) {
      const r = await api("GET", path, { as });
      assert.equal(r.status, 403, `${as} ${path}`);
      assert.deepEqual(r.body, { error: "Không đủ quyền" });
    }
  }
});

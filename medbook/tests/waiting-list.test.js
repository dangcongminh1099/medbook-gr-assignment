const test = require("node:test");
const assert = require("node:assert/strict");
const { app, migrateAndSeed, pool } = require("../server");

let server;
let baseUrl;

function headers(userId) {
  return {
    "Content-Type": "application/json",
    "X-Demo-User-Id": String(userId),
  };
}

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const body = await response.json();
  return { response, body };
}

test.before(async () => {
  await migrateAndSeed({ reset: true });
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test("AC-01-04: Từ chối đăng ký chờ khi bác sĩ vẫn còn slot available", async () => {
  const { body: slots } = await request("/api/slots/available");
  assert.ok(slots.data.length > 0);
  const slot = slots.data[0];

  const { response, body } = await request("/api/waiting-list", {
    method: "POST",
    headers: headers(1),
    body: JSON.stringify({
      specializationId: slot.specializationId,
      doctorId: slot.doctorId,
      anyDoctor: false,
      preferredDate: slot.date,
    }),
  });
  assert.equal(response.status, 400);
  assert.match(body.error, /slot trống/i);
});

test("AC-01-01, AC-01-02, AC-01-05, US-04: Đăng ký chờ, kiểm tra trùng lặp và hủy chờ (quyền sở hữu)", async () => {
  // Tạo ngày mới không có slot available
  const targetDate = "2099-12-20";
  const { body: docs } = await request("/api/doctors");
  const doc = docs.data[0];

  // AC-01-01: Đăng ký chờ bác sĩ cụ thể
  const res1 = await request("/api/waiting-list", {
    method: "POST",
    headers: headers(1),
    body: JSON.stringify({
      specializationId: doc.specializationId,
      doctorId: doc.id,
      anyDoctor: false,
      preferredDate: targetDate,
    }),
  });
  assert.equal(res1.response.status, 201);
  assert.equal(res1.body.data.status, "waiting");
  assert.equal(res1.body.data.priority, "Normal");
  const wlId = res1.body.data.id;

  // AC-01-05: Đăng ký trùng lặp -> 409
  const dup = await request("/api/waiting-list", {
    method: "POST",
    headers: headers(1),
    body: JSON.stringify({
      specializationId: doc.specializationId,
      doctorId: doc.id,
      anyDoctor: false,
      preferredDate: targetDate,
    }),
  });
  assert.equal(dup.response.status, 409);

  // AC-01-02: Đăng ký any_doctor = true
  const anyRes = await request("/api/waiting-list", {
    method: "POST",
    headers: headers(2),
    body: JSON.stringify({
      specializationId: doc.specializationId,
      anyDoctor: true,
      preferredDate: targetDate,
    }),
  });
  assert.equal(anyRes.response.status, 201);
  assert.equal(anyRes.body.data.anyDoctor, true);

  // Kiểm tra quyền sở hữu ở Service: Patient 2 không được hủy waiting list của Patient 1
  const forbidden = await request(`/api/waiting-list/${wlId}`, {
    method: "DELETE",
    headers: headers(2),
  });
  assert.equal(forbidden.response.status, 403);

  // Patient 1 tự hủy thành công
  const del = await request(`/api/waiting-list/${wlId}`, {
    method: "DELETE",
    headers: headers(1),
  });
  assert.equal(del.response.status, 200);
  assert.equal(del.body.data.status, "cancelled");
});

test("AC-10-06, AC-03-02, AC-03-01: Priority thắng FIFO, Reject loại trừ ứng viên cũ, Accept trong Transaction", async () => {
  const targetDate = "2099-12-21";
  const { body: docs } = await request("/api/doctors");
  const doc = docs.data[0];

  // Patient 1 đăng ký trước (Normal)
  const p1 = await request("/api/waiting-list", {
    method: "POST",
    headers: headers(1),
    body: JSON.stringify({
      specializationId: doc.specializationId,
      doctorId: doc.id,
      anyDoctor: false,
      preferredDate: targetDate,
    }),
  });
  assert.equal(p1.response.status, 201);

  // Patient 2 đăng ký sau (được Staff nâng lên High)
  const p2 = await request("/api/waiting-list", {
    method: "POST",
    headers: headers(2),
    body: JSON.stringify({
      specializationId: doc.specializationId,
      doctorId: doc.id,
      anyDoctor: false,
      preferredDate: targetDate,
    }),
  });
  assert.equal(p2.response.status, 201);

  const prio = await request(`/api/waiting-list/${p2.body.data.id}/priority`, {
    method: "PATCH",
    headers: headers(3), // staff
    body: JSON.stringify({ priority: "High" }),
  });
  assert.equal(prio.response.status, 200);

  // Staff tạo slot mới và đặt rồi hủy để kích hoạt matching
  const slotRes = await request("/api/slots", {
    method: "POST",
    headers: headers(3),
    body: JSON.stringify({
      doctorId: doc.id,
      date: targetDate,
      startTime: "09:00",
      endTime: "09:30",
    }),
  });
  assert.equal(slotRes.response.status, 201);
  const slotId = slotRes.body.data.id;

  // Đặt lịch tạm bởi Patient 1? Không, dùng DB hoặc tạo appointment khác ngày; ở đây dùng Patient 2? Không, dùng POST /api/appointments với slotId
  // Để tránh trùng ngày, đặt bằng user khác hoặc test trực tiếp: tạo thêm patient 3 nếu cần, hoặc đặt rồi hủy bởi chính Patient 1 không được vì đã có wl.
  // Tạo slot cho ngày 2099-12-21, nhưng Patient 1 & 2 chưa có appointment ngày đó -> Patient 1 đặt rồi hủy?
  // Lưu ý: AC-01-03 chặn đăng ký wl nếu đã có appointment, nhưng đã đăng ký wl rồi thì đặt & hủy để kích hoạt cancel!
  const appt = await request("/api/appointments", {
    method: "POST",
    headers: headers(1),
    body: JSON.stringify({ slotId, type: "in_person" }),
  });
  assert.equal(appt.response.status, 201);

  const cancel = await request(`/api/appointments/${appt.body.data.id}/cancel`, {
    method: "POST",
    headers: headers(1),
  });
  assert.equal(cancel.response.status, 200);

  // AC-10-06: Patient 2 (High) phải nhận được offer trước dù đăng ký sau
  const offersP2 = await request("/api/offers/my", { headers: headers(2) });
  assert.equal(offersP2.response.status, 200);
  assert.equal(offersP2.body.data.length, 1);
  const offerIdP2 = offersP2.body.data[0].id;

  // AC-03-02: Patient 2 từ chối -> chuyển tiếp sang Patient 1, loại trừ Patient 2 khỏi slot này
  const rejectP2 = await request(`/api/offers/${offerIdP2}/reject`, {
    method: "POST",
    headers: headers(2),
  });
  assert.equal(rejectP2.response.status, 200);

  const offersP1 = await request("/api/offers/my", { headers: headers(1) });
  assert.equal(offersP1.body.data.length, 1);
  const offerIdP1 = offersP1.body.data[0].id;

  // AC-03-01 & Concurrency: 2 request đồng thời cùng accept offerIdP1 -> chỉ 1 thành công, 1 bị 409
  const [acc1, acc2] = await Promise.all([
    request(`/api/offers/${offerIdP1}/accept`, { method: "POST", headers: headers(1) }),
    request(`/api/offers/${offerIdP1}/accept`, { method: "POST", headers: headers(1) }),
  ]);
  const statuses = [acc1.response.status, acc2.response.status].sort();
  assert.deepEqual(statuses, [200, 409]);
});

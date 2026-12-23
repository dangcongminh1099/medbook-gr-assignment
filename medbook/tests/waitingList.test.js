const test = require("node:test");
const assert = require("node:assert/strict");
const { app, pool, migrateAndSeed } = require("../server");

let server;
let baseUrl;

function futureDate(daysAhead = 5) {
  const d = new Date(Date.now() + daysAhead * 86400000);
  return d.toISOString().slice(0, 10);
}

async function api(path, { method = "GET", userId, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (userId) headers["X-Demo-User-Id"] = String(userId);
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await res.json().catch(() => ({}));
  return { status: res.status, payload };
}

test.before(async () => {
  await migrateAndSeed();
  await pool.query("delete from waiting_list_offers; delete from waiting_list_entries;");
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

async function getUsersByRole() {
  const { rows } = await pool.query("select id, role from users order by id asc");
  return {
    patients: rows.filter((u) => u.role === "patient"),
    staff: rows.find((u) => u.role === "staff"),
  };
}

test("US1: Bệnh nhân đăng ký danh sách chờ, chống trùng ngày (UNIQUE INDEX) và tự rời", async () => {
  const { patients } = await getUsersByRole();
  const p1 = patients[0];
  const p2 = patients[1];
  const date = futureDate(7);

  // Đăng ký ngày quá khứ -> 400
  const pastRes = await api("/api/waiting-list", {
    method: "POST",
    userId: p1.id,
    body: { specialty: "Nội tổng quát", desiredDate: "2020-01-01" },
  });
  assert.equal(pastRes.status, 400);

  // Đăng ký hợp lệ -> 201
  const createRes = await api("/api/waiting-list", {
    method: "POST",
    userId: p1.id,
    body: { specialty: "Nội tổng quát", desiredDate: date, visitType: "in_person" },
  });
  assert.equal(createRes.status, 201);
  const entryId = createRes.payload.data.entry.id;

  // Đăng ký trùng ngày -> 409 (UNIQUE INDEX)
  const dupRes = await api("/api/waiting-list", {
    method: "POST",
    userId: p1.id,
    body: { specialty: "Da liễu", desiredDate: date },
  });
  assert.equal(dupRes.status, 409);

  // Bệnh nhân khác không được hủy mục của p1 -> 403 (kiểm tra quyền sở hữu ở Service)
  const forbiddenRes = await api(`/api/waiting-list/${entryId}`, {
    method: "DELETE",
    userId: p2.id,
  });
  assert.equal(forbiddenRes.status, 403);

  // p1 tự rời danh sách chờ -> 200
  const cancelRes = await api(`/api/waiting-list/${entryId}`, {
    method: "DELETE",
    userId: p1.id,
  });
  assert.equal(cancelRes.status, 200);
});

test("Concurrency: 2 yêu cầu đăng ký cùng lúc cho 1 ngày chỉ 1 thành công", async () => {
  const { patients } = await getUsersByRole();
  const p1 = patients[0];
  const date = futureDate(10);

  const [r1, r2] = await Promise.all([
    api("/api/waiting-list", {
      method: "POST",
      userId: p1.id,
      body: { specialty: "Nội tổng quát", desiredDate: date },
    }),
    api("/api/waiting-list", {
      method: "POST",
      userId: p1.id,
      body: { specialty: "Nội tổng quát", desiredDate: date },
    }),
  ]);

  const statuses = [r1.status, r2.status].sort();
  assert.deepEqual(statuses, [201, 409]);
});

test("US4: Staff nâng mức ưu tiên, Patient không được nâng (403)", async () => {
  const { patients, staff } = await getUsersByRole();
  const p1 = patients[0];
  const date = futureDate(12);

  const createRes = await api("/api/waiting-list", {
    method: "POST",
    userId: p1.id,
    body: { specialty: "Nội tổng quát", desiredDate: date },
  });
  const entryId = createRes.payload.data.entry.id;

  const patientTry = await api(`/api/waiting-list/${entryId}/priority`, {
    method: "PATCH",
    userId: p1.id,
    body: { priority: "urgent" },
  });
  assert.equal(patientTry.status, 403);

  const staffOk = await api(`/api/waiting-list/${entryId}/priority`, {
    method: "PATCH",
    userId: staff.id,
    body: { priority: "urgent" },
  });
  assert.equal(staffOk.status, 200);
  assert.equal(staffOk.payload.data.entry.priority, "urgent");
});

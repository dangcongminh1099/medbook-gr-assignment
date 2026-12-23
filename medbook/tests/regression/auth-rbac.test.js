// Hồi quy: đăng nhập demo, khai báo người dùng qua header, không lộ mật khẩu, ma trận phân quyền.
// Phạm vi: HT-US-01 (AC 01.1 → 01.5), HT-BR-01, 02, 03, 04 + /health, 404 API.
// Ma trận HT-BR-03: hai ô "patient gọi GET /api/appointments" và "patient gọi GET /api/slots"
// nằm ở appointment-lists.test.js (HT-AC-07.3) và catalog.test.js (HT-AC-10.2).
// Hủy lịch của người khác (HT-BR-09) thuộc bộ cancel-confirm, không lặp lại ở đây.

const { test, assert, useServer, api, sql, USERS, SLOTS, APPOINTMENTS, DEMO_PASSWORD } = require("../helpers/harness");

useServer();

const USER_KEYS = ["email", "id", "name", "patientId", "role"];

// Dữ liệu người dùng mong đợi theo seed (không có mật khẩu).
const EXPECTED_USERS = Object.freeze({
  [USERS.AN]: { id: 1, name: "Nguyễn Minh An", email: "an@medbook.local", role: "patient", patientId: 1 },
  [USERS.MAI]: { id: 2, name: "Điều phối viên Mai", email: "mai.staff@medbook.local", role: "staff", patientId: null },
  [USERS.LINH]: { id: 3, name: "Trần Hà Linh", email: "linh@medbook.local", role: "patient", patientId: 2 },
  [USERS.HUY]: { id: 4, name: "Lê Quang Huy", email: "huy@medbook.local", role: "patient", patientId: 3 },
  [USERS.NHI]: { id: 5, name: "Phạm Thảo Nhi", email: "nhi@medbook.local", role: "patient", patientId: 4 },
  [USERS.NAM]: { id: 6, name: "Đỗ Hoàng Nam", email: "nam@medbook.local", role: "patient", patientId: 5 },
  [USERS.KHANH]: { id: 7, name: "Trưởng ca Khánh", email: "khanh.staff@medbook.local", role: "staff", patientId: null },
  [USERS.LAN]: { id: 8, name: "Lễ tân Lan", email: "lan.staff@medbook.local", role: "staff", patientId: null },
});

const PATIENT_USERS = [USERS.AN, USERS.LINH, USERS.HUY, USERS.NHI, USERS.NAM];
const STAFF_USERS = [USERS.MAI, USERS.KHANH, USERS.LAN];

/** Response không được chứa mật khẩu dưới bất kỳ dạng nào. */
function assertNoPassword(response) {
  assert.ok(!response.text.includes("demo_password"), "lộ khóa demo_password");
  assert.ok(!response.text.toLowerCase().includes("password"), "lộ một trường password");
  assert.ok(!response.text.includes(DEMO_PASSWORD), "lộ giá trị mật khẩu demo");
}

async function assertError(response, status, message) {
  assert.equal(response.status, status, `HTTP ${response.status}: ${response.text}`);
  assert.deepEqual(response.body, { error: message });
}

async function appointmentCount() {
  return (await sql("select count(*)::int as n from appointments"))[0].n;
}

// ---------------------------------------------------------------- Đăng nhập (HT-BR-01)

test("[HT-AC-01.1] [HT-BR-01] [HT-BR-04] đăng nhập an@medbook.local / demo123 ⇒ 200, đúng người dùng, không có mật khẩu", async () => {
  const r = await api("POST", "/api/demo-login", { body: { email: "an@medbook.local", password: DEMO_PASSWORD } });
  assert.equal(r.status, 200);
  assert.deepEqual(Object.keys(r.body), ["data"]);
  assert.deepEqual(Object.keys(r.body.data), ["user"]);
  assert.deepEqual(r.body.data.user, EXPECTED_USERS[USERS.AN]);
  assert.deepEqual(Object.keys(r.body.data.user).sort(), USER_KEYS);
  assertNoPassword(r);
});

test("[HT-AC-01.2] [HT-BR-01] email viết hoa AN@medbook.local vẫn đăng nhập được", async () => {
  const r = await api("POST", "/api/demo-login", { body: { email: "AN@medbook.local", password: DEMO_PASSWORD } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.user, EXPECTED_USERS[USERS.AN]);
});

test("[HT-AC-01.2] [HT-BR-01] email có khoảng trắng hai đầu và viết hoa toàn bộ vẫn đăng nhập được", async () => {
  const r = await api("POST", "/api/demo-login", { body: { email: "   LINH@MEDBOOK.LOCAL  ", password: DEMO_PASSWORD } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.user, EXPECTED_USERS[USERS.LINH]);
});

test("[HT-BR-01] [HT-BR-04] staff đăng nhập ⇒ vai trò staff, patientId null", async () => {
  const r = await api("POST", "/api/demo-login", { body: { email: "mai.staff@medbook.local", password: DEMO_PASSWORD } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.user, EXPECTED_USERS[USERS.MAI]);
  assertNoPassword(r);
});

test("[HT-AC-01.3] [HT-BR-01] sai mật khẩu ⇒ 401 Sai email hoặc mật khẩu demo", async () => {
  const r = await api("POST", "/api/demo-login", { body: { email: "an@medbook.local", password: "sai-mat-khau" } });
  await assertError(r, 401, "Sai email hoặc mật khẩu demo");
});

test("[HT-AC-01.3] [HT-BR-01] mật khẩu phân biệt hoa thường: DEMO123 ⇒ 401", async () => {
  const r = await api("POST", "/api/demo-login", { body: { email: "an@medbook.local", password: "DEMO123" } });
  await assertError(r, 401, "Sai email hoặc mật khẩu demo");
});

test("[HT-AC-01.3] [HT-BR-01] email không tồn tại ⇒ 401 cùng thông báo, không tiết lộ email có tồn tại hay không", async () => {
  const r = await api("POST", "/api/demo-login", { body: { email: "khong-co@medbook.local", password: DEMO_PASSWORD } });
  await assertError(r, 401, "Sai email hoặc mật khẩu demo");
});

test("[HT-AC-01.4] [HT-BR-01] chỉ gửi userId, không có email và mật khẩu ⇒ 400 Vui lòng nhập email và mật khẩu", async () => {
  const r = await api("POST", "/api/demo-login", { body: { userId: USERS.AN } });
  await assertError(r, 400, "Vui lòng nhập email và mật khẩu");
});

test("[HT-AC-01.4] [HT-BR-01] thiếu email hoặc thiếu mật khẩu ⇒ 400 Vui lòng nhập email và mật khẩu", async () => {
  const bodies = [
    {},
    { email: "an@medbook.local" },
    { password: DEMO_PASSWORD },
    { email: "   ", password: DEMO_PASSWORD },
    { email: "an@medbook.local", password: "" },
    { userId: USERS.AN, password: DEMO_PASSWORD },
  ];
  for (const body of bodies) {
    const r = await api("POST", "/api/demo-login", { body });
    assert.equal(r.status, 400, `body ${JSON.stringify(body)} ⇒ ${r.status}`);
    assert.deepEqual(r.body, { error: "Vui lòng nhập email và mật khẩu" }, `body ${JSON.stringify(body)}`);
  }
});

// ---------------------------------------------------------------- Header người dùng (HT-BR-02)

test("[HT-AC-01.5] [HT-BR-02] GET /api/me không có header ⇒ 401 Thiếu tài khoản demo", async () => {
  const r = await api("GET", "/api/me");
  await assertError(r, 401, "Thiếu tài khoản demo");
});

test("[HT-BR-02] header không đọc ra số (abc) ⇒ 401 Tài khoản demo không hợp lệ", async () => {
  const r = await api("GET", "/api/me", { headers: { "X-Demo-User-Id": "abc" } });
  await assertError(r, 401, "Tài khoản demo không hợp lệ");
});

test("[HT-BR-02] header là số nhưng không có người dùng (999) ⇒ 401 Không tìm thấy tài khoản demo", async () => {
  const r = await api("GET", "/api/me", { as: 999 });
  await assertError(r, 401, "Không tìm thấy tài khoản demo");
});

test("[HT-BR-02] [CHARACTERIZATION] header 1abc được đọc thành người dùng 1", async () => {
  // HT-GAP-11: header được đọc bằng parseInt nên "1abc" ⇒ người dùng 1.
  // Nếu tính năng mới cố ý đổi hành vi này, cập nhật test kèm quyết định đã duyệt.
  const r = await api("GET", "/api/me", { headers: { "X-Demo-User-Id": "1abc" } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { data: EXPECTED_USERS[USERS.AN] });
});

test("[HT-BR-02] [HT-BR-04] /api/me gắn đúng người dùng theo header cho cả patient và staff", async () => {
  for (const id of [USERS.AN, USERS.MAI]) {
    const r = await api("GET", "/api/me", { as: id });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { data: EXPECTED_USERS[id] });
  }
});

test("[HT-BR-02] mọi endpoint cần đăng nhập đều trả 401 Thiếu tài khoản demo khi không có header, không đổi dữ liệu", async () => {
  const protectedEndpoints = [
    ["GET", "/api/me"],
    ["GET", "/api/specializations"],
    ["GET", "/api/doctors"],
    ["GET", "/api/doctors/1/slots"],
    ["GET", "/api/slots/available"],
    ["GET", "/api/slots"],
    ["POST", "/api/slots", { doctorId: 1, date: "2099-01-20", startTime: "11:00", endTime: "11:30" }],
    ["PUT", `/api/slots/${SLOTS.FREE_TOMORROW}`, { status: "booked" }],
    ["POST", "/api/appointments", { slotId: SLOTS.FREE_TODAY }],
    ["GET", "/api/my-appointments"],
    ["GET", "/api/appointments"],
    ["POST", `/api/appointments/${APPOINTMENTS.AN_BOOKED}/confirm`],
    ["POST", `/api/appointments/${APPOINTMENTS.AN_BOOKED}/cancel`],
  ];
  const before = await sql("select id, status from slots order by id");
  const beforeAppts = await sql("select id, status from appointments order by id");
  for (const [method, path, body] of protectedEndpoints) {
    const r = await api(method, path, { body });
    assert.equal(r.status, 401, `${method} ${path} ⇒ ${r.status}`);
    assert.deepEqual(r.body, { error: "Thiếu tài khoản demo" }, `${method} ${path}`);
  }
  assert.deepEqual(await sql("select id, status from slots order by id"), before);
  assert.deepEqual(await sql("select id, status from appointments order by id"), beforeAppts);
});

test("[HT-BR-02] GET /health ⇒ 200 ok true, service medbook, không cần header", async () => {
  const r = await api("GET", "/health");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, service: "medbook" });
});

test("[HT-BR-02] /api/demo-users và /api/demo-login không cần header", async () => {
  const users = await api("GET", "/api/demo-users");
  assert.equal(users.status, 200);
  const login = await api("POST", "/api/demo-login", { body: { email: "an@medbook.local", password: DEMO_PASSWORD } });
  assert.equal(login.status, 200);
});

test("[HT-BR-02] /api/khong-ton-tai ⇒ 404 Không tìm thấy API, có hay không có header", async () => {
  for (const opts of [{}, { as: USERS.AN }, { as: USERS.MAI }]) {
    const r = await api("GET", "/api/khong-ton-tai", opts);
    await assertError(r, 404, "Không tìm thấy API");
  }
  const post = await api("POST", "/api/khong-ton-tai", { as: USERS.AN, body: {} });
  await assertError(post, 404, "Không tìm thấy API");
});

// ---------------------------------------------------------------- Không lộ mật khẩu (HT-BR-04)

test("[HT-BR-04] /api/demo-users ⇒ đủ 8 tài khoản, mỗi tài khoản chỉ có id, name, email, role, patientId", async () => {
  const r = await api("GET", "/api/demo-users");
  assert.equal(r.status, 200);
  assert.equal(r.body.data.length, 8);
  for (const user of r.body.data) {
    assert.deepEqual(Object.keys(user).sort(), USER_KEYS, `user ${user.id}`);
    assert.deepEqual(user, EXPECTED_USERS[user.id], `user ${user.id}`);
  }
  assert.deepEqual(r.body.data.map((u) => u.id).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]);
  assertNoPassword(r);
});

test("[HT-API-02] /api/demo-users sắp theo vai trò rồi tên", async () => {
  // Thứ tự là hợp đồng của endpoint (HT-API-02), không thuộc luật nghiệp vụ nào; "không lộ mật khẩu" (HT-BR-04)
  // của cùng endpoint được kiểm ở test "/api/demo-users ⇒ đủ 8 tài khoản, mỗi tài khoản chỉ có ...".
  const r = await api("GET", "/api/demo-users");
  assert.equal(r.status, 200);
  const roles = r.body.data.map((u) => u.role);
  assert.deepEqual(roles, ["patient", "patient", "patient", "patient", "patient", "staff", "staff", "staff"]);
  // Thứ tự tên theo collation của DB (tên tiếng Việt có Đ phụ thuộc collation) — so với chính DB sắp một mảng tên độc lập.
  for (const role of ["patient", "staff"]) {
    const names = r.body.data.filter((u) => u.role === role).map((u) => u.name);
    const sorted = (await sql("select n from unnest($1::text[]) as n order by n", [names])).map((row) => row.n);
    assert.deepEqual(names, sorted, `tên ${role} chưa sắp đúng`);
  }
  assert.deepEqual(
    r.body.data.filter((u) => u.role === "patient").map((u) => u.id).sort((a, b) => a - b),
    PATIENT_USERS,
  );
  assert.deepEqual(
    r.body.data.filter((u) => u.role === "staff").map((u) => u.id).sort((a, b) => a - b),
    STAFF_USERS,
  );
});

test("[HT-BR-04] /api/me không bao giờ trả mật khẩu, với cả 8 tài khoản", async () => {
  for (const id of [...PATIENT_USERS, ...STAFF_USERS]) {
    const r = await api("GET", "/api/me", { as: id });
    assert.equal(r.status, 200);
    assert.deepEqual(Object.keys(r.body.data).sort(), USER_KEYS, `user ${id}`);
    assert.deepEqual(r.body.data, EXPECTED_USERS[id]);
    assertNoPassword(r);
  }
});

// ---------------------------------------------------------------- Ma trận phân quyền (HT-BR-03)

test("[HT-BR-03] patient xác nhận lịch ⇒ 403 Không đủ quyền, lịch vẫn chờ xác nhận", async () => {
  const r = await api("POST", `/api/appointments/${APPOINTMENTS.AN_BOOKED}/confirm`, { as: USERS.AN });
  await assertError(r, 403, "Không đủ quyền");
  const rows = await sql("select status from appointments where id = $1", [APPOINTMENTS.AN_BOOKED]);
  assert.equal(rows[0].status, "booked");
});

test("[HT-BR-03] patient thêm slot ⇒ 403 Không đủ quyền, không slot nào được tạo", async () => {
  const before = await sql("select count(*)::int as n from slots");
  const r = await api("POST", "/api/slots", {
    as: USERS.AN,
    body: { doctorId: 2, date: "2099-01-20", startTime: "11:00", endTime: "11:30" },
  });
  await assertError(r, 403, "Không đủ quyền");
  assert.deepEqual(await sql("select count(*)::int as n from slots"), before);
});

test("[HT-BR-03] patient thêm slot với body rỗng ⇒ 403 trước khi kiểm dữ liệu (không phải 400)", async () => {
  const r = await api("POST", "/api/slots", { as: USERS.LINH, body: {} });
  await assertError(r, 403, "Không đủ quyền");
});

test("[HT-BR-03] patient sửa slot ⇒ 403 Không đủ quyền, slot giữ nguyên", async () => {
  const before = await sql("select status, start_time, end_time from slots where id = $1", [SLOTS.FREE_TOMORROW]);
  const r = await api("PUT", `/api/slots/${SLOTS.FREE_TOMORROW}`, {
    as: USERS.AN,
    body: { status: "booked", startTime: "07:00", endTime: "07:30" },
  });
  await assertError(r, 403, "Không đủ quyền");
  assert.deepEqual(await sql("select status, start_time, end_time from slots where id = $1", [SLOTS.FREE_TOMORROW]), before);
});

test("[HT-BR-03] staff đặt lịch ⇒ 403 Không đủ quyền, không tạo lịch, slot vẫn trống", async () => {
  const count = await appointmentCount();
  const r = await api("POST", "/api/appointments", { as: USERS.MAI, body: { slotId: SLOTS.FREE_TODAY, type: "online" } });
  await assertError(r, 403, "Không đủ quyền");
  assert.equal(await appointmentCount(), count);
  const rows = await sql("select status from slots where id = $1", [SLOTS.FREE_TODAY]);
  assert.equal(rows[0].status, "available");
});

test("[HT-BR-03] staff xem lịch của tôi ⇒ 403 Không đủ quyền", async () => {
  for (const id of STAFF_USERS) {
    const r = await api("GET", "/api/my-appointments", { as: id });
    await assertError(r, 403, "Không đủ quyền");
  }
});

test("[HT-BR-03] patient và staff đều xem được /api/me, chuyên khoa, bác sĩ, slot trống với cùng dữ liệu", async () => {
  const shared = [
    "/api/specializations",
    "/api/doctors",
    "/api/doctors?specializationId=1",
    "/api/doctors/1/slots",
    "/api/slots/available",
  ];
  for (const path of shared) {
    const asPatient = await api("GET", path, { as: USERS.AN });
    const asStaff = await api("GET", path, { as: USERS.MAI });
    assert.equal(asPatient.status, 200, `patient ${path}`);
    assert.equal(asStaff.status, 200, `staff ${path}`);
    assert.ok(Array.isArray(asPatient.body.data) && asPatient.body.data.length > 0, `patient ${path} rỗng`);
    assert.deepEqual(asStaff.body, asPatient.body, `${path}: hai vai trò thấy khác nhau`);
  }
  for (const id of [USERS.AN, USERS.MAI]) {
    const me = await api("GET", "/api/me", { as: id });
    assert.equal(me.status, 200);
  }
});

test("[HT-BR-03] quyền theo vai trò chứ không theo tài khoản: mọi staff 200, mọi patient 403 ở endpoint staff", async () => {
  for (const id of STAFF_USERS) {
    for (const path of ["/api/slots", "/api/appointments"]) {
      const r = await api("GET", path, { as: id });
      assert.equal(r.status, 200, `staff ${id} ${path}`);
    }
  }
  for (const id of PATIENT_USERS) {
    for (const path of ["/api/slots", "/api/appointments"]) {
      const r = await api("GET", path, { as: id });
      assert.equal(r.status, 403, `patient ${id} ${path}`);
      assert.deepEqual(r.body, { error: "Không đủ quyền" });
    }
    const mine = await api("GET", "/api/my-appointments", { as: id });
    assert.equal(mine.status, 200, `patient ${id} my-appointments`);
  }
});

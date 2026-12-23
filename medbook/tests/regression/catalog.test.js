// Hồi quy: chuyên khoa, tìm bác sĩ, khung giờ còn trống (bệnh nhân), danh sách slot quản lý (staff).
// Phạm vi: HT-US-02 (AC 02.1 → 02.4), HT-US-03 (AC 03.1, 03.2, 03.5), HT-US-10 (AC 10.1, 10.2),
//          HT-BR-12, HT-BR-13, HT-BR-03 (phần slot quản lý).
//
// Slot theo seed (ngày = current_date của DB):
//   today: 1 BS1 08:00 av · 2 BS1 08:30 booked · 9 BS5 09:30 av · 4 BS2 10:00 av · 6 BS3 14:00 av · 7 BS4 15:00 booked · 11 BS6 16:00 av
//   +1d  : 3 BS1 09:00 av · 5 BS2 10:30 av · 10 BS5 13:30 av · 8 BS4 15:30 av
//   +2d  : 12 BS6 08:00 av

const { test, assert, useServer, api, dbDate, sql, USERS, SLOTS } = require("../helpers/harness");

useServer();

const AVAILABLE_FROM_TODAY_ORDERED = [1, 9, 4, 6, 11, 3, 5, 10, 8, 12];
const ALL_FROM_TODAY_ORDERED = [1, 2, 9, 4, 6, 7, 11, 3, 5, 10, 8, 12];

// Bác sĩ theo seed, đúng thứ tự: tên chuyên khoa rồi tên bác sĩ.
const DOCTORS_ORDERED = [
  { id: 6, name: "BS. Đặng Quốc Bảo", title: "Cơ xương khớp", room: "C-118", specializationId: 5, specialization: "Cơ xương khớp", availableSlots: 2 },
  { id: 2, name: "BS. Nguyễn Thu Mai", title: "Chuyên khoa Da liễu", room: "B-105", specializationId: 2, specialization: "Da liễu", availableSlots: 2 },
  { id: 3, name: "BS. Lê Minh Quân", title: "Chuyên khoa Nhi khoa", room: "C-302", specializationId: 3, specialization: "Nhi khoa", availableSlots: 1 },
  { id: 5, name: "BS. Vũ Ngọc Hà", title: "Tai mũi họng", room: "B-210", specializationId: 4, specialization: "Tai mũi họng", availableSlots: 2 },
  { id: 4, name: "BS. Hoàng Anh Tuấn", title: "Tư vấn Tim mạch", room: "A-204", specializationId: 1, specialization: "Tim mạch", availableSlots: 1 },
  { id: 1, name: "BS. Phạm Mạnh Hùng", title: "Chuyên khoa Tim mạch", room: "A-201", specializationId: 1, specialization: "Tim mạch", availableSlots: 2 },
];

/** So khớp các trường mong đợi (thêm trường mới không làm test đỏ; thiếu / đổi tên / đổi giá trị thì đỏ). */
function assertFields(actual, expected, label) {
  for (const [key, value] of Object.entries(expected)) {
    assert.ok(Object.prototype.hasOwnProperty.call(actual, key), `${label}: thiếu trường ${key}`);
    assert.deepEqual(actual[key], value, `${label}.${key}`);
  }
}

/** Bác sĩ với availableSlots ép về số (HT-GAP-16: API trả chuỗi). */
function normalizeDoctor(d) {
  return { ...d, availableSlots: Number(d.availableSlots) };
}

async function getDoctors(query = "", as = USERS.AN) {
  const r = await api("GET", `/api/doctors${query}`, { as });
  assert.equal(r.status, 200, `GET /api/doctors${query}: ${r.text}`);
  assert.ok(Array.isArray(r.body.data));
  return r.body.data;
}

async function ids(path, as = USERS.AN) {
  const r = await api("GET", path, { as });
  assert.equal(r.status, 200, `GET ${path}: ${r.text}`);
  assert.ok(Array.isArray(r.body.data));
  return r.body.data.map((s) => s.id);
}

async function createSlot(body) {
  const r = await api("POST", "/api/slots", { as: USERS.MAI, body });
  assert.equal(r.status, 201, `tạo slot: ${r.text}`);
  return r.body.data;
}

/**
 * Dựng slot thẳng trong DB (tiền điều kiện), dùng cho slot ở NGÀY QUÁ KHỨ: API thêm slot hiện nhận ngày quá khứ
 * chỉ vì thiếu kiểm tra (HT-GAP-05) — không dựa vào lỗ hổng đó để dựng dữ liệu. offsetDays tính theo ngày của DB.
 */
async function insertSlot({ doctorId, offsetDays, startTime, endTime, status = "available" }) {
  const rows = await sql(
    `insert into slots (doctor_id, date, start_time, end_time, status)
     values ($1, current_date + $2::int, $3, $4, $5) returning id`,
    [doctorId, offsetDays, startTime, endTime, status],
  );
  return rows[0].id;
}

async function blockSlot(slotId) {
  const r = await api("PUT", `/api/slots/${slotId}`, { as: USERS.MAI, body: { status: "booked" } });
  assert.equal(r.status, 200, `chặn slot ${slotId}: ${r.text}`);
}

async function book(as, slotId) {
  const r = await api("POST", "/api/appointments", { as, body: { slotId } });
  assert.equal(r.status, 201, `đặt slot ${slotId}: ${r.text}`);
  return r.body.data;
}

// ---------------------------------------------------------------- Chuyên khoa

test("[HT-BR-13] /api/specializations ⇒ 5 chuyên khoa sắp theo tên", async () => {
  const r = await api("GET", "/api/specializations", { as: USERS.AN });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data, [
    { id: 5, name: "Cơ xương khớp" },
    { id: 2, name: "Da liễu" },
    { id: 3, name: "Nhi khoa" },
    { id: 4, name: "Tai mũi họng" },
    { id: 1, name: "Tim mạch" },
  ]);
});

// ---------------------------------------------------------------- Tìm bác sĩ (HT-BR-13)

test("[HT-AC-02.1] [HT-BR-13] không lọc ⇒ đủ 6 bác sĩ, sắp theo chuyên khoa rồi tên, kèm chuyên khoa, phòng, số giờ trống", async () => {
  const doctors = await getDoctors();
  assert.equal(doctors.length, 6);
  assert.deepEqual(doctors.map((d) => d.id), DOCTORS_ORDERED.map((d) => d.id));
  doctors.forEach((d, i) => assertFields(normalizeDoctor(d), DOCTORS_ORDERED[i], `bác sĩ ${d.id}`));
});

test("[HT-AC-02.1] [HT-BR-13] [CHARACTERIZATION] availableSlots trả về dạng chuỗi số", async () => {
  // HT-GAP-16: count() của PostgreSQL là bigint ⇒ pg trả chuỗi ("2"), giao diện ép bằng Number().
  // Nếu tính năng mới cố ý đổi hành vi này (trả số), cập nhật test kèm quyết định đã duyệt.
  const doctors = await getDoctors();
  for (const d of doctors) {
    assert.equal(typeof d.availableSlots, "string", `bác sĩ ${d.id}`);
    assert.match(d.availableSlots, /^\d+$/);
  }
  assert.equal(doctors.find((d) => d.id === 1).availableSlots, "2");
});

test("[HT-AC-02.1] [HT-BR-13] availableSlots chỉ đếm slot còn trống có ngày từ hôm nay", async () => {
  const countOf = async (doctorId) => Number((await getDoctors()).find((d) => d.id === doctorId).availableSlots);
  assert.equal(await countOf(1), 2); // slot 1, 3 (slot 2 đã đặt không tính)

  await insertSlot({ doctorId: 1, offsetDays: -1, startTime: "07:00", endTime: "07:30" });
  assert.equal(await countOf(1), 2, "slot trống hôm qua không được tính");

  await createSlot({ doctorId: 1, date: await dbDate(5), startTime: "07:00", endTime: "07:30" });
  assert.equal(await countOf(1), 3, "slot trống tương lai phải được tính");

  await blockSlot(SLOTS.FREE_TOMORROW);
  assert.equal(await countOf(1), 2, "slot bị chặn không được tính");

  await book(USERS.AN, SLOTS.FREE_TODAY);
  assert.equal(await countOf(1), 1, "slot vừa được đặt không được tính");
  assert.equal(await countOf(4), 1, "bác sĩ khác không bị ảnh hưởng");
});

test("[HT-BR-13] bác sĩ chưa có slot nào vẫn hiện trong danh sách với availableSlots = 0", async () => {
  // Không có API thêm bác sĩ ⇒ dựng thẳng trong DB. Đếm giờ trống phải dùng LEFT JOIN: join thường làm bác sĩ này biến mất.
  const [{ id }] = await sql(
    "insert into doctors (name, title, room, specialization_id) values ($1, $2, $3, $4) returning id",
    ["BS. Trịnh Văn Mới", "Chuyên khoa Nhi khoa", "C-999", 3],
  );

  const found = await getDoctors(`?q=${encodeURIComponent("Trịnh Văn Mới")}`);
  assert.equal(found.length, 1);
  assertFields(normalizeDoctor(found[0]), {
    id, name: "BS. Trịnh Văn Mới", title: "Chuyên khoa Nhi khoa", room: "C-999",
    specializationId: 3, specialization: "Nhi khoa", availableSlots: 0,
  }, "bác sĩ mới");

  const all = await getDoctors();
  assert.equal(all.length, 7);
  assert.deepEqual(all.map((d) => d.id), [6, 2, 3, id, 5, 4, 1], "bác sĩ mới đứng sau BS. Lê Minh Quân trong Nhi khoa");
  assert.equal(Number(all.find((d) => d.id === id).availableSlots), 0);
  // Bác sĩ cũ giữ nguyên số giờ trống
  all.filter((d) => d.id !== id).forEach((d) =>
    assert.equal(Number(d.availableSlots), DOCTORS_ORDERED.find((x) => x.id === d.id).availableSlots, `bác sĩ ${d.id}`));

  assert.deepEqual((await getDoctors("?specializationId=3")).map((d) => d.id), [3, id]);
});

test("[HT-AC-02.2] [HT-BR-13] lọc chuyên khoa Tim mạch (mã 1) ⇒ chỉ 2 bác sĩ Tim mạch", async () => {
  const doctors = await getDoctors("?specializationId=1");
  assert.deepEqual(doctors.map((d) => d.id), [4, 1]);
  for (const d of doctors) {
    assert.equal(d.specializationId, 1);
    assert.equal(d.specialization, "Tim mạch");
  }
  assert.deepEqual((await getDoctors("?specializationId=3")).map((d) => d.id), [3]);
});

test("[HT-AC-02.2] [HT-BR-13] specializationId không đọc ra số bị bỏ qua ⇒ đủ 6 bác sĩ", async () => {
  const doctors = await getDoctors("?specializationId=abc");
  assert.deepEqual(doctors.map((d) => d.id), DOCTORS_ORDERED.map((d) => d.id));
});

test("[HT-AC-02.3] [HT-BR-13] tìm tên hùng hoặc Hùng (không phân biệt hoa thường, cắt khoảng trắng) ⇒ chỉ BS. Phạm Mạnh Hùng", async () => {
  for (const q of ["hùng", "Hùng", "  Hùng  "]) {
    const doctors = await getDoctors(`?q=${encodeURIComponent(q)}`);
    assert.deepEqual(doctors.map((d) => d.id), [1], `q=${JSON.stringify(q)}`);
    assert.equal(doctors[0].name, "BS. Phạm Mạnh Hùng");
  }
});

test("[HT-AC-02.3] [HT-BR-13] tìm tên có dấu viết hoa HÙNG hoặc cụm phạm mạnh ⇒ chỉ BS. Phạm Mạnh Hùng", async () => {
  // Không phân biệt hoa thường phải đúng cả với chữ có dấu (Ù hoa ↔ ù thường, ạ ↔ Ạ) — phụ thuộc ctype của DB (UTF-8).
  for (const q of ["HÙNG", "phạm mạnh", "PHẠM MẠNH HÙNG"]) {
    const doctors = await getDoctors(`?q=${encodeURIComponent(q)}`);
    assert.deepEqual(doctors.map((d) => d.id), [1], `q=${JSON.stringify(q)}`);
    assert.equal(doctors[0].name, "BS. Phạm Mạnh Hùng");
  }
});

test("[HT-AC-02.3] [HT-BR-13] tìm theo chuỗi con giữa tên: minh ⇒ chỉ BS. Lê Minh Quân", async () => {
  const doctors = await getDoctors("?q=minh");
  assert.deepEqual(doctors.map((d) => d.id), [3]);
  const bs = await getDoctors("?q=bs.");
  assert.equal(bs.length, 6, "chuỗi chung BS. phải khớp cả 6");
});

test("[HT-AC-02.3] [HT-BR-13] kết hợp chuyên khoa và tên theo AND", async () => {
  assert.deepEqual((await getDoctors("?specializationId=1&q=h%C3%B9ng")).map((d) => d.id), [1]);
  assert.deepEqual((await getDoctors("?specializationId=1&q=tu%E1%BA%A5n")).map((d) => d.id), [4]);
  assert.deepEqual(await getDoctors("?specializationId=2&q=h%C3%B9ng"), []);
});

test("[HT-AC-02.4] [HT-BR-13] tên không khớp ai ⇒ 200, danh sách rỗng", async () => {
  const r = await api("GET", "/api/doctors?q=khongaiten", { as: USERS.AN });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { data: [] });
  const r2 = await api("GET", "/api/doctors?specializationId=999", { as: USERS.AN });
  assert.equal(r2.status, 200);
  assert.deepEqual(r2.body, { data: [] });
});

test("[HT-BR-13] [CHARACTERIZATION] q=% hoặc q=_ khớp mọi bác sĩ (ký tự đại diện không được thoát)", async () => {
  // HT-GAP-17: % và _ trong q không được thoát ⇒ khớp mọi tên.
  // Nếu tính năng mới cố ý đổi hành vi này, cập nhật test kèm quyết định đã duyệt.
  assert.equal((await getDoctors("?q=%25")).length, 6);
  assert.equal((await getDoctors("?q=_")).length, 6);
});

// ---------------------------------------------------------------- Khung giờ trống (HT-BR-12)

test("[HT-AC-03.1] [HT-BR-12] slot trống của bác sĩ 1 ⇒ chỉ slot còn trống từ hôm nay, sắp theo ngày giờ, đủ trường", async () => {
  const r = await api("GET", "/api/doctors/1/slots", { as: USERS.AN });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.map((s) => s.id), [SLOTS.FREE_TODAY, SLOTS.FREE_TOMORROW]);
  const today = await dbDate(0);
  assertFields(r.body.data[0], {
    id: 1,
    doctorId: 1,
    doctorName: "BS. Phạm Mạnh Hùng",
    title: "Chuyên khoa Tim mạch",
    room: "A-201",
    specializationId: 1,
    specialization: "Tim mạch",
    date: today,
    startTime: "08:00",
    endTime: "08:30",
    status: "available",
  }, "slot 1");
  assertFields(r.body.data[1], { id: 3, date: await dbDate(1), startTime: "09:00", endTime: "09:30", status: "available" }, "slot 3");
});

test("[HT-BR-12] slot còn trống ở ngày quá khứ không xuất hiện ở danh sách bệnh nhân (biên từ hôm nay)", async () => {
  // Biên của HT-BR-12 (date >= current_date), không phải luồng chính HT-AC-03.1. Slot quá khứ dựng thẳng trong DB.
  const yesterday = await dbDate(-1);
  const pastId = await insertSlot({ doctorId: 1, offsetDays: -1, startTime: "07:00", endTime: "07:30" });
  const rows = await sql("select status, to_char(date, 'YYYY-MM-DD') as d from slots where id = $1", [pastId]);
  assert.deepEqual(rows, [{ status: "available", d: yesterday }]);

  assert.deepEqual(await ids("/api/doctors/1/slots"), [1, 3]);
  assert.deepEqual(await ids(`/api/doctors/1/slots?date=${yesterday}`), []);
  assert.deepEqual(await ids("/api/slots/available"), AVAILABLE_FROM_TODAY_ORDERED);
});

test("[HT-AC-03.1] [HT-BR-12] slot trống mới tạo cho ngày tương lai xuất hiện đúng vị trí theo ngày giờ", async () => {
  const created = await createSlot({ doctorId: 1, date: await dbDate(1), startTime: "07:00", endTime: "07:30" });
  assert.deepEqual(await ids("/api/doctors/1/slots"), [1, created.id, 3]);
});

test("[HT-AC-03.2] [HT-BR-12] lọc theo ngày ⇒ chỉ slot còn trống của đúng ngày đó", async () => {
  assert.deepEqual(await ids(`/api/doctors/1/slots?date=${await dbDate(0)}`), [1]);
  assert.deepEqual(await ids(`/api/doctors/1/slots?date=${await dbDate(1)}`), [3]);
  assert.deepEqual(await ids(`/api/doctors/6/slots?date=${await dbDate(2)}`), [12]);
  assert.deepEqual(await ids(`/api/doctors/6/slots?date=${await dbDate(0)}`), [11]);
  assert.deepEqual(await ids(`/api/doctors/1/slots?date=${await dbDate(3)}`), []);
  const r = await api("GET", `/api/doctors/1/slots?date=${await dbDate(1)}`, { as: USERS.AN });
  for (const s of r.body.data) assert.equal(s.date, await dbDate(1));
});

test("[HT-AC-03.5] [HT-BR-12] slot đã đặt theo seed không xuất hiện ở danh sách trống", async () => {
  assert.ok(!(await ids("/api/doctors/1/slots")).includes(SLOTS.BOOKED_BY_APPT1));
  assert.deepEqual(await ids("/api/doctors/4/slots"), [8]);
  const all = await ids("/api/slots/available");
  assert.ok(!all.includes(SLOTS.BOOKED_BY_APPT1));
  assert.ok(!all.includes(SLOTS.BOOKED_BY_APPT2));
  const r = await api("GET", "/api/slots/available", { as: USERS.AN });
  for (const s of r.body.data) assert.equal(s.status, "available");
});

test("[HT-AC-03.5] [HT-BR-12] slot vừa được đặt hoặc bị staff chặn biến mất khỏi danh sách trống", async () => {
  await book(USERS.HUY, SLOTS.FREE_TODAY);
  await blockSlot(SLOTS.FREE_TOMORROW);
  assert.deepEqual(await ids("/api/doctors/1/slots"), []);
  assert.deepEqual(await ids(`/api/doctors/1/slots?date=${await dbDate(1)}`), []);
  assert.deepEqual(
    await ids("/api/slots/available"),
    AVAILABLE_FROM_TODAY_ORDERED.filter((id) => id !== SLOTS.FREE_TODAY && id !== SLOTS.FREE_TOMORROW),
  );
});

test("[HT-BR-12] /api/slots/available ⇒ mọi slot còn trống từ hôm nay của mọi bác sĩ, sắp theo ngày rồi giờ", async () => {
  const r = await api("GET", "/api/slots/available", { as: USERS.AN });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.map((s) => s.id), AVAILABLE_FROM_TODAY_ORDERED);
  assert.deepEqual(new Set(r.body.data.map((s) => s.doctorId)), new Set([1, 2, 3, 4, 5, 6]));
  assertFields(r.body.data[1], {
    id: 9, doctorId: 5, doctorName: "BS. Vũ Ngọc Hà", room: "B-210", specialization: "Tai mũi họng",
    date: await dbDate(0), startTime: "09:30", endTime: "10:00", status: "available",
  }, "slot 9");
});

test("[HT-BR-12] cùng ngày cùng giờ thì sắp theo tên bác sĩ", async () => {
  const date = await dbDate(3);
  // Tạo slot của BS1 (Phạm...) TRƯỚC slot của BS4 (Hoàng...) để id tăng ngược thứ tự tên.
  const ofHung = await createSlot({ doctorId: 1, date, startTime: "07:00", endTime: "07:30" });
  const ofTuan = await createSlot({ doctorId: 4, date, startTime: "07:00", endTime: "07:30" });
  assert.ok(ofHung.id < ofTuan.id);
  const available = await ids("/api/slots/available");
  assert.deepEqual(available.slice(-2), [ofTuan.id, ofHung.id]);
  const manage = await ids(`/api/slots?date=${date}`, USERS.MAI);
  assert.deepEqual(manage, [ofTuan.id, ofHung.id]);
});

test("[HT-BR-12] /api/doctors/abc/slots ⇒ 200, mảng rỗng", async () => {
  const r = await api("GET", "/api/doctors/abc/slots", { as: USERS.AN });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { data: [] });
});

// ---------------------------------------------------------------- Slot quản lý của staff (HT-US-10)

test("[HT-AC-10.1] [HT-BR-03] staff xem slot ⇒ mọi bác sĩ từ hôm nay, cả còn trống lẫn đã đặt, đúng thứ tự", async () => {
  await insertSlot({ doctorId: 2, offsetDays: -1, startTime: "07:00", endTime: "07:30" });
  const r = await api("GET", "/api/slots", { as: USERS.MAI });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.map((s) => s.id), ALL_FROM_TODAY_ORDERED);
  const byId = Object.fromEntries(r.body.data.map((s) => [s.id, s]));
  assert.equal(byId[2].status, "booked");
  assert.equal(byId[7].status, "booked");
  assert.equal(r.body.data.filter((s) => s.status === "available").length, 10);
  assertFields(byId[7], {
    doctorId: 4, doctorName: "BS. Hoàng Anh Tuấn", room: "A-204", specializationId: 1, specialization: "Tim mạch",
    date: await dbDate(0), startTime: "15:00", endTime: "15:30", status: "booked",
  }, "slot 7");
  const today = await dbDate(0);
  for (const s of r.body.data) assert.ok(s.date >= today, `slot ${s.id} ngày ${s.date} < hôm nay`);
});

test("[HT-AC-10.1] [HT-BR-03] staff lọc slot theo ngày, ngày quá khứ ⇒ rỗng", async () => {
  const yesterday = await dbDate(-1);
  await insertSlot({ doctorId: 2, offsetDays: -1, startTime: "07:00", endTime: "07:30" });
  assert.deepEqual(await ids(`/api/slots?date=${await dbDate(0)}`, USERS.MAI), [1, 2, 9, 4, 6, 7, 11]);
  assert.deepEqual(await ids(`/api/slots?date=${await dbDate(1)}`, USERS.MAI), [3, 5, 10, 8]);
  assert.deepEqual(await ids(`/api/slots?date=${await dbDate(2)}`, USERS.MAI), [12]);
  assert.deepEqual(await ids(`/api/slots?date=${yesterday}`, USERS.MAI), []);
});

test("[HT-AC-10.1] [HT-BR-03] slot bị chặn vẫn hiện với staff ở trạng thái đã đặt", async () => {
  await blockSlot(SLOTS.FREE_TOMORROW);
  const r = await api("GET", `/api/slots?date=${await dbDate(1)}`, { as: USERS.MAI });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.map((s) => [s.id, s.status]), [[3, "booked"], [5, "available"], [10, "available"], [8, "available"]]);
});

test("[HT-AC-10.2] [HT-BR-03] patient xem slot quản lý ⇒ 403 Không đủ quyền", async () => {
  for (const as of [USERS.AN, USERS.LINH]) {
    for (const path of ["/api/slots", `/api/slots?date=${await dbDate(0)}`]) {
      const r = await api("GET", path, { as });
      assert.equal(r.status, 403, `${as} ${path}`);
      assert.deepEqual(r.body, { error: "Không đủ quyền" });
    }
  }
});

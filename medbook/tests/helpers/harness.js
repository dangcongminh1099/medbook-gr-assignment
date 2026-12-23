const test = require("node:test");
const assert = require("node:assert/strict");
const { app, migrateAndSeed, pool } = require("../../server");

// ---- Dữ liệu mẫu ---
const USERS = Object.freeze({
  AN: 1, // patient, patientId 1 — chủ lịch hẹn 1
  MAI: 2, // staff
  LINH: 3, // patient, patientId 2 — chủ lịch hẹn 2
  HUY: 4, // patient, patientId 3
  NHI: 5, // patient, patientId 4
  NAM: 6, // patient, patientId 5
  KHANH: 7, // staff
  LAN: 8, // staff
});

const PATIENT_IDS = Object.freeze({ AN: 1, LINH: 2, HUY: 3, NHI: 4, NAM: 5 });

const SLOTS = Object.freeze({ FREE_TODAY: 1, BOOKED_BY_APPT1: 2, FREE_TOMORROW: 3, BOOKED_BY_APPT2: 7 });

const APPOINTMENTS = Object.freeze({ AN_BOOKED: 1, LINH_CONFIRMED: 2 });

const DEMO_PASSWORD = "demo123";

let server;
let baseUrl;

function useServer() {
  test.before(async () => {
    await pool.query("drop schema if exists public cascade; create schema public;");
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
}

/** Gọi API **/
async function api(method, path, { as, body, rawBody, headers = {} } = {}) {
  const finalHeaders = { "Content-Type": "application/json", ...headers };
  if (as !== undefined) finalHeaders["X-Demo-User-Id"] = String(as);
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: finalHeaders,
    body: rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  return { status: response.status, body: parsed, text };
}

async function dbDate(offsetDays = 0) {
  const { rows } = await pool.query(
    "select to_char(current_date + $1::int, 'YYYY-MM-DD') as d",
    [offsetDays],
  );
  return rows[0].d;
}

async function sql(text, params = []) {
  const { rows } = await pool.query(text, params);
  return rows;
}

module.exports = {
  test,
  assert,
  useServer,
  api,
  dbDate,
  sql,
  USERS,
  PATIENT_IDS,
  SLOTS,
  APPOINTMENTS,
  DEMO_PASSWORD,
};

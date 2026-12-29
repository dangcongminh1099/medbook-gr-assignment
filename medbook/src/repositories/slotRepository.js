const { query } = require("../db/pool");

function slotSelect(where = "") {
  return `
    select
      s.id,
      s.doctor_id as "doctorId",
      d.name as "doctorName",
      d.title,
      d.room,
      sp.id as "specializationId",
      sp.name as specialization,
      to_char(s.date, 'YYYY-MM-DD') as date,
      to_char(s.start_time, 'HH24:MI') as "startTime",
      to_char(s.end_time, 'HH24:MI') as "endTime",
      s.status
    from slots s
    join doctors d on d.id = s.doctor_id
    join specializations sp on sp.id = d.specialization_id
    ${where}
    order by s.date, s.start_time, d.name
  `;
}

const ACTIVE_RESERVATION_NOT_EXISTS =
  "not exists (select 1 from reservations r where r.slot_id = s.id and r.status = 'active' and r.expires_at > now())";

async function listAvailable() {
  return query(
    slotSelect(`where s.status = 'available' and s.date >= current_date and ${ACTIVE_RESERVATION_NOT_EXISTS}`),
  );
}

async function listAllUpcoming({ date } = {}) {
  const params = [];
  let where = "where s.date >= current_date";
  if (date) {
    params.push(date);
    where += ` and s.date = $${params.length}`;
  }
  return query(
    `
      select
        s.id,
        s.doctor_id as "doctorId",
        d.name as "doctorName",
        d.title,
        d.room,
        sp.id as "specializationId",
        sp.name as specialization,
        to_char(s.date, 'YYYY-MM-DD') as date,
        to_char(s.start_time, 'HH24:MI') as "startTime",
        to_char(s.end_time, 'HH24:MI') as "endTime",
        s.status,
        case
          when r.id is not null then json_build_object(
            'id', r.id,
            'patientId', r.patient_id,
            'patientName', rp.name,
            'patientPhone', rp.phone,
            'expiresAt', r.expires_at,
            'secondsLeft', greatest(0, ceil(extract(epoch from (r.expires_at - now()))))::int
          )
          else null
        end as "activeReservation"
      from slots s
      join doctors d on d.id = s.doctor_id
      join specializations sp on sp.id = d.specialization_id
      left join reservations r on r.slot_id = s.id and r.status = 'active' and r.expires_at > now()
      left join patients rp on rp.id = r.patient_id
      ${where}
      order by s.date, s.start_time, d.name
    `,
    params,
  );
}

async function listAvailableByDoctor(doctorId, date) {
  const params = [doctorId];
  let where = `where s.doctor_id = $1 and s.status = 'available' and s.date >= current_date and ${ACTIVE_RESERVATION_NOT_EXISTS}`;
  if (date) {
    params.push(date);
    where += ` and s.date = $${params.length}`;
  }
  return query(slotSelect(where), params);
}

async function createSlot({ doctorId, date, startTime, endTime, status = "available" }) {
  const rows = await query(
    `insert into slots (doctor_id, date, start_time, end_time, status)
     values ($1, $2, $3, $4, $5)
     returning id`,
    [doctorId, date, startTime, endTime, status],
  );
  return findDetailedById(rows[0].id);
}

async function findDetailedById(id) {
  const rows = await query(slotSelect("where s.id = $1"), [id]);
  return rows[0] || null;
}

async function findForUpdate(client, slotId) {
  const result = await client.query(
    "select id, status from slots where id = $1 for update",
    [slotId],
  );
  return result.rows[0] || null;
}

async function updateStatus(client, slotId, status) {
  await client.query("update slots set status = $2 where id = $1", [slotId, status]);
}

async function updateSlot({ id, startTime, endTime, status }, client = null) {
  const sql = `update slots
     set
       start_time = coalesce($2, start_time),
       end_time = coalesce($3, end_time),
       status = coalesce($4, status)
     where id = $1
     returning id`;
  const params = [id, startTime || null, endTime || null, status || null];
  const rows = client ? (await client.query(sql, params)).rows : await query(sql, params);
  return rows[0] ? findDetailedById(rows[0].id) : null;
}

module.exports = {
  slotSelect,
  listAvailable,
  listAllUpcoming,
  listAvailableByDoctor,
  createSlot,
  findDetailedById,
  findForUpdate,
  updateStatus,
  updateSlot,
};

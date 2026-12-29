const { query } = require("../db/pool");

function reservationSelect(where = "", orderBy = "order by r.created_at desc, r.id desc") {
  return `
    select
      r.id,
      r.slot_id as "slotId",
      r.patient_id as "patientId",
      p.name as "patientName",
      p.phone as "patientPhone",
      s.doctor_id as "doctorId",
      d.name as "doctorName",
      sp.name as specialization,
      d.room,
      to_char(s.date, 'YYYY-MM-DD') as date,
      to_char(s.start_time, 'HH24:MI') as "startTime",
      to_char(s.end_time, 'HH24:MI') as "endTime",
      r.status,
      to_char(r.created_at, 'YYYY-MM-DD HH24:MI') as "createdAt",
      r.expires_at as "expiresAt",
      greatest(0, ceil(extract(epoch from (r.expires_at - now()))))::int as "secondsLeft",
      r.appointment_id as "appointmentId"
    from reservations r
    join patients p on p.id = r.patient_id
    join slots s on s.id = r.slot_id
    join doctors d on d.id = s.doctor_id
    join specializations sp on sp.id = d.specialization_id
    ${where}
    ${orderBy}
  `;
}

async function findById(id) {
  const rows = await query(reservationSelect("where r.id = $1", ""), [id]);
  return rows[0] || null;
}

async function findActiveByPatient(patientId, client = null) {
  const sql = reservationSelect(
    "where r.patient_id = $1 and r.status = 'active' and r.expires_at > now()",
    "",
  );
  if (client) {
    const result = await client.query(sql, [patientId]);
    return result.rows[0] || null;
  }
  const rows = await query(sql, [patientId]);
  return rows[0] || null;
}

async function findActiveBySlot(client, slotId) {
  const result = await client.query(
    reservationSelect("where r.slot_id = $1 and r.status = 'active' and r.expires_at > now()", ""),
    [slotId],
  );
  return result.rows[0] || null;
}

async function hasActiveForSlot(client, slotId) {
  const result = await client.query(
    `select 1 from reservations
     where slot_id = $1 and status = 'active' and expires_at > now()`,
    [slotId],
  );
  return result.rows.length > 0;
}

// Dọn các bản ghi active đã quá expires_at của slot hoặc patient trước khi insert mới
// để nhường chỗ cho partial unique index (mỗi slot/patient tối đa 1 active).
async function expireStaleForSlotOrPatient(client, slotId, patientId) {
  await client.query(
    `update reservations
     set status = 'expired'
     where status = 'active'
       and expires_at <= now()
       and (slot_id = $1 or patient_id = $2)`,
    [slotId, patientId],
  );
}

// Kiểm tra khung giờ đã qua hoặc còn <= minLeadMinutes phút theo múi giờ chuẩn bệnh viện (HT-GAP-23, FR-004).
async function isTooSoonOrPast(client, slotId, minLeadMinutes, timezone) {
  const result = await client.query(
    `select ((s.date + s.start_time) at time zone $3) - now() <= ($2 * interval '1 minute') as "tooSoon"
     from slots s where s.id = $1`,
    [slotId, minLeadMinutes, timezone],
  );
  return result.rows[0] ? result.rows[0].tooSoon : true;
}

// Bệnh nhân đã có lịch hẹn hoạt động (booked/confirmed) trùng ngày+giờ với slot (FR-014).
async function hasClashingAppointment(client, patientId, slotId) {
  const result = await client.query(
    `select 1 from appointments a
     join slots s on s.id = a.slot_id
     join slots target on target.id = $2
     where a.patient_id = $1
       and a.status in ('booked', 'confirmed')
       and a.slot_id <> $2
       and s.date = target.date
       and s.start_time = target.start_time`,
    [patientId, slotId],
  );
  return result.rows.length > 0;
}

async function create(client, { slotId, patientId, ttlSeconds, minLeadMinutes, timezone }) {
  const result = await client.query(
    `insert into reservations (slot_id, patient_id, expires_at)
     select
       s.id,
       $2,
       least(
         now() + ($3 * interval '1 second'),
         ((s.date + s.start_time) at time zone $5) - ($4 * interval '1 minute')
       )
     from slots s
     where s.id = $1
     returning id`,
    [slotId, patientId, ttlSeconds, minLeadMinutes, timezone],
  );
  return result.rows[0];
}

async function findForUpdate(client, id) {
  const result = await client.query(
    `select id, slot_id, patient_id, status, appointment_id, (expires_at > now()) as in_time
     from reservations
     where id = $1
     for update`,
    [id],
  );
  return result.rows[0] || null;
}

async function markConverted(client, id, appointmentId) {
  await client.query(
    "update reservations set status = 'converted', appointment_id = $2 where id = $1",
    [id, appointmentId],
  );
}

async function markCancelled(client, id) {
  const result = await client.query(
    "update reservations set status = 'cancelled' where id = $1 and status = 'active' returning id",
    [id],
  );
  return result.rows[0] || null;
}

async function markExpired(client, id) {
  const result = await client.query(
    "update reservations set status = 'expired' where id = $1 and status = 'active' returning id",
    [id],
  );
  return result.rows[0] || null;
}

async function findAndExpirePending() {
  return query(
    `update reservations
     set status = 'expired'
     where status = 'active' and expires_at <= now()
     returning id, slot_id as "slotId"`,
  );
}

async function listActiveForStaff({ date } = {}) {
  const params = [];
  let where = "where r.status = 'active' and r.expires_at > now()";
  if (date) {
    params.push(date);
    where += ` and s.date = $${params.length}`;
  }
  return query(reservationSelect(where, "order by r.expires_at asc, r.id asc"), params);
}

module.exports = {
  reservationSelect,
  findById,
  findActiveByPatient,
  findActiveBySlot,
  hasActiveForSlot,
  expireStaleForSlotOrPatient,
  isTooSoonOrPast,
  hasClashingAppointment,
  create,
  findForUpdate,
  markConverted,
  markCancelled,
  markExpired,
  findAndExpirePending,
  listActiveForStaff,
};

const { query } = require("../db/pool");

function entrySelect(where = "") {
  return `
    select
      w.id,
      w.patient_id as "patientId",
      p.name as "patientName",
      w.specialization_id as "specializationId",
      sp.name as specialization,
      w.doctor_id as "doctorId",
      d.name as "doctorName",
      w.priority,
      w.status,
      to_char(w.created_at, 'YYYY-MM-DD HH24:MI') as "createdAt"
    from waitlist_entries w
    join patients p on p.id = w.patient_id
    join specializations sp on sp.id = w.specialization_id
    left join doctors d on d.id = w.doctor_id
    ${where}
  `;
}

async function patientExists(id) {
  const rows = await query("select 1 from patients where id = $1", [id]);
  return rows.length > 0;
}

async function specializationExists(id) {
  const rows = await query("select 1 from specializations where id = $1", [id]);
  return rows.length > 0;
}

async function findDoctorSpecialization(doctorId) {
  const rows = await query(
    'select specialization_id as "specializationId" from doctors where id = $1',
    [doctorId],
  );
  return rows[0] || null;
}

async function create(client, { patientId, specializationId, doctorId, priority }) {
  const result = await client.query(
    `insert into waitlist_entries (patient_id, specialization_id, doctor_id, priority)
     values ($1, $2, $3, $4)
     returning id`,
    [patientId, specializationId, doctorId || null, priority],
  );
  return result.rows[0];
}

async function findActiveDuplicate(client, { patientId, specializationId, doctorId }) {
  const result = await client.query(
    `select id from waitlist_entries
     where patient_id = $1
       and specialization_id = $2
       and coalesce(doctor_id, 0) = coalesce($3::integer, 0)
       and status = 'waiting'`,
    [patientId, specializationId, doctorId || null],
  );
  return result.rows[0] || null;
}

async function findById(id) {
  const rows = await query(entrySelect("where w.id = $1"), [id]);
  return rows[0] || null;
}

// Cập nhật có điều kiện: chỉ đổi khi đang 'waiting' (Nguyên tắc V).
async function markLeft(id) {
  const rows = await query(
    "update waitlist_entries set status = 'left' where id = $1 and status = 'waiting' returning id",
    [id],
  );
  return rows[0] || null;
}

async function markFulfilled(client, id) {
  await client.query(
    "update waitlist_entries set status = 'fulfilled' where id = $1 and status = 'waiting'",
    [id],
  );
}

async function listByPatient(patientId) {
  return query(`${entrySelect("where w.patient_id = $1 and w.status = 'waiting'")} order by w.created_at desc, w.id desc`, [patientId]);
}

async function listWaiting({ specializationId }) {
  const params = [];
  let where = "where w.status = 'waiting'";
  if (specializationId) {
    params.push(specializationId);
    where += ` and w.specialization_id = $${params.length}`;
  }
  return query(
    `${entrySelect(where)}
     order by case w.priority when 'urgent' then 1 when 'high' then 2 else 3 end, w.created_at, w.id`,
    params,
  );
}

module.exports = {
  patientExists,
  specializationExists,
  findDoctorSpecialization,
  create,
  findActiveDuplicate,
  findById,
  markLeft,
  markFulfilled,
  listWaiting,
  listByPatient,
};

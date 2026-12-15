const { query } = require("../db/pool");

/**
 * Kiểm tra xem bác sĩ/ngày đã có slot available chưa (AC-01-04).
 */
async function hasAvailableSlot({ doctorId, specializationId, anyDoctor, preferredDate }) {
  if (anyDoctor) {
    const rows = await query(
      `select 1 from slots s
       join doctors d on d.id = s.doctor_id
       where d.specialization_id = $1 and s.date = $2 and s.status = 'available'
       limit 1`,
      [specializationId, preferredDate],
    );
    return rows.length > 0;
  }
  const rows = await query(
    `select 1 from slots
     where doctor_id = $1 and date = $2 and status = 'available'
     limit 1`,
    [doctorId, preferredDate],
  );
  return rows.length > 0;
}

/**
 * Kiểm tra trùng đăng ký chờ (AC-01-05).
 */
async function findDuplicateWaiting({ patientId, doctorId, specializationId, anyDoctor, preferredDate }) {
  const rows = await query(
    `select id from waiting_list
     where patient_id = $1
       and preferred_date = $2
       and status in ('waiting', 'offered')
       and (
         ($3 = true and specialization_id = $4 and any_doctor = true)
         or ($3 = false and doctor_id = $5)
       )
     limit 1`,
    [patientId, preferredDate, anyDoctor, specializationId, doctorId || null],
  );
  return rows[0] || null;
}

/**
 * Kiểm tra bệnh nhân đã có lịch hẹn đang hoạt động (booked hoặc confirmed) trong ngày (AC-01-03, BR-02).
 */
async function hasActiveAppointmentOnDate(patientId, preferredDate) {
  const rows = await query(
    `select 1 from appointments a
     join slots s on s.id = a.slot_id
     where a.patient_id = $1
       and s.date = $2
       and a.status in ('booked', 'confirmed')
     limit 1`,
    [patientId, preferredDate],
  );
  return rows.length > 0;
}

async function create({ patientId, specializationId, doctorId, anyDoctor, preferredDate }) {
  const rows = await query(
    `insert into waiting_list (patient_id, specialization_id, doctor_id, any_doctor, preferred_date)
     values ($1, $2, $3, $4, $5)
     returning id, patient_id as "patientId", specialization_id as "specializationId",
               doctor_id as "doctorId", any_doctor as "anyDoctor",
               to_char(preferred_date, 'YYYY-MM-DD') as "preferredDate",
               priority, status, timeout_count as "timeoutCount", created_at as "createdAt"`,
    [patientId, specializationId, doctorId || null, Boolean(anyDoctor), preferredDate],
  );
  return rows[0];
}

async function listByPatient(patientId) {
  return query(
    `select w.id, w.patient_id as "patientId", w.specialization_id as "specializationId",
            sp.name as specialization, w.doctor_id as "doctorId", d.name as "doctorName",
            w.any_doctor as "anyDoctor", to_char(w.preferred_date, 'YYYY-MM-DD') as "preferredDate",
            w.priority, w.status, w.timeout_count as "timeoutCount", w.created_at as "createdAt"
     from waiting_list w
     join specializations sp on sp.id = w.specialization_id
     left join doctors d on d.id = w.doctor_id
     where w.patient_id = $1
     order by w.created_at desc`,
    [patientId],
  );
}

async function findById(id) {
  const rows = await query(
    `select id, patient_id as "patientId", specialization_id as "specializationId",
            doctor_id as "doctorId", any_doctor as "anyDoctor",
            to_char(preferred_date, 'YYYY-MM-DD') as "preferredDate",
            priority, status, timeout_count as "timeoutCount"
     from waiting_list where id = $1`,
    [id],
  );
  return rows[0] || null;
}

async function listAll({ date, specializationId, doctorId, priority } = {}) {
  const params = [];
  const clauses = ["1=1"];
  if (date) {
    params.push(date);
    clauses.push(`w.preferred_date = $${params.length}`);
  }
  if (specializationId) {
    params.push(specializationId);
    clauses.push(`w.specialization_id = $${params.length}`);
  }
  if (doctorId) {
    params.push(doctorId);
    clauses.push(`w.doctor_id = $${params.length}`);
  }
  if (priority) {
    params.push(priority);
    clauses.push(`w.priority = $${params.length}`);
  }
  return query(
    `select w.id, w.patient_id as "patientId", p.name as "patientName", p.phone as "patientPhone",
            w.specialization_id as "specializationId", sp.name as specialization,
            w.doctor_id as "doctorId", d.name as "doctorName",
            w.any_doctor as "anyDoctor", to_char(w.preferred_date, 'YYYY-MM-DD') as "preferredDate",
            w.priority, w.status, w.timeout_count as "timeoutCount", w.created_at as "createdAt"
     from waiting_list w
     join patients p on p.id = w.patient_id
     join specializations sp on sp.id = w.specialization_id
     left join doctors d on d.id = w.doctor_id
     where ${clauses.join(" and ")}
     order by case w.priority when 'High' then 1 when 'Medium' then 2 else 3 end, w.created_at asc`,
    params,
  );
}

async function updateStatus(id, status, client = null) {
  const sql = `update waiting_list set status = $2 where id = $1 returning id, status`;
  if (client) {
    const res = await client.query(sql, [id, status]);
    return res.rows[0] || null;
  }
  const rows = await query(sql, [id, status]);
  return rows[0] || null;
}

async function updatePriority(id, priority) {
  const rows = await query(
    `update waiting_list set priority = $2 where id = $1
     returning id, priority, status`,
    [id, priority],
  );
  return rows[0] || null;
}

/**
 * Tìm ứng viên phù hợp nhất cho slot (BR-WL-03, BR-WL-06, AC-03-02, AC-03-03, AC-10-06):
 * - Priority (High > Medium > Normal) -> FIFO (created_at ASC), không phân biệt any_doctor
 * - Loại trừ ứng viên đã có offer rejected/expired cho chính slot_id này
 * - Loại trừ ứng viên đã có lịch hẹn (booked/confirmed) trùng khung giờ của slot
 */
async function findBestCandidateForSlot(client, { slotId, doctorId, specializationId, date, startTime, endTime }) {
  const res = await client.query(
    `select w.id, w.patient_id as "patientId", w.priority
     from waiting_list w
     where w.status = 'waiting'
       and w.preferred_date = $1
       and (w.doctor_id = $2 or (w.any_doctor = true and w.specialization_id = $3))
       and not exists (
         select 1 from slot_offers so
         where so.slot_id = $4 and so.patient_id = w.patient_id and so.status in ('rejected', 'expired')
       )
       and not exists (
         select 1 from appointments a
         join slots s2 on s2.id = a.slot_id
         where a.patient_id = w.patient_id
           and a.status in ('booked', 'confirmed')
           and s2.date = $1
           and s2.start_time < $6 and s2.end_time > $5
       )
     order by case w.priority when 'High' then 1 when 'Medium' then 2 else 3 end, w.created_at asc
     limit 1
     for update of w skip locked`,
    [date, doctorId, specializationId, slotId, startTime, endTime],
  );
  return res.rows[0] || null;
}

async function incrementTimeoutAndDeactivateIfNeeded(client, waitingListId) {
  const res = await client.query(
    `update waiting_list
     set timeout_count = timeout_count + 1,
         status = case when timeout_count + 1 >= 2 then 'inactive' else 'waiting' end
     where id = $1
     returning id, timeout_count as "timeoutCount", status`,
    [waitingListId],
  );
  return res.rows[0] || null;
}

module.exports = {
  hasAvailableSlot,
  findDuplicateWaiting,
  hasActiveAppointmentOnDate,
  create,
  listByPatient,
  findById,
  listAll,
  updateStatus,
  updatePriority,
  findBestCandidateForSlot,
  incrementTimeoutAndDeactivateIfNeeded,
};

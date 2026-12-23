const { query } = require("../db/pool");

function offerSelect(where = "") {
  return `
    select
      o.id,
      o.status,
      to_char(o.created_at, 'YYYY-MM-DD HH24:MI') as "createdAt",
      to_char(o.expires_at, 'YYYY-MM-DD HH24:MI') as "expiresAt",
      (o.expires_at <= now()) as "isExpired",
      o.slot_id as "slotId",
      o.patient_id as "patientId",
      p.name as "patientName",
      p.phone as "patientPhone",
      d.name as "doctorName",
      sp.name as specialization,
      d.room,
      to_char(s.date, 'YYYY-MM-DD') as date,
      to_char(s.start_time, 'HH24:MI') as "startTime",
      to_char(s.end_time, 'HH24:MI') as "endTime",
      extract(epoch from (o.expires_at - now()))::int as "secondsLeft"
    from appointment_offers o
    join patients p on p.id = o.patient_id
    join slots s on s.id = o.slot_id
    join doctors d on d.id = s.doctor_id
    join specializations sp on sp.id = d.specialization_id
    ${where}
    order by o.created_at desc, o.id desc
  `;
}

async function listByPatientId(patientId) {
  return query(offerSelect("where o.patient_id = $1"), [patientId]);
}

async function listForStaff({ slotId, status }) {
  const params = [];
  const filters = [];
  if (slotId) {
    params.push(slotId);
    filters.push(`o.slot_id = $${params.length}`);
  }
  if (status) {
    params.push(status);
    filters.push(`o.status = $${params.length}`);
  }
  const where = filters.length ? `where ${filters.join(" and ")}` : "";
  return query(offerSelect(where), params);
}

// Cập nhật có điều kiện, không đọc-rồi-ghi (Nguyên tắc V); trả về slot của các offer vừa hết hạn.
async function findAndExpirePending() {
  return query(
    `update appointment_offers set status = 'expired'
     where status = 'pending' and expires_at <= now()
     returning slot_id as "slotId"`,
  );
}

async function create(client, { slotId, waitlistEntryId, patientId, ttlMinutes }) {
  const result = await client.query(
    `insert into appointment_offers (slot_id, waitlist_entry_id, patient_id, expires_at)
     values ($1, $2, $3, now() + ($4 * interval '1 minute'))
     returning id`,
    [slotId, waitlistEntryId, patientId, ttlMinutes],
  );
  return result.rows[0];
}

async function findForUpdate(client, id) {
  const result = await client.query(
    `select id, slot_id, waitlist_entry_id, patient_id, status, (expires_at > now()) as in_time
     from appointment_offers where id = $1 for update`,
    [id],
  );
  return result.rows[0] || null;
}

async function updateStatus(client, id, status) {
  await client.query("update appointment_offers set status = $2 where id = $1", [id, status]);
}

// Đọc slot bằng đúng connection của transaction (không mượn thêm connection từ pool).
async function findSlotForMatching(client, slotId) {
  const result = await client.query(
    `select
       s.id,
       s.doctor_id as "doctorId",
       d.specialization_id as "specializationId",
       to_char(s.date, 'YYYY-MM-DD') as date,
       to_char(s.start_time, 'HH24:MI') as "startTime"
     from slots s join doctors d on d.id = s.doctor_id
     where s.id = $1`,
    [slotId],
  );
  return result.rows[0] || null;
}

// Bệnh nhân đã có lịch hẹn khác (booked/confirmed) trùng đúng ngày giờ với slot (FR-008).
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

async function hasPendingForSlot(client, slotId) {
  const result = await client.query(
    "select 1 from appointment_offers where slot_id = $1 and status = 'pending'",
    [slotId],
  );
  return result.rows.length > 0;
}

// Slot bắt đầu trong dưới minutes phút kể từ bây giờ (FR-009, OF-BR-05).
async function startsWithin(client, slotId, minutes) {
  const result = await client.query(
    `select (date + start_time) - localtimestamp < ($2 * interval '1 minute') as "tooSoon"
     from slots where id = $1`,
    [slotId, minutes],
  );
  return result.rows[0] ? result.rows[0].tooSoon : false;
}

// Ứng viên phù hợp nhất cho slot theo FR-007 → FR-008 → FR-015 → FR-017.
async function findBestCandidate(client, slot) {
  const result = await client.query(
    `select w.id as "waitlistEntryId", w.patient_id as "patientId"
     from waitlist_entries w
     where w.status = 'waiting'
       and w.specialization_id = $1
       and (w.doctor_id is null or w.doctor_id = $2)
       and not exists (
         select 1 from appointments a
         join slots s on s.id = a.slot_id
         where a.patient_id = w.patient_id
           and a.status in ('booked', 'confirmed')
           and s.date = $3::date
           and s.start_time = $4::time
       )
       and not exists (
         select 1 from appointment_offers o
         where o.patient_id = w.patient_id
           and o.slot_id = $5
           and o.status in ('declined', 'expired')
       )
       and not exists (
         select 1 from appointment_offers o
         where o.patient_id = w.patient_id and o.status = 'pending'
       )
     order by
       case w.priority when 'urgent' then 1 when 'high' then 2 else 3 end,
       w.created_at,
       w.id
     limit 1`,
    [slot.specializationId, slot.doctorId, slot.date, slot.startTime, slot.id],
  );
  return result.rows[0] || null;
}

module.exports = {
  listByPatientId,
  listForStaff,
  findAndExpirePending,
  create,
  findForUpdate,
  updateStatus,
  startsWithin,
  findSlotForMatching,
  hasPendingForSlot,
  hasClashingAppointment,
  findBestCandidate,
};

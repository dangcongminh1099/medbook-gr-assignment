const { pool } = require("../db/pool");

async function createEntry({ patientId, specialty, doctorId, desiredDate, visitType }) {
  const { rows } = await pool.query(
    `insert into waiting_list_entries (patient_id, specialty, doctor_id, desired_date, visit_type)
     values ($1, $2, $3, $4, $5)
     returning id, patient_id, specialty, doctor_id, desired_date::text as desired_date,
               visit_type, priority, status, created_at`,
    [patientId, specialty, doctorId || null, desiredDate, visitType || null]
  );
  return rows[0];
}

async function findEntryById(entryId, client = pool) {
  const { rows } = await client.query(
    `select id, patient_id, specialty, doctor_id, desired_date::text as desired_date,
            visit_type, priority, status, created_at
     from waiting_list_entries
     where id = $1`,
    [entryId]
  );
  return rows[0] || null;
}

async function findEntriesByPatient(patientId) {
  const { rows } = await pool.query(
    `select w.id, w.patient_id, w.specialty, w.doctor_id, d.name as doctor_name,
            w.desired_date::text as desired_date, w.visit_type, w.priority, w.status, w.created_at
     from waiting_list_entries w
     left join doctors d on d.id = w.doctor_id
     where w.patient_id = $1
     order by w.created_at desc`,
    [patientId]
  );
  return rows;
}

async function findPendingOffersByPatient(patientId) {
  const { rows } = await pool.query(
    `select o.id, o.entry_id, o.slot_id, o.attempt_no, o.status, o.expires_at, o.created_at,
            s.date::text as slot_date, s.start_time::text as start_time, s.end_time::text as end_time,
            d.name as doctor_name, sp.name as specialty
     from waiting_list_offers o
     join slots s on s.id = o.slot_id
     join doctors d on d.id = s.doctor_id
     join specializations sp on sp.id = d.specialization_id
     where o.patient_id = $1 and o.status = 'pending' and o.expires_at > now()
     order by o.created_at desc`,
    [patientId]
  );
  return rows;
}

async function findAllEntriesForStaff() {
  const { rows } = await pool.query(
    `select w.id, w.patient_id, p.name as patient_name, p.phone as patient_phone,
            w.specialty, w.doctor_id, d.name as doctor_name,
            w.desired_date::text as desired_date, w.visit_type, w.priority, w.status, w.created_at,
            o.id as pending_offer_id, o.slot_id as pending_slot_id, o.expires_at as pending_expires_at
     from waiting_list_entries w
     join patients p on p.id = w.patient_id
     left join doctors d on d.id = w.doctor_id
     left join waiting_list_offers o on o.entry_id = w.id and o.status = 'pending'
     order by
       case w.status when 'offered' then 1 when 'waiting' then 2 else 3 end,
       case w.priority when 'urgent' then 1 when 'priority' then 2 else 3 end,
       w.created_at asc`
  );
  return rows;
}

async function cancelEntry(entryId) {
  const { rows } = await pool.query(
    `update waiting_list_entries
     set status = 'cancelled', updated_at = now()
     where id = $1 and status in ('waiting', 'offered')
     returning id, status`,
    [entryId]
  );
  return rows[0] || null;
}

async function updateEntryPriority(entryId, priority) {
  const { rows } = await pool.query(
    `update waiting_list_entries
     set priority = $2, updated_at = now()
     where id = $1 and status in ('waiting', 'offered')
     returning id, priority, status`,
    [entryId, priority]
  );
  return rows[0] || null;
}

async function lockSlotForOffer(client, slotId) {
  const { rows } = await client.query(
    `select s.id, s.doctor_id, s.date::text as date, s.start_time::text as start_time,
            s.end_time::text as end_time, s.status,
            sp.name as specialty,
            (s.date + s.start_time) as slot_start_ts
     from slots s
     join doctors d on d.id = s.doctor_id
     join specializations sp on sp.id = d.specialization_id
     where s.id = $1
     for update of s`,
    [slotId]
  );
  return rows[0] || null;
}

async function findBestCandidate(client, { specialty, doctorId, desiredDate, slotId, startTime, endTime }) {
  const { rows } = await client.query(
    `select w.id, w.patient_id, w.visit_type, w.priority, w.created_at
     from waiting_list_entries w
     where w.status = 'waiting'
       and w.specialty = $1
       and w.desired_date = $2::date
       and (w.doctor_id is null or w.doctor_id = $3)
       and not exists (
         select 1 from waiting_list_offers o
         where o.slot_id = $4 and o.patient_id = w.patient_id
           and o.status in ('rejected', 'expired')
       )
       and not exists (
         select 1 from appointments a
         join slots s2 on s2.id = a.slot_id
         where a.patient_id = w.patient_id
           and a.status in ('booked', 'confirmed')
           and s2.date = $2::date
           and s2.start_time < $6::time
           and s2.end_time > $5::time
       )
     order by
       case w.priority when 'urgent' then 1 when 'priority' then 2 else 3 end,
       w.created_at asc
     limit 1
     for update of w skip locked`,
    [specialty, desiredDate, doctorId, slotId, startTime, endTime]
  );
  return rows[0] || null;
}

async function hasScheduleConflict(client, { patientId, date, startTime, endTime }) {
  const { rows } = await client.query(
    `select 1
     from appointments a
     join slots s on s.id = a.slot_id
     where a.patient_id = $1
       and a.status in ('booked', 'confirmed')
       and s.date = $2::date
       and s.start_time < $4::time
       and s.end_time > $3::time
     limit 1`,
    [patientId, date, startTime, endTime]
  );
  return rows.length > 0;
}

async function countSlotOffers(client, slotId) {
  const { rows } = await client.query(
    `select count(*)::int as total from waiting_list_offers where slot_id = $1`,
    [slotId]
  );
  return rows[0].total;
}

async function createOffer(client, { entryId, slotId, patientId, attemptNo, timeoutMinutes }) {
  const { rows } = await client.query(
    `insert into waiting_list_offers (entry_id, slot_id, patient_id, attempt_no, expires_at)
     values ($1, $2, $3, $4, now() + ($5 * interval '1 minute'))
     returning id, entry_id, slot_id, patient_id, attempt_no, status, expires_at`,
    [entryId, slotId, patientId, attemptNo, timeoutMinutes]
  );
  return rows[0];
}

async function updateSlotStatus(client, slotId, status) {
  await client.query(`update slots set status = $2 where id = $1`, [slotId, status]);
}

async function updateEntryStatus(client, entryId, status) {
  await client.query(
    `update waiting_list_entries set status = $2, updated_at = now() where id = $1`,
    [entryId, status]
  );
}

async function findOfferByIdForUpdate(client, offerId) {
  const { rows } = await client.query(
    `select id, entry_id, slot_id, patient_id, attempt_no, status, expires_at
     from waiting_list_offers
     where id = $1
     for update`,
    [offerId]
  );
  return rows[0] || null;
}

async function updateOfferStatus(client, offerId, status) {
  await client.query(
    `update waiting_list_offers set status = $2, responded_at = now() where id = $1`,
    [offerId, status]
  );
}

async function createAppointmentFromOffer(client, { patientId, slotId, visitType }) {
  const type = visitType === "online" ? "online" : "in_person";
  const { rows } = await client.query(
    `insert into appointments (patient_id, slot_id, status, type)
     values ($1, $2, 'booked', $3)
     returning id, patient_id, slot_id, status, type, created_at`,
    [patientId, slotId, type]
  );
  return rows[0];
}

async function findExpiredPendingOfferIds() {
  const { rows } = await pool.query(
    `select id from waiting_list_offers where status = 'pending' and expires_at <= now()`
  );
  return rows.map((r) => r.id);
}

async function hasAvailableSlot({ specialty, doctorId, desiredDate }) {
  const { rows } = await pool.query(
    `select 1
     from slots s
     join doctors d on d.id = s.doctor_id
     join specializations sp on sp.id = d.specialization_id
     where s.status = 'available'
       and s.date = $1::date
       and sp.name = $2
       and ($3::int is null or s.doctor_id = $3)
     limit 1`,
    [desiredDate, specialty, doctorId || null]
  );
  return rows.length > 0;
}

module.exports = {
  createEntry,
  findEntryById,
  findEntriesByPatient,
  findPendingOffersByPatient,
  findAllEntriesForStaff,
  cancelEntry,
  updateEntryPriority,
  lockSlotForOffer,
  findBestCandidate,
  hasScheduleConflict,
  countSlotOffers,
  createOffer,
  updateSlotStatus,
  updateEntryStatus,
  findOfferByIdForUpdate,
  updateOfferStatus,
  createAppointmentFromOffer,
  findExpiredPendingOfferIds,
  hasAvailableSlot,
};

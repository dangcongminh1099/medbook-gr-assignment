const { query } = require("../db/pool");

async function createOffer(client, { slotId, waitingListId, patientId }) {
  const res = await client.query(
    `insert into slot_offers (slot_id, waiting_list_id, patient_id, status, expires_at)
     values ($1, $2, $3, 'pending', now() + interval '15 minutes')
     returning id, slot_id as "slotId", waiting_list_id as "waitingListId",
               patient_id as "patientId", status, expires_at as "expiresAt", created_at as "createdAt"`,
    [slotId, waitingListId, patientId],
  );
  return res.rows[0];
}

async function listPendingByPatient(patientId) {
  return query(
    `select so.id, so.slot_id as "slotId", so.waiting_list_id as "waitingListId",
            so.status, so.expires_at as "expiresAt",
            to_char(s.date, 'YYYY-MM-DD') as date,
            to_char(s.start_time, 'HH24:MI') as "startTime",
            to_char(s.end_time, 'HH24:MI') as "endTime",
            d.name as "doctorName", sp.name as specialization
     from slot_offers so
     join slots s on s.id = so.slot_id
     join doctors d on d.id = s.doctor_id
     join specializations sp on sp.id = d.specialization_id
     where so.patient_id = $1 and so.status = 'pending' and so.expires_at > now()
     order by so.expires_at asc`,
    [patientId],
  );
}

async function listAll() {
  return query(
    `select so.id, so.slot_id as "slotId", so.patient_id as "patientId",
            p.name as "patientName", so.status, so.expires_at as "expiresAt", so.created_at as "createdAt",
            to_char(s.date, 'YYYY-MM-DD') as date,
            to_char(s.start_time, 'HH24:MI') as "startTime",
            d.name as "doctorName"
     from slot_offers so
     join patients p on p.id = so.patient_id
     join slots s on s.id = so.slot_id
     join doctors d on d.id = s.doctor_id
     order by so.created_at desc`,
  );
}

async function findForUpdate(client, offerId) {
  const res = await client.query(
    `select id, slot_id as "slotId", waiting_list_id as "waitingListId",
            patient_id as "patientId", status, expires_at as "expiresAt"
     from slot_offers where id = $1 for update`,
    [offerId],
  );
  return res.rows[0] || null;
}

async function updateStatus(client, offerId, status) {
  const res = await client.query(
    `update slot_offers set status = $2 where id = $1 returning id, status`,
    [offerId, status],
  );
  return res.rows[0] || null;
}

async function overridePendingBySlot(client, slotId) {
  await client.query(
    `update slot_offers set status = 'overridden' where slot_id = $1 and status = 'pending'`,
    [slotId],
  );
}

async function findExpiredPendingIds() {
  return query(
    `select id from slot_offers where status = 'pending' and expires_at <= now()`,
  );
}

module.exports = {
  createOffer,
  listPendingByPatient,
  listAll,
  findForUpdate,
  updateStatus,
  overridePendingBySlot,
  findExpiredPendingIds,
};

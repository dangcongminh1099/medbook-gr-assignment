const { pool } = require("../db/pool");
const { httpError } = require("../errors");
const repo = require("../repositories/waitingListRepository");

const CUTOFF_MINUTES = Number(process.env.CUTOFF_MINUTES || 60);
const OFFER_TIMEOUT_MINUTES = Number(process.env.OFFER_TIMEOUT_MINUTES || 15);
const MAX_OFFER_ATTEMPTS = 5;

function getTodayDateString() {
  return new Date().toISOString().slice(0, 10);
}

function getPatientId(user) {
  return user && (user.patientId || user.patient_id);
}

async function registerWaitingList(user, payload) {
  const patientId = getPatientId(user);
  if (!patientId) {
    throw httpError(403, "Chỉ bệnh nhân mới có thể đăng ký danh sách chờ");
  }
  const { specialty, doctorId, desiredDate, visitType } = payload || {};
  if (!specialty || !desiredDate) {
    throw httpError(400, "Vui lòng chọn chuyên khoa và ngày mong muốn");
  }
  if (desiredDate < getTodayDateString()) {
    throw httpError(400, "Ngày mong muốn phải từ hôm nay trở đi");
  }
  if (visitType && !["in_person", "online"].includes(visitType)) {
    throw httpError(400, "Hình thức khám không hợp lệ");
  }

  const stillAvailable = await repo.hasAvailableSlot({
    specialty: String(specialty).trim(),
    doctorId: doctorId ? Number(doctorId) : null,
    desiredDate,
  });
  if (stillAvailable) {
    throw httpError(409, "Hiện vẫn còn khung giờ trống phù hợp, vui lòng đặt lịch trực tiếp");
  }

  try {
    return await repo.createEntry({
      patientId,
      specialty: String(specialty).trim(),
      doctorId: doctorId ? Number(doctorId) : null,
      desiredDate,
      visitType: visitType || null,
    });
  } catch (error) {
    if (error.code === "23505") {
      throw httpError(409, "Bạn đã có một mục chờ đang hoạt động cho ngày này");
    }
    throw httpError(500, "Không thể đăng ký danh sách chờ");
  }
}

async function listMyWaitingList(user) {
  const patientId = getPatientId(user);
  if (!patientId) {
    throw httpError(403, "Chỉ bệnh nhân mới xem được danh sách chờ cá nhân");
  }
  const [entries, offers] = await Promise.all([
    repo.findEntriesByPatient(patientId),
    repo.findPendingOffersByPatient(patientId),
  ]);
  return { entries, offers };
}

async function cancelWaitingList(user, entryId) {
  const patientId = getPatientId(user);
  if (!patientId) {
    throw httpError(403, "Không có quyền thực hiện");
  }
  const entry = await repo.findEntryById(Number(entryId));
  if (!entry) {
    throw httpError(404, "Không tìm thấy mục danh sách chờ");
  }
  if (entry.patient_id !== patientId) {
    throw httpError(403, "Bạn không có quyền hủy mục danh sách chờ này");
  }
  if (!["waiting", "offered"].includes(entry.status)) {
    throw httpError(400, "Mục danh sách chờ này không thể hủy");
  }
  const updated = await repo.cancelEntry(entry.id);
  return updated;
}

async function dispatchNextOfferInTx(client, slot) {
  const diffMs = new Date(slot.slot_start_ts).getTime() - Date.now();
  if (diffMs < CUTOFF_MINUTES * 60 * 1000) {
    return null;
  }

  const totalAttempts = await repo.countSlotOffers(client, slot.id);
  if (totalAttempts >= MAX_OFFER_ATTEMPTS) {
    await repo.updateSlotStatus(client, slot.id, "available");
    return null;
  }

  const candidate = await repo.findBestCandidate(client, {
    specialty: slot.specialty,
    doctorId: slot.doctor_id,
    desiredDate: slot.date,
    slotId: slot.id,
    startTime: slot.start_time,
    endTime: slot.end_time,
  });

  if (!candidate) {
    await repo.updateSlotStatus(client, slot.id, "available");
    return null;
  }

  await repo.updateSlotStatus(client, slot.id, "offered");
  await repo.updateEntryStatus(client, candidate.id, "offered");
  const offer = await repo.createOffer(client, {
    entryId: candidate.id,
    slotId: slot.id,
    patientId: candidate.patient_id,
    attemptNo: totalAttempts + 1,
    timeoutMinutes: OFFER_TIMEOUT_MINUTES,
  });
  return offer;
}

async function triggerOfferForSlot(slotId) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const slot = await repo.lockSlotForOffer(client, Number(slotId));
    if (!slot || slot.status !== "available") {
      await client.query("commit");
      return null;
    }
    const offer = await dispatchNextOfferInTx(client, slot);
    await client.query("commit");
    return offer;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function respondToOffer(user, offerId, action) {
  const patientId = getPatientId(user);
  if (!patientId) {
    throw httpError(403, "Chỉ bệnh nhân mới có thể phản hồi đề xuất");
  }
  if (!["accept", "reject"].includes(action)) {
    throw httpError(400, "Hành động phản hồi không hợp lệ");
  }

  const client = await pool.connect();
  try {
    await client.query("begin");
    const offer = await repo.findOfferByIdForUpdate(client, Number(offerId));
    if (!offer) {
      throw httpError(404, "Không tìm thấy đề xuất");
    }
    if (offer.patient_id !== patientId) {
      throw httpError(403, "Bạn không có quyền phản hồi đề xuất này");
    }
    if (offer.status !== "pending") {
      throw httpError(400, "Đề xuất này đã được xử lý trước đó");
    }
    if (new Date(offer.expires_at).getTime() <= Date.now()) {
      throw httpError(400, "Đề xuất đã hết thời gian phản hồi");
    }

    const slot = await repo.lockSlotForOffer(client, offer.slot_id);
    if (!slot) {
      throw httpError(404, "Không tìm thấy khung giờ khám");
    }

    if (action === "accept") {
      const conflict = await repo.hasScheduleConflict(client, {
        patientId,
        date: slot.date,
        startTime: slot.start_time,
        endTime: slot.end_time,
      });
      if (conflict) {
        throw httpError(409, "Bạn đã có lịch hẹn khác trùng khung giờ này");
      }

      const entry = await repo.findEntryById(offer.entry_id, client);
      const appointment = await repo.createAppointmentFromOffer(client, {
        patientId,
        slotId: slot.id,
        visitType: entry ? entry.visit_type : "in_person",
      });
      await repo.updateSlotStatus(client, slot.id, "booked");
      await repo.updateOfferStatus(client, offer.id, "accepted");
      await repo.updateEntryStatus(client, offer.entry_id, "booked");
      await client.query("commit");
      return { status: "accepted", appointment };
    }

    await repo.updateOfferStatus(client, offer.id, "rejected");
    await repo.updateEntryStatus(client, offer.entry_id, "waiting");
    const nextOffer = await dispatchNextOfferInTx(client, slot);
    await client.query("commit");
    return { status: "rejected", nextOffer };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function processExpiredOffers() {
  const expiredIds = await repo.findExpiredPendingOfferIds();
  for (const offerId of expiredIds) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      const offer = await repo.findOfferByIdForUpdate(client, offerId);
      if (offer && offer.status === "pending" && new Date(offer.expires_at).getTime() <= Date.now()) {
        const slot = await repo.lockSlotForOffer(client, offer.slot_id);
        await repo.updateOfferStatus(client, offer.id, "expired");
        await repo.updateEntryStatus(client, offer.entry_id, "waiting");
        if (slot && slot.status === "offered") {
          await dispatchNextOfferInTx(client, slot);
        }
      }
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      console.error("Lỗi xử lý offer hết hạn:", error.message);
    } finally {
      client.release();
    }
  }
}

async function listAllWaitingList() {
  return repo.findAllEntriesForStaff();
}

async function updatePriority(entryId, priority) {
  if (!["urgent", "priority", "normal"].includes(priority)) {
    throw httpError(400, "Mức độ ưu tiên không hợp lệ");
  }
  const updated = await repo.updateEntryPriority(Number(entryId), priority);
  if (!updated) {
    throw httpError(404, "Không tìm thấy mục danh sách chờ đang hoạt động");
  }
  return updated;
}

async function assignEntryToSlot(entryId, slotId) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const entry = await repo.findEntryById(Number(entryId), client);
    if (!entry || !["waiting", "offered"].includes(entry.status)) {
      throw httpError(404, "Mục danh sách chờ không khả dụng");
    }
    const slot = await repo.lockSlotForOffer(client, Number(slotId));
    if (!slot || slot.status !== "available") {
      throw httpError(409, "Khung giờ này hiện không trống để gán");
    }
    const conflict = await repo.hasScheduleConflict(client, {
      patientId: entry.patient_id,
      date: slot.date,
      startTime: slot.start_time,
      endTime: slot.end_time,
    });
    if (conflict) {
      throw httpError(409, "Bệnh nhân đã có lịch hẹn khác trùng khung giờ này");
    }

    const appointment = await repo.createAppointmentFromOffer(client, {
      patientId: entry.patient_id,
      slotId: slot.id,
      visitType: entry.visit_type,
    });
    await repo.updateSlotStatus(client, slot.id, "booked");
    await repo.updateEntryStatus(client, entry.id, "booked");
    await client.query("commit");
    return appointment;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function cancelOffer(offerId) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const offer = await repo.findOfferByIdForUpdate(client, Number(offerId));
    if (!offer || offer.status !== "pending") {
      throw httpError(404, "Không tìm thấy đề xuất đang chờ");
    }
    const slot = await repo.lockSlotForOffer(client, offer.slot_id);
    await repo.updateOfferStatus(client, offer.id, "cancelled");
    await repo.updateEntryStatus(client, offer.entry_id, "waiting");
    if (slot && slot.status === "offered") {
      await repo.updateSlotStatus(client, slot.id, "available");
    }
    await client.query("commit");
    return { status: "cancelled" };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  registerWaitingList,
  listMyWaitingList,
  cancelWaitingList,
  triggerOfferForSlot,
  respondToOffer,
  processExpiredOffers,
  listAllWaitingList,
  updatePriority,
  assignEntryToSlot,
  cancelOffer,
};

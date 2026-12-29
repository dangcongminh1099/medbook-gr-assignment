const { getClient } = require("../db/pool");
const offerRepository = require("../repositories/offerRepository");
const slotRepository = require("../repositories/slotRepository");
const appointmentRepository = require("../repositories/appointmentRepository");
const waitlistRepository = require("../repositories/waitlistRepository");
const reservationRepository = require("../repositories/reservationRepository");
const { toInt } = require("../utils/validate");
const { httpError } = require("../errors");

const OFFER_TTL_MINUTES = Number(process.env.OFFER_TTL_MINUTES) || 15;
const MIN_LEAD_MINUTES = 30;

// Xét một slot vừa trống lại: chọn ứng viên phù hợp nhất và tạo đề xuất (FR-006…010).
// Không bao giờ throw vì tranh chấp: unique index chặn đề xuất trùng (OF-BR-01/02) → no-op.
async function triggerForSlot(slotId) {
  const client = await getClient();
  try {
    await client.query("begin");
    const locked = await slotRepository.findForUpdate(client, slotId);
    if (!locked || locked.status !== "available") {
      await client.query("rollback");
      return null;
    }
    // Slot đã có đề xuất đang mở hoặc đang có giữ chỗ hiệu lực: không xét lại (REV-01, REV-02).
    if (await offerRepository.hasPendingForSlot(client, slotId)) {
      await client.query("rollback");
      return null;
    }
    if (await reservationRepository.hasActiveForSlot(client, slotId)) {
      await client.query("rollback");
      return null;
    }
    if (await offerRepository.startsWithin(client, slotId, MIN_LEAD_MINUTES)) {
      await client.query("rollback");
      return null;
    }

    const slot = await offerRepository.findSlotForMatching(client, slotId);
    const candidate = await offerRepository.findBestCandidate(client, slot);
    if (!candidate) {
      await client.query("rollback");
      return null;
    }

    const offer = await offerRepository.create(client, {
      slotId,
      waitlistEntryId: candidate.waitlistEntryId,
      patientId: candidate.patientId,
      ttlMinutes: OFFER_TTL_MINUTES,
    });
    await client.query("commit");
    return offer;
  } catch (error) {
    await client.query("rollback");
    if (error.code === "23505") return null;
    throw error;
  } finally {
    client.release();
  }
}

async function loadOwnedOffer(client, offerId, patientId) {
  const offer = await offerRepository.findForUpdate(client, offerId);
  if (!offer) throw httpError(404, "Không tìm thấy đề xuất");
  if (offer.patient_id !== patientId) throw httpError(403, "Không đủ quyền");
  return offer;
}

// Bệnh nhân đồng ý đề xuất (FR-011…013, FR-018, OF-BR-04). Không gọi appointmentService (Nguyên tắc III).
async function acceptOffer({ offerId, patientId }) {
  const id = toInt(offerId);
  const client = await getClient();
  let appointmentId;
  let supersededSlot = false;
  let clashSlotId = null;
  try {
    await client.query("begin");
    const offer = await loadOwnedOffer(client, id, patientId);
    if (offer.status !== "pending" || !offer.in_time) {
      throw httpError(409, "Đề xuất đã hết hạn hoặc không còn hiệu lực");
    }

    const slot = await slotRepository.findForUpdate(client, offer.slot_id);
    if (!slot || slot.status !== "available" || (await reservationRepository.hasActiveForSlot(client, offer.slot_id))) {
      await offerRepository.updateStatus(client, id, "superseded");
      supersededSlot = true;
    } else if (await offerRepository.hasClashingAppointment(client, patientId, offer.slot_id)) {
      // FR-008 áp dụng lại lúc đồng ý: xung đột phát sinh sau khi đề xuất được gửi.
      await offerRepository.updateStatus(client, id, "superseded");
      clashSlotId = offer.slot_id;
    } else {
      await slotRepository.updateStatus(client, offer.slot_id, "booked");
      const appointment = await appointmentRepository.create(client, {
        patientId,
        slotId: offer.slot_id,
        type: "in_person",
      });
      await offerRepository.updateStatus(client, id, "accepted");
      await waitlistRepository.markFulfilled(client, offer.waitlist_entry_id);
      appointmentId = appointment.id;
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  if (supersededSlot) throw httpError(409, "Khung giờ đã được đặt");
  if (clashSlotId) {
    try {
      await triggerForSlot(clashSlotId);
    } catch (error) {
      console.error(error);
    }
    throw httpError(409, "Bạn đã có lịch hẹn trùng giờ");
  }
  return appointmentRepository.findDetailedById(appointmentId);
}

// Bệnh nhân từ chối: đóng đề xuất rồi chuyển ngay cho ứng viên kế tiếp (FR-014).
async function declineOffer({ offerId, patientId }) {
  const id = toInt(offerId);
  const client = await getClient();
  let slotId;
  try {
    await client.query("begin");
    const offer = await loadOwnedOffer(client, id, patientId);
    if (offer.status !== "pending") {
      throw httpError(409, "Đề xuất đã hết hạn hoặc không còn hiệu lực");
    }
    await offerRepository.updateStatus(client, id, "declined");
    slotId = offer.slot_id;
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  // Quyết định từ chối đã commit; lỗi khi chuyển tiếp không được làm hỏng phản hồi này.
  try {
    await triggerForSlot(slotId);
  } catch (error) {
    console.error(error);
  }
  return { id, status: "declined" };
}

// Quét định kỳ: đóng đề xuất quá hạn rồi chuyển cho ứng viên kế tiếp (FR-014).
async function sweepExpiredOffers() {
  const expired = await offerRepository.findAndExpirePending();
  for (const { slotId } of expired) {
    // Một slot lỗi không được làm các slot còn lại (đã bị đánh dấu hết hạn) mất lượt chuyển tiếp.
    try {
      await triggerForSlot(slotId);
    } catch (error) {
      console.error(error);
    }
  }
  return expired.length;
}

async function listMyOffers(patientId) {
  return offerRepository.listByPatientId(patientId);
}

async function listOffersForStaff({ slotId, status }) {
  return offerRepository.listForStaff({ slotId: toInt(slotId), status });
}

module.exports = {
  triggerForSlot,
  acceptOffer,
  declineOffer,
  sweepExpiredOffers,
  listMyOffers,
  listOffersForStaff,
};

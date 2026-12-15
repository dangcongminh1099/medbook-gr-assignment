const { withTransaction } = require("../db/pool");
const { httpError } = require("../errors");
const waitingListRepo = require("../repositories/waitingListRepository");
const slotOfferRepo = require("../repositories/slotOfferRepository");
const slotRepo = require("../repositories/slotRepository");
const appointmentRepo = require("../repositories/appointmentRepository");

const VALID_PRIORITIES = new Set(["High", "Medium", "Normal"]);

async function registerWaitingList({ patientId, specializationId, doctorId, anyDoctor, preferredDate }) {
  if (!specializationId || !preferredDate) {
    throw httpError(400, "Vui lòng chọn chuyên khoa và ngày khám mong muốn");
  }
  const todayStr = new Date().toISOString().slice(0, 10);
  if (preferredDate < todayStr) {
    throw httpError(400, "Không thể đăng ký danh sách chờ cho ngày trong quá khứ");
  }
  const isAnyDoctor = Boolean(anyDoctor);
  if (!isAnyDoctor && !doctorId) {
    throw httpError(400, "Vui lòng chọn bác sĩ hoặc chọn bất kỳ bác sĩ nào");
  }

  const hasAvailable = await waitingListRepo.hasAvailableSlot({
    doctorId: isAnyDoctor ? null : Number(doctorId),
    specializationId: Number(specializationId),
    anyDoctor: isAnyDoctor,
    preferredDate,
  });
  if (hasAvailable) {
    throw httpError(400, "Khung giờ khám vẫn còn slot trống khả dụng, vui lòng chọn đặt lịch trực tiếp");
  }

  const hasActive = await waitingListRepo.hasActiveAppointmentOnDate(patientId, preferredDate);
  if (hasActive) {
    throw httpError(409, "Bạn đã có lịch khám khác trong ngày này, không thể đăng ký trùng lịch (BR-02)");
  }

  const duplicate = await waitingListRepo.findDuplicateWaiting({
    patientId,
    doctorId: isAnyDoctor ? null : Number(doctorId),
    specializationId: Number(specializationId),
    anyDoctor: isAnyDoctor,
    preferredDate,
  });
  if (duplicate) {
    throw httpError(409, "Bạn đã có tên trong danh sách chờ của bác sĩ/chuyên khoa này vào ngày đã chọn");
  }

  return waitingListRepo.create({
    patientId,
    specializationId: Number(specializationId),
    doctorId: isAnyDoctor ? null : Number(doctorId),
    anyDoctor: isAnyDoctor,
    preferredDate,
  });
}

async function listMyWaitingList(patientId) {
  return waitingListRepo.listByPatient(patientId);
}

async function cancelMyWaitingList({ waitingListId, patientId }) {
  const item = await waitingListRepo.findById(Number(waitingListId));
  if (!item) throw httpError(404, "Không tìm thấy yêu cầu chờ");
  if (item.patientId !== patientId) {
    throw httpError(403, "Bạn không có quyền hủy yêu cầu chờ của người khác");
  }
  if (item.status === "cancelled" || item.status === "fulfilled") {
    throw httpError(409, "Yêu cầu chờ đã kết thúc, không thể hủy");
  }
  return waitingListRepo.updateStatus(item.id, "cancelled");
}

async function listAllForStaff(filters) {
  return waitingListRepo.listAll(filters);
}

async function updatePriorityForStaff({ waitingListId, priority }) {
  if (!VALID_PRIORITIES.has(priority)) {
    throw httpError(400, "Mức độ ưu tiên không hợp lệ (chỉ chấp nhận High, Medium, Normal)");
  }
  const updated = await waitingListRepo.updatePriority(Number(waitingListId), priority);
  if (!updated) throw httpError(404, "Không tìm thấy yêu cầu chờ");
  return updated;
}

async function listMyOffers(patientId) {
  return slotOfferRepo.listPendingByPatient(patientId);
}

async function listAllOffers() {
  return slotOfferRepo.listAll();
}

/**
 * Quét hàng chờ và tạo đề xuất cho slot vừa trống (BR-WL-01, BR-WL-02, BR-WL-03).
 */
async function matchAndOfferForSlot(slotId) {
  const slotDetail = await slotRepo.findDetailedById(Number(slotId));
  if (!slotDetail || slotDetail.status !== "available") return { matched: false, reason: "slot_not_available" };

  // Kiểm tra Cut-off time >= 30 phút (UTC)
  const slotStartMs = Date.parse(`${slotDetail.date}T${slotDetail.startTime}:00Z`);
  const diffMinutes = (slotStartMs - Date.now()) / 60000;
  if (Number.isFinite(diffMinutes) && diffMinutes < 30) {
    return { matched: false, reason: "under_cutoff_30m", urgentAlert: true };
  }

  return withTransaction(async (client) => {
    const lockedSlot = await slotRepo.findForUpdate(client, Number(slotId));
    if (!lockedSlot || lockedSlot.status !== "available") {
      return { matched: false, reason: "slot_locked_or_changed" };
    }

    const candidate = await waitingListRepo.findBestCandidateForSlot(client, {
      slotId: slotDetail.id,
      doctorId: slotDetail.doctorId,
      specializationId: slotDetail.specializationId,
      date: slotDetail.date,
      startTime: slotDetail.startTime,
      endTime: slotDetail.endTime,
    });

    if (!candidate) {
      return { matched: false, reason: "empty_waiting_list" };
    }

    await slotRepo.updateStatus(client, lockedSlot.id, "reserved");
    await waitingListRepo.updateStatus(candidate.id, "offered", client);
    const offer = await slotOfferRepo.createOffer(client, {
      slotId: lockedSlot.id,
      waitingListId: candidate.id,
      patientId: candidate.patientId,
    });

    return { matched: true, offer };
  });
}

async function acceptOffer({ offerId, patientId }) {
  return withTransaction(async (client) => {
    const offer = await slotOfferRepo.findForUpdate(client, Number(offerId));
    if (!offer) throw httpError(404, "Không tìm thấy đề xuất lịch khám");
    if (offer.patientId !== patientId) {
      throw httpError(403, "Bạn không có quyền phản hồi đề xuất của người khác");
    }
    if (offer.status !== "pending") {
      throw httpError(409, "Đề xuất này không còn hiệu lực hoặc đã được điều phối cho trường hợp khẩn cấp");
    }
    if (new Date(offer.expiresAt).getTime() <= Date.now()) {
      throw httpError(409, "Đề xuất đã hết thời hạn phản hồi 15 phút");
    }

    const slot = await slotRepo.findForUpdate(client, offer.slotId);
    if (!slot || slot.status !== "reserved") {
      throw httpError(409, "Khung giờ này không còn khả dụng");
    }

    await slotOfferRepo.updateStatus(client, offer.id, "accepted");
    await slotRepo.updateStatus(client, slot.id, "booked");
    await waitingListRepo.updateStatus(offer.waitingListId, "fulfilled", client);

    const appointment = await appointmentRepo.create(client, {
      patientId: offer.patientId,
      slotId: offer.slotId,
      type: "in_person",
    });

    return { offerId: offer.id, appointmentId: appointment.id, status: "accepted" };
  });
}

async function rejectOffer({ offerId, patientId }) {
  const result = await withTransaction(async (client) => {
    const offer = await slotOfferRepo.findForUpdate(client, Number(offerId));
    if (!offer) throw httpError(404, "Không tìm thấy đề xuất lịch khám");
    if (offer.patientId !== patientId) {
      throw httpError(403, "Bạn không có quyền phản hồi đề xuất của người khác");
    }
    if (offer.status !== "pending") {
      throw httpError(409, "Đề xuất này không còn ở trạng thái chờ phản hồi");
    }

    await slotOfferRepo.updateStatus(client, offer.id, "rejected");
    await waitingListRepo.updateStatus(offer.waitingListId, "waiting", client);
    await slotRepo.updateStatus(client, offer.slotId, "available");

    return { slotId: offer.slotId };
  });

  const nextMatch = await matchAndOfferForSlot(result.slotId);
  return { status: "rejected", nextMatch };
}

async function manualOverrideSlot({ slotId, patientId }) {
  if (!patientId) throw httpError(400, "Vui lòng chọn bệnh nhân cần gán lịch");
  return withTransaction(async (client) => {
    const slot = await slotRepo.findForUpdate(client, Number(slotId));
    if (!slot) throw httpError(404, "Không tìm thấy khung giờ khám");
    if (slot.status === "booked") {
      throw httpError(409, "Khung giờ này đã có người đặt lịch");
    }

    await slotOfferRepo.overridePendingBySlot(client, slot.id);
    await slotRepo.updateStatus(client, slot.id, "booked");
    const appointment = await appointmentRepo.create(client, {
      patientId: Number(patientId),
      slotId: slot.id,
      type: "in_person",
    });

    return { slotId: slot.id, appointmentId: appointment.id, status: "overridden" };
  });
}

async function processExpiredOffers() {
  const expiredRows = await slotOfferRepo.findExpiredPendingIds();
  for (const row of expiredRows) {
    const slotId = await withTransaction(async (client) => {
      const offer = await slotOfferRepo.findForUpdate(client, row.id);
      if (!offer || offer.status !== "pending") return null;

      await slotOfferRepo.updateStatus(client, offer.id, "expired");
      await waitingListRepo.incrementTimeoutAndDeactivateIfNeeded(client, offer.waitingListId);
      await slotRepo.updateStatus(client, offer.slotId, "available");
      return offer.slotId;
    });
    if (slotId) {
      await matchAndOfferForSlot(slotId);
    }
  }
}

module.exports = {
  registerWaitingList,
  listMyWaitingList,
  cancelMyWaitingList,
  listAllForStaff,
  updatePriorityForStaff,
  listMyOffers,
  listAllOffers,
  matchAndOfferForSlot,
  acceptOffer,
  rejectOffer,
  manualOverrideSlot,
  processExpiredOffers,
};

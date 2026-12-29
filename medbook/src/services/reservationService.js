const { getClient } = require("../db/pool");
const reservationRepository = require("../repositories/reservationRepository");
const slotRepository = require("../repositories/slotRepository");
const appointmentRepository = require("../repositories/appointmentRepository");
const { toInt, required } = require("../utils/validate");
const { httpError } = require("../errors");

const RESERVATION_TTL_SECONDS = Number(process.env.RESERVATION_TTL_SECONDS) || 300;
const RESERVATION_MIN_LEAD_MINUTES =
  process.env.RESERVATION_MIN_LEAD_MINUTES !== undefined
    ? Number(process.env.RESERVATION_MIN_LEAD_MINUTES)
    : 30;
const APP_TIMEZONE = process.env.APP_TIMEZONE || "Asia/Ho_Chi_Minh";

// Tạo giữ chỗ tạm thời theo thứ tự kiểm tra 7 bước (REV-03) và thứ tự khóa slots → reservations.
async function createReservation({ slotId, patientId }) {
  const normalizedSlotId = toInt(required(slotId, "slotId"));
  if (!normalizedSlotId) throw httpError(400, "slotId không hợp lệ");

  const client = await getClient();
  let reservationId;
  let existingReservation = null;
  try {
    await client.query("begin");
    const slot = await slotRepository.findForUpdate(client, normalizedSlotId);
    if (!slot) throw httpError(404, "Không tìm thấy khung giờ");

    await reservationRepository.expireStaleForSlotOrPatient(client, normalizedSlotId, patientId);

    const activeForPatient = await reservationRepository.findActiveByPatient(patientId, client);
    if (activeForPatient) {
      if (activeForPatient.slotId === normalizedSlotId) {
        await client.query("commit");
        existingReservation = activeForPatient;
      } else {
        throw httpError(409, "Bạn đang giữ một khung giờ khác");
      }
    }

    if (!existingReservation) {
      if (slot.status !== "available") {
        throw httpError(409, "Khung giờ đã được đặt");
      }
      if (await reservationRepository.hasActiveForSlot(client, normalizedSlotId)) {
        throw httpError(
          409,
          "Khung giờ đang được người khác giữ, vui lòng chọn giờ khác hoặc thử lại sau ít phút",
        );
      }
      if (
        await reservationRepository.isTooSoonOrPast(
          client,
          normalizedSlotId,
          RESERVATION_MIN_LEAD_MINUTES,
          APP_TIMEZONE,
        )
      ) {
        throw httpError(422, "Khung giờ đã quá thời hạn đặt lịch");
      }
      if (await reservationRepository.hasClashingAppointment(client, patientId, normalizedSlotId)) {
        throw httpError(409, "Bạn đã có lịch hẹn trùng giờ");
      }

      const created = await reservationRepository.create(client, {
        slotId: normalizedSlotId,
        patientId,
        ttlSeconds: RESERVATION_TTL_SECONDS,
        minLeadMinutes: RESERVATION_MIN_LEAD_MINUTES,
        timezone: APP_TIMEZONE,
      });
      await client.query("commit");
      reservationId = created.id;
    }
  } catch (error) {
    await client.query("rollback").catch(() => {});
    if (error.code === "23505") {
      throw httpError(
        409,
        "Khung giờ đang được người khác giữ, vui lòng chọn giờ khác hoặc thử lại sau ít phút",
      );
    }
    throw error;
  } finally {
    client.release();
  }

  if (existingReservation) {
    return { reservation: existingReservation, created: false };
  }
  return { reservation: await reservationRepository.findById(reservationId), created: true };
}

async function getMyReservation(patientId) {
  return reservationRepository.findActiveByPatient(patientId);
}

// Xác nhận đặt lịch từ giữ chỗ hiệu lực (FR-005, FR-013, US1.AS5-6, US3.AS3).
async function confirmReservation({ reservationId, patientId, type }) {
  const id = toInt(reservationId);
  const meta = id ? await reservationRepository.findById(id) : null;
  if (!meta) throw httpError(404, "Không tìm thấy giữ chỗ");
  if (meta.patientId !== patientId) throw httpError(403, "Không đủ quyền");

  if (!["in_person", "online"].includes(type)) {
    throw httpError(400, "Hình thức khám không hợp lệ");
  }

  if (meta.status === "converted" && meta.appointmentId) {
    return {
      appointment: await appointmentRepository.findDetailedById(meta.appointmentId),
      created: false,
    };
  }

  const client = await getClient();
  let appointmentId = null;
  let idempotentAppointmentId = null;
  let expiredNow = false;
  try {
    await client.query("begin");
    const slot = await slotRepository.findForUpdate(client, meta.slotId);
    const reservation = await reservationRepository.findForUpdate(client, id);

    if (!reservation) throw httpError(404, "Không tìm thấy giữ chỗ");
    if (reservation.patient_id !== patientId) throw httpError(403, "Không đủ quyền");

    if (reservation.status === "converted" && reservation.appointment_id) {
      idempotentAppointmentId = reservation.appointment_id;
      await client.query("commit");
    } else if (reservation.status === "active" && !reservation.in_time) {
      await reservationRepository.markExpired(client, id);
      await client.query("commit");
      expiredNow = true;
    } else if (reservation.status !== "active") {
      if (reservation.status === "expired") {
        throw httpError(410, "Giữ chỗ đã hết hạn");
      }
      throw httpError(409, "Giữ chỗ không còn hiệu lực");
    } else if (!slot || slot.status !== "available") {
      throw httpError(409, "Khung giờ đã được đặt");
    } else {
      await slotRepository.updateStatus(client, reservation.slot_id, "booked");
      const appointment = await appointmentRepository.create(client, {
        patientId,
        slotId: reservation.slot_id,
        type,
      });
      await reservationRepository.markConverted(client, id, appointment.id);
      await client.query("commit");
      appointmentId = appointment.id;
    }
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }

  if (expiredNow) {
    throw httpError(410, "Giữ chỗ đã hết hạn");
  }
  if (idempotentAppointmentId) {
    return {
      appointment: await appointmentRepository.findDetailedById(idempotentAppointmentId),
      created: false,
    };
  }
  return {
    appointment: await appointmentRepository.findDetailedById(appointmentId),
    created: true,
  };
}

// Bệnh nhân tự hủy giữ chỗ đang hiệu lực (FR-006, FR-013).
async function cancelReservation({ reservationId, patientId }) {
  const id = toInt(reservationId);
  const client = await getClient();
  let expiredNow = false;
  try {
    await client.query("begin");
    const reservation = id ? await reservationRepository.findForUpdate(client, id) : null;
    if (!reservation) throw httpError(404, "Không tìm thấy giữ chỗ");
    if (reservation.patient_id !== patientId) throw httpError(403, "Không đủ quyền");

    if (reservation.status === "active" && !reservation.in_time) {
      await reservationRepository.markExpired(client, id);
      await client.query("commit");
      expiredNow = true;
    } else if (reservation.status !== "active") {
      throw httpError(409, "Giữ chỗ không còn hiệu lực");
    } else {
      await reservationRepository.markCancelled(client, id);
      await client.query("commit");
    }
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }

  if (expiredNow) {
    throw httpError(409, "Giữ chỗ không còn hiệu lực");
  }
  return { id, status: "cancelled" };
}

async function sweepExpiredReservations() {
  const expired = await reservationRepository.findAndExpirePending();
  return expired.length;
}

async function listActiveForStaff({ date }) {
  return reservationRepository.listActiveForStaff({ date });
}

module.exports = {
  createReservation,
  getMyReservation,
  confirmReservation,
  cancelReservation,
  sweepExpiredReservations,
  listActiveForStaff,
};

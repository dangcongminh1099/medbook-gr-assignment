const { getClient } = require("../db/pool");
const slotRepository = require("../repositories/slotRepository");
const appointmentRepository = require("../repositories/appointmentRepository");
const reservationRepository = require("../repositories/reservationRepository");
const { toInt, required } = require("../utils/validate");
const { httpError } = require("../errors");

function normalizeStatus(status) {
  if (!status) return undefined;
  if (!["available", "booked"].includes(status)) {
    throw httpError(400, "Trạng thái slot không hợp lệ");
  }
  return status;
}

async function listManageableSlots({ date }) {
  return slotRepository.listAllUpcoming({ date });
}

async function createSlot({ doctorId, date, startTime, endTime }) {
  return slotRepository.createSlot({
    doctorId: toInt(required(doctorId, "doctorId")),
    date: required(date, "date"),
    startTime: required(startTime, "startTime"),
    endTime: required(endTime, "endTime"),
    status: "available",
  });
}

async function updateSlot({ id, startTime, endTime, status }) {
  const slotId = toInt(id);
  const normalizedStatus = normalizeStatus(status);
  if (!slotId) throw httpError(404, "Không tìm thấy khung giờ");

  const client = await getClient();
  try {
    await client.query("begin");
    const locked = await slotRepository.findForUpdate(client, slotId);
    if (!locked) throw httpError(404, "Không tìm thấy khung giờ");

    // FR-012 + CHK015 + REV-02: cấm chặn/sửa slot đang có giữ chỗ hiệu lực.
    if (await reservationRepository.hasActiveForSlot(client, slotId)) {
      throw httpError(
        409,
        "Khung giờ đang được bệnh nhân giữ chỗ, vui lòng liên hệ bệnh nhân hủy giữ chỗ trước hoặc chờ giữ chỗ hết hạn",
      );
    }

    // Mở lại slot đang có lịch hẹn sẽ khiến slots.status lệch với appointments (HT-GAP-10).
    if (normalizedStatus === "available") {
      const active = await appointmentRepository.countActiveBySlot(slotId, client);
      if (active > 0) {
        throw httpError(409, "Không thể mở lại khung giờ đang có lịch hẹn");
      }
    }

    await slotRepository.updateSlot(
      { id: slotId, startTime, endTime, status: normalizedStatus },
      client,
    );
    await client.query("commit");
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }

  return slotRepository.findDetailedById(slotId);
}

module.exports = { listManageableSlots, createSlot, updateSlot };

const { getClient } = require("../db/pool");
const waitlistRepository = require("../repositories/waitlistRepository");
const { toInt, required } = require("../utils/validate");
const { httpError } = require("../errors");

const PRIORITIES = ["urgent", "high", "normal"];
const DUPLICATE_MESSAGE = "Bệnh nhân đã có trong danh sách chờ cho lựa chọn này";

// Nhân viên thêm bệnh nhân vào danh sách chờ (FR-001…005, WL-BR-01…03).
async function addToWaitlist({ patientId, specializationId, doctorId, priority }) {
  const patient = toInt(required(patientId, "patientId"));
  const specialization = toInt(required(specializationId, "specializationId"));
  const normalizedPriority = required(priority, "priority");
  if (!PRIORITIES.includes(normalizedPriority)) throw httpError(400, "Mức ưu tiên không hợp lệ");
  const doctor = doctorId === undefined || doctorId === null || doctorId === "" ? null : toInt(doctorId);

  if (!(await waitlistRepository.patientExists(patient))) {
    throw httpError(404, "Không tìm thấy bệnh nhân");
  }
  if (!(await waitlistRepository.specializationExists(specialization))) {
    throw httpError(404, "Không tìm thấy chuyên khoa");
  }
  if (doctor !== null) {
    const found = await waitlistRepository.findDoctorSpecialization(doctor);
    if (!found) throw httpError(404, "Không tìm thấy bác sĩ");
    if (found.specializationId !== specialization) {
      throw httpError(400, "Bác sĩ không thuộc chuyên khoa đã chọn");
    }
  }

  const client = await getClient();
  let entryId;
  try {
    const key = { patientId: patient, specializationId: specialization, doctorId: doctor };
    if (await waitlistRepository.findActiveDuplicate(client, key)) {
      throw httpError(409, DUPLICATE_MESSAGE);
    }
    const created = await waitlistRepository.create(client, {
      ...key,
      priority: normalizedPriority,
    });
    entryId = created.id;
  } catch (error) {
    if (error.code === "23505") throw httpError(409, DUPLICATE_MESSAGE);
    throw error;
  } finally {
    client.release();
  }

  return waitlistRepository.findById(entryId);
}

// Bệnh nhân rời danh sách chờ; quyền sở hữu kiểm ở tầng service (FR-004).
async function leaveWaitlist({ id, patientId }) {
  const entryId = toInt(id);
  const entry = await waitlistRepository.findById(entryId);
  if (!entry) throw httpError(404, "Không tìm thấy lượt đăng ký chờ");
  if (entry.patientId !== patientId) throw httpError(403, "Không đủ quyền");

  const updated = await waitlistRepository.markLeft(entryId);
  if (!updated) throw httpError(409, "Lượt đăng ký không còn ở trạng thái chờ");
  return { id: entryId, status: "left" };
}

async function listWaiting({ specializationId }) {
  return waitlistRepository.listWaiting({ specializationId: toInt(specializationId) });
}

async function listMine(patientId) {
  if (!patientId) return [];
  return waitlistRepository.listByPatient(patientId);
}

module.exports = { addToWaitlist, leaveWaitlist, listWaiting, listMine };

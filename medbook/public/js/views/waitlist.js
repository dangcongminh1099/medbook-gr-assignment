import { state } from "../state.js";
import { api, el, escapeHtml, toast } from "../api.js";
import { empty, onClick, renderRail } from "../ui.js";

const OFFER_LABELS = {
  pending: ["chip chip--pending", "Chờ phản hồi"],
  accepted: ["chip chip--done", "Đã nhận"],
  declined: ["chip chip--off", "Đã từ chối"],
  expired: ["chip chip--off", "Hết hạn"],
  superseded: ["chip chip--off", "Không còn hiệu lực"],
};
const PRIORITY_LABELS = { urgent: "Khẩn cấp", high: "Cao", normal: "Bình thường" };
const POLL_MS = 20000;

let pollTimer = null;
let countdownTimer = null;

function offerChip(status) {
  const [cls, text] = OFFER_LABELS[status] || ["chip chip--off", status];
  return `<span class="${cls}">${escapeHtml(text)}</span>`;
}

function formatLeft(seconds) {
  const safe = Math.max(0, seconds);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(Math.floor(safe / 60))}:${pad(safe % 60)}`;
}

/* ───────────────────────  Bệnh nhân: đề xuất của tôi  ─────────────────────── */

export async function loadMyOffers() {
  if (state.user.role !== "patient") return;
  const offers = await api("/api/my-offers");
  const list = el("myOffers");
  const receivedAt = Date.now();

  renderRail(list, offers, {
    emptyText: "Hiện chưa có đề xuất nào cho bạn.",
    row: (offer) => ({
      state: offer.status === "pending" ? "is-pending" : offer.status === "accepted" ? "is-done" : "is-off",
      body: `
        <span class="rail-main">
          <span class="rail-title">${escapeHtml(offer.doctorName)}</span>
          <span class="rail-meta">
            ${escapeHtml(offer.specialization)} · Phòng ${escapeHtml(offer.room)}
            ${
              offer.status === "pending"
                ? `· Còn <b class="offer-left" data-left="${escapeHtml(offer.secondsLeft)}" data-at="${receivedAt}">${formatLeft(offer.secondsLeft)}</b> để phản hồi`
                : ""
            }
          </span>
        </span>
        <span class="rail-actions">
          ${offerChip(offer.status)}
          ${
            offer.status === "pending"
              ? `<button class="btn btn--primary btn--sm" data-accept="${escapeHtml(offer.id)}">Chấp nhận</button>
                 <button class="btn btn--danger btn--sm" data-decline="${escapeHtml(offer.id)}">Từ chối</button>`
              : ""
          }
        </span>
      `,
    }),
  });

  onClick(list, "[data-accept]", (button) => respond(Number(button.dataset.accept), "accept"));
  onClick(list, "[data-decline]", (button) => respond(Number(button.dataset.decline), "decline"));
}

async function respond(id, action) {
  try {
    await api(`/api/offers/${id}/${action}`, { method: "POST", body: "{}" });
    toast(action === "accept" ? "Đã nhận khung giờ, lịch hẹn đã được tạo" : "Đã từ chối đề xuất");
  } catch (error) {
    toast(error.message);
  }
  window.dispatchEvent(new CustomEvent("medbook:reload"));
}

function tickCountdowns() {
  document.querySelectorAll(".offer-left").forEach((node) => {
    const elapsed = Math.floor((Date.now() - Number(node.dataset.at)) / 1000);
    const left = Number(node.dataset.left) - elapsed;
    node.textContent = formatLeft(left);
    if (left <= 0 && !node.dataset.done) {
      node.dataset.done = "1";
      loadMyOffers().catch(() => {});
    }
  });
}

export function startOfferPolling() {
  stopOfferPolling();
  pollTimer = window.setInterval(() => loadMyOffers().catch(() => {}), POLL_MS);
  countdownTimer = window.setInterval(tickCountdowns, 1000);
}

export function stopOfferPolling() {
  window.clearInterval(pollTimer);
  window.clearInterval(countdownTimer);
}

export async function loadMyWaitlist() {
  if (state.user.role !== "patient") return;
  const entries = await api("/api/my-waitlist");
  const list = el("myWaitlist");
  list.innerHTML = entries.length
    ? `<ol class="rail">${entries
        .map(
          (entry) => `
        <li class="rail-row is-pending">
          <span class="rail-time"><b>#${escapeHtml(entry.id)}</b></span>
          <span class="rail-card">
            <span class="rail-main">
              <span class="rail-title">${escapeHtml(entry.specialization)}</span>
              <span class="rail-meta">
                ${entry.doctorName ? escapeHtml(entry.doctorName) : "Bất kỳ bác sĩ"}
                · Ưu tiên ${escapeHtml(PRIORITY_LABELS[entry.priority])} · Từ ${escapeHtml(entry.createdAt)}
              </span>
            </span>
            <span class="rail-actions">
              <button class="btn btn--danger btn--sm" data-leave="${escapeHtml(entry.id)}">Rời danh sách chờ</button>
            </span>
          </span>
        </li>`,
        )
        .join("")}</ol>`
    : empty("Bạn chưa có trong danh sách chờ nào.");

  onClick(list, "[data-leave]", async (button) => {
    await api(`/api/waitlist/${button.dataset.leave}`, { method: "DELETE" });
    toast("Đã rời danh sách chờ");
    await loadMyWaitlist();
  });
}

/* ───────────────────────  Nhân viên: danh sách chờ  ─────────────────────── */

export function renderWaitlistForm() {
  const patients = state.users.filter((user) => user.role === "patient" && user.patientId);
  el("waitlistPatient").innerHTML = patients
    .map((user) => `<option value="${escapeHtml(user.patientId)}">${escapeHtml(user.name)}</option>`)
    .join("");
  el("waitlistSpecialization").innerHTML = state.specializations
    .map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`)
    .join("");
  renderWaitlistDoctors();
}

export function renderWaitlistDoctors() {
  const specializationId = Number(el("waitlistSpecialization").value);
  el("waitlistDoctor").innerHTML = [
    '<option value="">Bất kỳ bác sĩ</option>',
    ...state.doctors
      .filter((doctor) => doctor.specializationId === specializationId)
      .map((doctor) => `<option value="${escapeHtml(doctor.id)}">${escapeHtml(doctor.name)}</option>`),
  ].join("");
}

export async function addToWaitlist(event) {
  event.preventDefault();
  await api("/api/waitlist", {
    method: "POST",
    body: JSON.stringify({
      patientId: Number(el("waitlistPatient").value),
      specializationId: Number(el("waitlistSpecialization").value),
      doctorId: el("waitlistDoctor").value ? Number(el("waitlistDoctor").value) : null,
      priority: el("waitlistPriority").value,
    }),
  });
  toast("Đã thêm vào danh sách chờ");
  await loadWaitlist();
}

export async function loadWaitlist() {
  if (state.user.role !== "staff") return;
  const entries = await api("/api/waitlist");
  const list = el("waitlistEntries");
  list.innerHTML = entries.length
    ? `<ol class="rail">${entries
        .map(
          (entry) => `
        <li class="rail-row is-pending">
          <span class="rail-time"><b>#${escapeHtml(entry.id)}</b></span>
          <span class="rail-card">
            <span class="rail-main">
              <span class="rail-title">${escapeHtml(entry.patientName)}</span>
              <span class="rail-meta">
                ${escapeHtml(entry.specialization)}${entry.doctorName ? ` · ${escapeHtml(entry.doctorName)}` : ""}
                · Chờ từ ${escapeHtml(entry.createdAt)}
              </span>
            </span>
            <span class="rail-actions"><span class="chip chip--plain">${escapeHtml(PRIORITY_LABELS[entry.priority])}</span></span>
          </span>
        </li>`,
        )
        .join("")}</ol>`
    : empty("Danh sách chờ đang trống.");
}

export async function loadOfferActivity() {
  if (state.user.role !== "staff") return;
  const offers = await api("/api/offers");
  renderRail(el("offerActivity"), offers, {
    emptyText: "Chưa có đề xuất nào được gửi.",
    row: (offer) => ({
      state: offer.status === "pending" ? "is-pending" : offer.status === "accepted" ? "is-done" : "is-off",
      body: `
        <span class="rail-main">
          <span class="rail-title">${escapeHtml(offer.patientName)} · ${escapeHtml(offer.doctorName)}</span>
          <span class="rail-meta">
            <span class="mono">${escapeHtml(offer.patientPhone)}</span>
            · Gửi ${escapeHtml(offer.createdAt)} · Hạn ${escapeHtml(offer.expiresAt)}
          </span>
        </span>
        <span class="rail-actions">${offerChip(offer.status)}</span>
      `,
    }),
  });
}

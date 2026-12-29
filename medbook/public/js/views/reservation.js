import { state } from "../state.js";
import { api, el, escapeHtml, toast } from "../api.js";
import { onClick } from "../ui.js";

const POLL_MS = 20000;
let pollTimer = null;
let countdownTimer = null;

function formatLeft(seconds) {
  const safe = Math.max(0, seconds);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(Math.floor(safe / 60))}:${pad(safe % 60)}`;
}

function renderReservationCard() {
  const panel = el("myReservationPanel");
  const container = el("myReservation");
  if (!panel || !container) return;

  const active = state.activeReservation;
  const expired = state.expiredReservation;

  if (!active && !expired) {
    panel.classList.add("hidden");
    container.innerHTML = "";
    return;
  }

  panel.classList.remove("hidden");

  if (active) {
    const selectedType = state.preferredType || el("appointmentType")?.value || "in_person";
    container.innerHTML = `
      <div class="rail-card" style="padding: 1rem; border-left: 4px solid var(--accent, #2563eb);">
        <div class="rail-main" style="gap: 0.4rem;">
          <div class="rail-title">
            ${escapeHtml(active.doctorName)} · ${escapeHtml(active.specialization)}
            <span class="chip chip--pending">Đang giữ chỗ</span>
          </div>
          <div class="rail-meta">
            Bệnh nhân: <b>${escapeHtml(active.patientName)}</b> (<span class="mono">${escapeHtml(active.patientPhone)}</span>)
            · Phòng ${escapeHtml(active.room)} · ${escapeHtml(active.date)} (${escapeHtml(active.startTime)}–${escapeHtml(active.endTime)})
          </div>
          <div class="rail-meta">
            Thời gian còn lại: <b class="reservation-left" data-left="${escapeHtml(active.secondsLeft)}" data-at="${escapeHtml(active.receivedAt)}">${formatLeft(active.secondsLeft)}</b>
            · Chọn hình thức khám rồi bấm <b>Xác nhận đặt lịch</b> để hoàn tất.
          </div>
        </div>
        <div class="rail-actions" style="flex-wrap: wrap; gap: 0.5rem; margin-top: 0.5rem;">
          <select id="reservationConfirmType" aria-label="Hình thức khám xác nhận">
            <option value="in_person" ${selectedType === "in_person" ? "selected" : ""}>Khám trực tiếp</option>
            <option value="online" ${selectedType === "online" ? "selected" : ""}>Tư vấn online</option>
          </select>
          <button class="btn btn--primary btn--sm" id="confirmReservationBtn" data-confirm-reservation="${escapeHtml(active.id)}">Xác nhận đặt lịch</button>
          <button class="btn btn--danger btn--sm" id="cancelReservationBtn" data-cancel-reservation="${escapeHtml(active.id)}">Hủy giữ chỗ</button>
        </div>
      </div>
    `;

    onClick(container, "[data-confirm-reservation]", (btn) =>
      confirmReservation(Number(btn.dataset.confirmReservation)),
    );
    onClick(container, "[data-cancel-reservation]", (btn) =>
      cancelReservation(Number(btn.dataset.cancelReservation)),
    );
    return;
  }

  // FE-03: Giữ lại thông tin vừa hết hạn trên client để hiển thị rõ trạng thái "Đã hết hạn".
  container.innerHTML = `
    <div class="rail-card" style="padding: 1rem; opacity: 0.9;">
      <div class="rail-main" style="gap: 0.4rem;">
        <div class="rail-title">
          ${escapeHtml(expired.doctorName)} · ${escapeHtml(expired.specialization)}
          <span class="chip chip--off">Đã hết hạn</span>
        </div>
        <div class="rail-meta">
          Giữ chỗ đã hết hạn, khung giờ ${escapeHtml(expired.date)} (${escapeHtml(expired.startTime)}–${escapeHtml(expired.endTime)}) đã được giải phóng.
        </div>
      </div>
      <div class="rail-actions" style="gap: 0.5rem; margin-top: 0.5rem;">
        <button class="btn btn--primary btn--sm" disabled>Xác nhận đặt lịch</button>
        <button class="btn btn--quiet btn--sm" data-rehold-slot="${escapeHtml(expired.slotId)}">Giữ chỗ lại</button>
        <button class="btn btn--quiet btn--sm" data-dismiss-expired="1">Đóng</button>
      </div>
    </div>
  `;

  onClick(container, "[data-rehold-slot]", (btn) => reholdSlot(Number(btn.dataset.reholdSlot)));
  onClick(container, "[data-dismiss-expired]", () => {
    state.expiredReservation = null;
    renderReservationCard();
  });
}

export async function loadMyReservation() {
  if (!state.user || state.user.role !== "patient") return;
  const reservation = await api("/api/my-reservation");
  if (reservation) {
    state.expiredReservation = null;
    state.activeReservation = { ...reservation, receivedAt: Date.now() };
  } else {
    if (state.activeReservation && !state.expiredReservation) {
      const elapsed = Math.floor((Date.now() - state.activeReservation.receivedAt) / 1000);
      if (state.activeReservation.secondsLeft - elapsed <= 0) {
        state.expiredReservation = state.activeReservation;
      }
    }
    state.activeReservation = null;
  }
  renderReservationCard();
}

async function confirmReservation(id) {
  const type = el("reservationConfirmType")?.value || "in_person";
  try {
    await api(`/api/reservations/${id}/confirm`, {
      method: "POST",
      body: JSON.stringify({ type }),
    });
    state.activeReservation = null;
    state.expiredReservation = null;
    toast("Đã xác nhận đặt lịch thành công, chờ nhân viên xác nhận");
    window.dispatchEvent(new CustomEvent("medbook:reload"));
  } catch (error) {
    toast(error.message);
    if (error.message.includes("hết hạn") || error.message.includes("hiệu lực")) {
      if (state.activeReservation) state.expiredReservation = state.activeReservation;
      state.activeReservation = null;
      renderReservationCard();
      window.dispatchEvent(new CustomEvent("medbook:reload"));
    }
  }
}

async function cancelReservation(id) {
  try {
    await api(`/api/reservations/${id}`, { method: "DELETE" });
    state.activeReservation = null;
    state.expiredReservation = null;
    toast("Đã hủy giữ chỗ, khung giờ đã trống trở lại");
  } catch (error) {
    toast(error.message);
    state.activeReservation = null;
  }
  window.dispatchEvent(new CustomEvent("medbook:reload"));
}

async function reholdSlot(slotId) {
  try {
    const reservation = await api("/api/reservations", {
      method: "POST",
      body: JSON.stringify({ slotId }),
    });
    state.expiredReservation = null;
    state.activeReservation = { ...reservation, receivedAt: Date.now() };
    toast("Đã giữ chỗ lại trong 5 phút");
    renderReservationCard();
  } catch (error) {
    toast(error.message);
  }
  window.dispatchEvent(new CustomEvent("medbook:reload"));
}

function tickCountdowns() {
  document.querySelectorAll(".reservation-left").forEach((node) => {
    const elapsed = Math.floor((Date.now() - Number(node.dataset.at)) / 1000);
    const left = Number(node.dataset.left) - elapsed;
    node.textContent = formatLeft(left);
    if (left <= 0 && !node.dataset.done) {
      node.dataset.done = "1";
      if (state.activeReservation) {
        state.expiredReservation = state.activeReservation;
        state.activeReservation = null;
        renderReservationCard();
        window.dispatchEvent(new CustomEvent("medbook:reload"));
      }
    }
  });
}

export function startReservationPolling() {
  stopReservationPolling();
  pollTimer = window.setInterval(() => loadMyReservation().catch(() => {}), POLL_MS);
  countdownTimer = window.setInterval(tickCountdowns, 1000);
}

export function stopReservationPolling() {
  window.clearInterval(pollTimer);
  window.clearInterval(countdownTimer);
}

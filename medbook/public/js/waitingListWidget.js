// Module UI độc lập cho tính năng Danh sách chờ & Đề xuất Slot (Vanilla JS ES Module)
import { state } from "./state.js";

const POLL_MS = 10000;

function getUserId() {
  return state.user ? String(state.user.id) : "";
}

async function apiFetch(path, options = {}) {
  const userId = getUserId();
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(userId ? { "X-Demo-User-Id": userId } : {}),
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "Có lỗi xảy ra");
  return body.data;
}

function showMsg(msg, isError = false) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = msg;
  toast.className = `toast ${isError ? "toast--error" : ""}`;
  setTimeout(() => toast.classList.add("hidden"), 3500);
}

async function withLoading(btn, fn) {
  if (!btn) return fn();
  const prevText = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Đang xử lý...";
  try {
    return await fn();
  } finally {
    btn.disabled = false;
    btn.textContent = prevText;
  }
}

function formatCountdown(expiresAt) {
  const diffSec = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
  const m = String(Math.floor(diffSec / 60)).padStart(2, "0");
  const s = String(diffSec % 60).padStart(2, "0");
  return diffSec > 0 ? `${m}:${s}` : "Đã hết hạn";
}

function chipClass(val) {
  const map = { High: "chip--high", Medium: "chip--medium", offered: "chip--offered", fulfilled: "chip--fulfilled", cancelled: "chip--cancelled", inactive: "chip--cancelled" };
  return map[val] ? `chip ${map[val]}` : "chip";
}

function mountPatientPanel() {
  const host = document.getElementById("patientView");
  if (!host || document.getElementById("wlPatientPanel")) return;

  const section = document.createElement("section");
  section.id = "wlPatientPanel";
  section.className = "panel wl-panel";
  section.innerHTML = `
    <header class="panel-head">
      <div>
        <h2>Danh sách chờ & Đề xuất slot (15 phút)</h2>
        <p>Đăng ký chờ khi hết slot trống và phản hồi đề xuất nhận lịch sớm.</p>
      </div>
      <button id="wlRefreshPatientBtn" class="btn btn--ghost" type="button">Làm mới</button>
    </header>
    <div id="wlOffersBox"></div>
    <form id="wlRegisterForm" class="controls wl-form-grid">
      <select id="wlSpecId" required aria-label="Chọn chuyên khoa">
        <option value="">-- Chọn chuyên khoa --</option>
      </select>
      <select id="wlDoctorId" aria-label="Chọn bác sĩ">
        <option value="">-- Chọn bác sĩ --</option>
      </select>
      <input id="wlDate" type="date" min="${new Date().toISOString().slice(0, 10)}" required aria-label="Ngày khám mong muốn" />
      <label class="wl-check">
        <input id="wlAnyDoctor" type="checkbox" /> Bất kỳ bác sĩ
      </label>
      <button class="btn btn--primary" type="submit">Đăng ký chờ</button>
    </form>
    <div id="wlMyList"></div>
  `;
  const statbar = host.querySelector(".statbar");
  if (statbar && statbar.parentNode === host) {
    statbar.insertAdjacentElement("afterend", section);
  } else {
    host.prepend(section);
  }

  // Load danh sách chuyên khoa & bác sĩ cho dropdown
  let allDoctors = [];
  window.__wlLoadDropdowns = () => {
    const specSel = document.getElementById("wlSpecId");
    const docSel = document.getElementById("wlDoctorId");
    if (!specSel || !docSel || specSel.options.length > 1) return;
    Promise.all([apiFetch("/api/specializations"), apiFetch("/api/doctors")])
      .then(([specs, docs]) => {
        allDoctors = docs || [];
        specSel.innerHTML =
          `<option value="">-- Chọn chuyên khoa --</option>` +
          (specs || []).map((s) => `<option value="${s.id}">${s.name}</option>`).join("");

        const renderDocs = () => {
          const sid = Number(specSel.value);
          const filtered = sid ? allDoctors.filter((d) => d.specializationId === sid) : allDoctors;
          docSel.innerHTML =
            `<option value="">-- Chọn bác sĩ --</option>` +
            filtered.map((d) => `<option value="${d.id}">${d.name} (${d.specialization})</option>`).join("");
        };
        renderDocs();
        specSel.onchange = renderDocs;
      })
      .catch(() => {});
  };
  window.__wlLoadDropdowns();

  document.getElementById("wlAnyDoctor").addEventListener("change", (e) => {
    const docSel = document.getElementById("wlDoctorId");
    docSel.disabled = e.target.checked;
    if (e.target.checked) docSel.value = "";
  });

  document.getElementById("wlRefreshPatientBtn").addEventListener("click", refreshPatientData);
  document.getElementById("wlRegisterForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const anyDoctor = document.getElementById("wlAnyDoctor").checked;
      await apiFetch("/api/waiting-list", {
        method: "POST",
        body: JSON.stringify({
          specializationId: Number(document.getElementById("wlSpecId").value),
          doctorId: anyDoctor ? null : Number(document.getElementById("wlDoctorId").value),
          anyDoctor,
          preferredDate: document.getElementById("wlDate").value,
        }),
      });
      showMsg("Đăng ký danh sách chờ thành công");
      await refreshPatientData();
    } catch (err) {
      showMsg(err.message, true);
    }
  });
}

async function refreshPatientData() {
  if (typeof window.__wlLoadDropdowns === "function") window.__wlLoadDropdowns();
  if (!getUserId()) return;
  const offersBox = document.getElementById("wlOffersBox");
  const listBox = document.getElementById("wlMyList");
  if (!offersBox || !listBox) return;

  try {
    const [offers, myList] = await Promise.all([
      apiFetch("/api/offers/my"),
      apiFetch("/api/waiting-list/my"),
    ]);

    offersBox.innerHTML = offers.length
      ? offers
          .map(
            (o) => `
          <div class="wl-offer-card">
            <strong>Đề xuất slot #${o.slotId}</strong> — ${o.doctorName} (${o.specialization}) | ${o.date} ${o.startTime}–${o.endTime}
            <br/><small>Còn lại: <span class="wl-countdown" data-expires="${o.expiresAt}">${formatCountdown(o.expiresAt)}</span></small>
            <div class="wl-offer-actions">
              <button class="btn btn--primary wl-accept-btn" data-id="${o.id}" type="button">Đồng ý</button>
              <button class="btn btn--ghost wl-reject-btn" data-id="${o.id}" type="button">Từ chối</button>
            </div>
          </div>`,
          )
          .join("")
      : "<p><small>Hiện chưa có đề xuất slot nào đang chờ phản hồi.</small></p>";

    offersBox.querySelectorAll(".wl-accept-btn").forEach((btn) =>
      btn.addEventListener("click", () =>
        withLoading(btn, async () => {
          try {
            await apiFetch(`/api/offers/${btn.dataset.id}/accept`, { method: "POST" });
            showMsg("Đã nhận lịch khám thành công!");
            await refreshPatientData();
          } catch (err) {
            showMsg(err.message, true);
          }
        }),
      ),
    );

    offersBox.querySelectorAll(".wl-reject-btn").forEach((btn) =>
      btn.addEventListener("click", () =>
        withLoading(btn, async () => {
          try {
            await apiFetch(`/api/offers/${btn.dataset.id}/reject`, { method: "POST" });
            showMsg("Đã từ chối đề xuất");
            await refreshPatientData();
          } catch (err) {
            showMsg(err.message, true);
          }
        }),
      ),
    );

    listBox.innerHTML = myList.length
      ? myList
          .map(
            (w) => `
          <div class="wl-row">
            <div class="wl-row-meta">
              <strong>#${w.id}</strong>
              <span>${w.specialization}</span>
              <span>• ${w.anyDoctor ? "Bất kỳ bác sĩ" : w.doctorName || "Bác sĩ"}</span>
              <span>• ${w.preferredDate}</span>
              <span class="${chipClass(w.priority)}">${w.priority}</span>
              <span class="${chipClass(w.status)}">${w.status}</span>
            </div>
            ${w.status === "waiting" ? `<button class="btn btn--quiet wl-cancel-btn" data-id="${w.id}" type="button">Hủy chờ</button>` : ""}
          </div>`,
          )
          .join("")
      : "<p><small>Bạn chưa đăng ký danh sách chờ nào.</small></p>";

    listBox.querySelectorAll(".wl-cancel-btn").forEach((btn) =>
      btn.addEventListener("click", async () => {
        try {
          await apiFetch(`/api/waiting-list/${btn.dataset.id}`, { method: "DELETE" });
          showMsg("Đã hủy yêu cầu chờ");
          await refreshPatientData();
        } catch (err) {
          showMsg(err.message, true);
        }
      }),
    );
  } catch {
    // Bỏ qua nếu chưa đăng nhập đúng vai trò patient
  }
}

function mountStaffPanel() {
  const host = document.getElementById("staffView");
  if (!host || document.getElementById("wlStaffPanel")) return;

  const section = document.createElement("section");
  section.id = "wlStaffPanel";
  section.className = "panel";
  section.style.marginTop = "1.25rem";
  section.innerHTML = `
    <header class="panel-head">
      <div>
        <h2>Quản lý Danh sách chờ &amp; Điều phối</h2>
        <p>Theo dõi bệnh nhân đang chờ, điều chỉnh mức ưu tiên hoặc gán lịch khẩn cấp.</p>
      </div>
      <button id="wlRefreshStaffBtn" class="btn btn--ghost" type="button">Làm mới</button>
    </header>

    <div style="padding:0 1.25rem 1.25rem;">
      <div style="margin-bottom:1.25rem;">
        <h3 style="font-size:1rem;margin-bottom:0.5rem;">1. Danh sách bệnh nhân đang chờ</h3>
        <div id="wlStaffList"></div>
      </div>

      <div style="padding-top:1rem;border-top:1px solid rgba(128,128,128,0.2);">
        <h3 style="font-size:1rem;margin-bottom:0.25rem;">2. Gán lịch khẩn cấp (Manual Override)</h3>
        <p style="font-size:0.85rem;opacity:0.8;margin-bottom:0.75rem;">Chọn khung giờ trống và bệnh nhân trong danh sách chờ để gán trực tiếp.</p>
        <form id="wlOverrideForm" style="display:flex;gap:0.5rem;align-items:center;flex-wrap:wrap;">
          <select id="wlOverrideSlotId" required style="width:auto;min-width:240px;max-width:340px;">
            <option value="">-- Chọn khung giờ trống --</option>
          </select>
          <select id="wlOverridePatientId" required style="width:auto;min-width:190px;max-width:260px;">
            <option value="">-- Chọn bệnh nhân --</option>
          </select>
          <button class="btn btn--primary" type="submit">Gán khẩn cấp</button>
        </form>
      </div>
    </div>
  `;
  const statbar = host.querySelector(".statbar");
  if (statbar && statbar.parentNode === host) {
    statbar.insertAdjacentElement("afterend", section);
  } else {
    host.prepend(section);
  }

  document.getElementById("wlRefreshStaffBtn").addEventListener("click", refreshStaffData);
  document.getElementById("wlOverrideForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const slotId = document.getElementById("wlOverrideSlotId").value;
      const patientId = Number(document.getElementById("wlOverridePatientId").value);
      await apiFetch(`/api/slots/${slotId}/override`, {
        method: "POST",
        body: JSON.stringify({ patientId }),
      });
      showMsg("Đã gán slot khẩn cấp thành công");
      await refreshStaffData();
    } catch (err) {
      showMsg(err.message, true);
    }
  });
}

async function refreshStaffData() {
  if (!getUserId()) return;
  const box = document.getElementById("wlStaffList");
  if (!box) return;
  try {
    const [rows, availSlots] = await Promise.all([
      apiFetch("/api/waiting-list"),
      apiFetch("/api/slots/available").catch(() => []),
    ]);
    const slotSel = document.getElementById("wlOverrideSlotId");
    if (slotSel) {
      const slotOpts = (availSlots || [])
        .map((s) => {
          const doc = s.doctorName || s.doctor_name || `BS #${s.doctorId || s.doctor_id || ""}`;
          const date = s.slotDate || s.slot_date || "";
          const time = s.startTime || s.start_time || "";
          return `<option value="${s.id}">${doc} | ${date} ${time} (Slot #${s.id})</option>`;
        })
        .join("");
      slotSel.innerHTML = `<option value="">-- Chọn khung giờ trống --</option>${slotOpts}`;
    }
    const patSel = document.getElementById("wlOverridePatientId");
    if (patSel) {
      const seen = new Set();
      const opts = rows
        .filter((w) => {
          const pid = w.patientId ?? w.patient_id;
          if (!pid || seen.has(pid)) return false;
          seen.add(pid);
          return true;
        })
        .map((w) => `<option value="${w.patientId ?? w.patient_id}">${w.patientName} (ID: ${w.patientId ?? w.patient_id})</option>`)
        .join("");
      patSel.innerHTML = `<option value="">-- Chọn bệnh nhân --</option>${opts}`;
    }
    box.innerHTML = rows.length
      ? `<div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;font-size:0.92rem;">
            <thead>
              <tr style="text-align:left;border-bottom:1px solid rgba(128,128,128,0.25);">
                <th style="padding:0.5rem;">#</th>
                <th style="padding:0.5rem;">Bệnh nhân</th>
                <th style="padding:0.5rem;">Chuyên khoa</th>
                <th style="padding:0.5rem;">Ngày mong muốn</th>
                <th style="padding:0.5rem;">Trạng thái</th>
                <th style="padding:0.5rem;">Mức ưu tiên</th>
              </tr>
            </thead>
            <tbody>
              ${rows
                .map(
                  (w) => `
                <tr style="border-bottom:1px solid rgba(128,128,128,0.15);">
                  <td style="padding:0.5rem;">#${w.id}</td>
                  <td style="padding:0.5rem;font-weight:500;">${w.patientName}</td>
                  <td style="padding:0.5rem;">${w.specialization}</td>
                  <td style="padding:0.5rem;">${w.preferredDate}</td>
                  <td style="padding:0.5rem;"><code>${w.status}</code></td>
                  <td style="padding:0.5rem;">
                    <select class="wl-prio-select" data-id="${w.id}" style="width:120px;">
                      <option value="Normal" ${w.priority === "Normal" ? "selected" : ""}>Normal</option>
                      <option value="Medium" ${w.priority === "Medium" ? "selected" : ""}>Medium</option>
                      <option value="High" ${w.priority === "High" ? "selected" : ""}>High</option>
                    </select>
                  </td>
                </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        </div>`
      : "<p><small>Danh sách chờ trống.</small></p>";

    box.querySelectorAll(".wl-prio-select").forEach((sel) =>
      sel.addEventListener("change", async () => {
        try {
          await apiFetch(`/api/waiting-list/${sel.dataset.id}/priority`, {
            method: "PATCH",
            body: JSON.stringify({ priority: sel.value }),
          });
          showMsg("Đã cập nhật mức độ ưu tiên");
        } catch (err) {
          showMsg(err.message, true);
        }
      }),
    );
  } catch {
    // Bỏ qua nếu chưa đăng nhập vai trò staff
  }
}

function init() {
  mountPatientPanel();
  mountStaffPanel();
  refreshPatientData();
  refreshStaffData();

  // Tự động load ngay khi vừa đăng nhập (khi #patientView hoặc #staffView hết hidden)
  ["patientView", "staffView"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    new MutationObserver(() => {
      if (!el.classList.contains("hidden")) {
        refreshPatientData();
        refreshStaffData();
      }
    }).observe(el, { attributes: true, attributeFilter: ["class"] });
  });

  setInterval(() => {
    document.querySelectorAll(".wl-countdown[data-expires]").forEach((el) => {
      el.textContent = formatCountdown(el.dataset.expires);
    });
  }, 1000);

  setInterval(() => {
    refreshPatientData();
    refreshStaffData();
  }, POLL_MS);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

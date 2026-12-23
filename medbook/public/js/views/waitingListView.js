import { state } from "../state.js";
import { api, el, escapeHtml, today, toast } from "../api.js";

const PRIORITY_LABELS = {
  urgent: "Khẩn cấp",
  priority: "Ưu tiên",
  normal: "Thường",
};

const STATUS_LABELS = {
  waiting: "Đang chờ",
  offered: "Đang có đề xuất",
  booked: "Đã đặt lịch",
  cancelled: "Đã hủy",
};

const VISIT_TYPE_LABELS = {
  in_person: "Trực tiếp",
  online: "Online",
};

function toLocalDateStr(val) {
  if (!val) return "";
  const str = String(val);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str.slice(0, 10);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatVisitType(type) {
  return VISIT_TYPE_LABELS[type] || "Trực tiếp";
}

function setBusy(button, busy) {
  if (!button) return;
  button.disabled = busy;
}

let cachedDoctors = [];

function renderDoctorOptionsBySpecialty(specialty) {
  const docSelect = el("wlDoctor");
  if (!docSelect) return;
  if (!specialty) {
    docSelect.disabled = true;
    docSelect.innerHTML = `<option value="">-- Chọn chuyên khoa trước --</option>`;
    return;
  }
  docSelect.disabled = false;
  const filtered = cachedDoctors.filter((d) => d.specialization === specialty);
  docSelect.innerHTML = `<option value="">Bất kỳ bác sĩ nào</option>${filtered
    .map((d) => `<option value="${d.id}">${escapeHtml(d.name)}</option>`)
    .join("")}`;
}

export async function loadWaitingListOptions() {
  const specSelect = el("wlSpecialty");
  const docSelect = el("wlDoctor");
  const dateInput = el("wlDate");
  if (!specSelect || !docSelect || !dateInput) return;

  dateInput.min = today();
  if (!dateInput.value) dateInput.value = today();

  const [specs, doctors] = await Promise.all([
    api("/api/specializations"),
    api("/api/doctors"),
  ]);

  cachedDoctors = doctors || [];

  specSelect.innerHTML = `<option value="">-- Chọn chuyên khoa --</option>${(specs || [])
    .map((s) => `<option value="${escapeHtml(s.name)}">${escapeHtml(s.name)}</option>`)
    .join("")}`;

  renderDoctorOptionsBySpecialty(specSelect.value);
  specSelect.onchange = () => renderDoctorOptionsBySpecialty(specSelect.value);
}

export async function loadPatientWaitingList() {
  const container = el("patientWaitingList");
  const offersBox = el("patientWaitingOffers");
  if (!container || !offersBox) return;

  const { entries = [], offers = [] } = (await api("/api/waiting-list/my")) || {};

  if (offers.length === 0) {
    offersBox.innerHTML = "";
    const modal = el("offerModal");
    if (modal) modal.classList.add("hidden");
  } else {
    const firstOffer = offers[0];
    const modal = el("offerModal");
    const modalBody = el("offerModalBody");
    if (modal && modalBody && !modal.dataset.dismissedId?.includes(String(firstOffer.id))) {
      const remainMs = Math.max(0, new Date(firstOffer.expires_at).getTime() - Date.now());
      const remainMin = Math.ceil(remainMs / 60000);
      modalBody.innerHTML = `
        <p><strong>Bác sĩ:</strong> ${escapeHtml(firstOffer.doctor_name)}</p>
        <p><strong>Chuyên khoa:</strong> ${escapeHtml(firstOffer.specialty)}</p>
        <p><strong>Thời gian khám:</strong> ${escapeHtml(toLocalDateStr(firstOffer.slot_date))} (${escapeHtml(firstOffer.start_time.slice(0, 5))}–${escapeHtml(firstOffer.end_time.slice(0, 5))})</p>
        <p><strong>Thời gian phản hồi còn lại:</strong> Khoảng ${remainMin} phút</p>
      `;
      modal.classList.remove("hidden");

      const acceptBtn = el("offerModalAccept");
      const rejectBtn = el("offerModalReject");
      const laterBtn = el("offerModalLater");

      if (acceptBtn) {
        acceptBtn.onclick = async () => {
          setBusy(acceptBtn, true);
          try {
            await api(`/api/waiting-list/offers/${firstOffer.id}/respond`, {
              method: "POST",
              body: JSON.stringify({ action: "accept" }),
            });
            modal.classList.add("hidden");
            toast("Đã xác nhận lịch hẹn từ danh sách chờ");
            await loadPatientWaitingList();
          } catch (err) {
            toast(err.message);
          } finally {
            setBusy(acceptBtn, false);
          }
        };
      }
      if (rejectBtn) {
        rejectBtn.onclick = async () => {
          setBusy(rejectBtn, true);
          try {
            await api(`/api/waiting-list/offers/${firstOffer.id}/respond`, {
              method: "POST",
              body: JSON.stringify({ action: "reject" }),
            });
            modal.classList.add("hidden");
            toast("Đã từ chối đề xuất");
            await loadPatientWaitingList();
          } catch (err) {
            toast(err.message);
          } finally {
            setBusy(rejectBtn, false);
          }
        };
      }
      if (laterBtn) {
        laterBtn.onclick = () => {
          modal.dataset.dismissedId = String(firstOffer.id);
          modal.classList.add("hidden");
        };
      }
    }

    offersBox.innerHTML = `
      <div style="margin-bottom: 1rem;">
        <strong>Đề xuất khung giờ trống dành cho bạn:</strong>
        <div style="overflow-x: auto; margin-top: 0.5rem;">
          <table style="width: 100%; border-collapse: collapse;">
            <thead>
              <tr>
                <th style="text-align:left; padding: 6px;">Bác sĩ</th>
                <th style="text-align:left; padding: 6px;">Chuyên khoa</th>
                <th style="text-align:left; padding: 6px;">Ngày & Giờ</th>
                <th style="text-align:left; padding: 6px;">Hạn phản hồi</th>
                <th style="text-align:left; padding: 6px;">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${offers
        .map(
          (o) => `
                <tr>
                  <td style="padding: 6px;">${escapeHtml(o.doctor_name)}</td>
                  <td style="padding: 6px;">${escapeHtml(o.specialty)}</td>
                  <td style="padding: 6px;">${escapeHtml(o.slot_date)} (${escapeHtml(o.start_time.slice(0, 5))}–${escapeHtml(o.end_time.slice(0, 5))})</td>
                  <td style="padding: 6px;">${new Date(o.expires_at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</td>
                  <td style="padding: 6px; display: flex; gap: 6px; flex-wrap: wrap;">
                    <button type="button" class="btn btn--primary" data-offer-accept="${o.id}">Đồng ý</button>
                    <button type="button" class="btn btn--quiet" data-offer-reject="${o.id}">Từ chối</button>
                  </td>
                </tr>`,
        )
        .join("")}
            </tbody>
          </table>
        </div>
      </div>`;

    offersBox.querySelectorAll("[data-offer-accept]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        setBusy(btn, true);
        try {
          await api(`/api/waiting-list/offers/${btn.dataset.offerAccept}/respond`, {
            method: "POST",
            body: JSON.stringify({ action: "accept" }),
          });
          toast("Đã xác nhận lịch hẹn từ danh sách chờ");
          await loadPatientWaitingList();
        } catch (err) {
          toast(err.message);
        } finally {
          setBusy(btn, false);
        }
      });
    });

    offersBox.querySelectorAll("[data-offer-reject]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        setBusy(btn, true);
        try {
          await api(`/api/waiting-list/offers/${btn.dataset.offerReject}/respond`, {
            method: "POST",
            body: JSON.stringify({ action: "reject" }),
          });
          toast("Đã từ chối đề xuất");
          await loadPatientWaitingList();
        } catch (err) {
          toast(err.message);
        } finally {
          setBusy(btn, false);
        }
      });
    });
  }

  if (entries.length === 0) {
    container.innerHTML = `<p style="opacity: 0.75;">Bạn chưa có mục nào trong danh sách chờ.</p>`;
    return;
  }

  container.innerHTML = `
    <div style="overflow-x: auto;">
      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr>
            <th style="text-align:left; padding: 6px;">Chuyên khoa</th>
            <th style="text-align:left; padding: 6px;">Bác sĩ</th>
            <th style="text-align:left; padding: 6px;">Ngày mong muốn</th>
            <th style="text-align:left; padding: 6px;">Hình thức</th>
            <th style="text-align:left; padding: 6px;">Ưu tiên</th>
            <th style="text-align:left; padding: 6px;">Trạng thái</th>
            <th style="text-align:left; padding: 6px;">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          ${entries
      .map(
        (e) => `
            <tr>
              <td style="padding: 6px;">${escapeHtml(e.specialty)}</td>
              <td style="padding: 6px;">${escapeHtml(e.doctor_name || "Bất kỳ")}</td>
              <td style="padding: 6px;">${escapeHtml(e.desired_date)}</td>
              <td style="padding: 6px;">${formatVisitType(e.visit_type)}</td>
              <td style="padding: 6px;">${PRIORITY_LABELS[e.priority] || e.priority}</td>
              <td style="padding: 6px;">${STATUS_LABELS[e.status] || e.status}</td>
              <td style="padding: 6px;">
                ${["waiting", "offered"].includes(e.status)
            ? `<button type="button" class="btn btn--quiet" data-wl-cancel="${e.id}">Rời danh sách</button>`
            : "—"
          }
              </td>
            </tr>`,
      )
      .join("")}
        </tbody>
      </table>
    </div>`;

  container.querySelectorAll("[data-wl-cancel]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      setBusy(btn, true);
      try {
        await api(`/api/waiting-list/${btn.dataset.wlCancel}`, { method: "DELETE" });
        toast("Đã rời khỏi danh sách chờ");
        await loadPatientWaitingList();
      } catch (err) {
        toast(err.message);
      } finally {
        setBusy(btn, false);
      }
    });
  });
}

export async function loadStaffWaitingList() {
  const container = el("staffWaitingList");
  if (!container) return;

  const [{ entries = [] }, slots] = await Promise.all([
    api("/api/waiting-list"),
    api("/api/slots"),
  ]);

  const availableSlots = (slots || []).filter((s) => s.status === "available");

  if (entries.length === 0) {
    container.innerHTML = `<p style="opacity: 0.75;">Chưa có bệnh nhân nào trong danh sách chờ.</p>`;
    return;
  }

  container.innerHTML = `
    <div style="overflow-x: auto;">
      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr>
            <th style="text-align:left; padding: 6px;">Bệnh nhân</th>
            <th style="text-align:left; padding: 6px;">Chuyên khoa</th>
            <th style="text-align:left; padding: 6px;">Ngày mong muốn</th>
            <th style="text-align:left; padding: 6px;">Ưu tiên</th>
            <th style="text-align:left; padding: 6px;">Trạng thái</th>
            <th style="text-align:left; padding: 6px;">Điều phối</th>
          </tr>
        </thead>
        <tbody>
          ${entries
      .map(
        (e) => `
            <tr>
              <td style="padding: 6px;">${escapeHtml(e.patient_name)}</td>
              <td style="padding: 6px;">${escapeHtml(e.specialty)}</td>
              <td style="padding: 6px;">${escapeHtml(e.desired_date)}</td>
              <td style="padding: 6px;">
                ${["waiting", "offered"].includes(e.status)
            ? `<select aria-label="Mức ưu tiên" data-wl-priority="${e.id}">
                        <option value="normal" ${e.priority === "normal" ? "selected" : ""}>Thường</option>
                        <option value="priority" ${e.priority === "priority" ? "selected" : ""}>Ưu tiên</option>
                        <option value="urgent" ${e.priority === "urgent" ? "selected" : ""}>Khẩn cấp</option>
                      </select>`
            : PRIORITY_LABELS[e.priority] || e.priority
          }
              </td>
              <td style="padding: 6px;">${STATUS_LABELS[e.status] || e.status}</td>
              <td style="padding: 6px;">
                <div style="display: flex; gap: 6px; flex-wrap: nowrap; align-items: center;">
                ${e.pending_offer_id
            ? `<button type="button" class="btn btn--quiet" style="white-space: nowrap;" data-wl-cancel-offer="${e.pending_offer_id}">Hủy đề xuất</button>`
            : ""
          }
                ${e.status === "waiting" && availableSlots.length > 0
            ? (() => {
                const rowSlots = availableSlots.filter(
                  (s) =>
                    toLocalDateStr(s.date) === toLocalDateStr(e.desired_date) &&
                    (!s.specialization || s.specialization === e.specialty) &&
                    (!e.doctor_id || s.doctor_id === e.doctor_id)
                );
                if (rowSlots.length === 0) {
                  return `<span style="opacity:0.7; white-space:nowrap;">Chưa có slot phù hợp</span>`;
                }
                return `<select aria-label="Chọn slot trống" data-wl-slot-select="${e.id}" style="max-width: 190px;">
                        ${rowSlots
                          .map((s) => {
                            const docName = (s.doctor_name || s.doctorName || "BS").replace(/^BS\.\s*/i, "");
                            const timeStr = String(s.start_time || s.startTime || "").slice(0, 5);
                            return `<option value="${s.id}">${escapeHtml(timeStr)} · ${escapeHtml(docName)}</option>`;
                          })
                          .join("")}
                      </select>
                      <button type="button" class="btn btn--primary" style="white-space: nowrap;" data-wl-assign="${e.id}">Gán vào slot</button>`;
              })()
            : ""
          }
                </div>
              </td>
            </tr>`,
      )
      .join("")}
        </tbody>
      </table>
    </div>`;

  container.querySelectorAll("[data-wl-priority]").forEach((sel) => {
    sel.addEventListener("change", async () => {
      sel.disabled = true;
      try {
        await api(`/api/waiting-list/${sel.dataset.wlPriority}/priority`, {
          method: "PATCH",
          body: JSON.stringify({ priority: sel.value }),
        });
        toast("Đã cập nhật mức ưu tiên");
        await loadStaffWaitingList();
      } catch (err) {
        toast(err.message);
      } finally {
        sel.disabled = false;
      }
    });
  });

  container.querySelectorAll("[data-wl-cancel-offer]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      setBusy(btn, true);
      try {
        await api(`/api/waiting-list/offers/${btn.dataset.wlCancelOffer}/cancel`, {
          method: "POST",
        });
        toast("Đã hủy đề xuất");
        await loadStaffWaitingList();
      } catch (err) {
        toast(err.message);
      } finally {
        setBusy(btn, false);
      }
    });
  });

  container.querySelectorAll("[data-wl-assign]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const entryId = btn.dataset.wlAssign;
      const sel = container.querySelector(`[data-wl-slot-select="${entryId}"]`);
      if (!sel || !sel.value) return;
      setBusy(btn, true);
      try {
        await api(`/api/waiting-list/${entryId}/assign`, {
          method: "POST",
          body: JSON.stringify({ slotId: Number(sel.value) }),
        });
        toast("Đã gán bệnh nhân vào khung giờ");
        await loadStaffWaitingList();
      } catch (err) {
        toast(err.message);
      } finally {
        setBusy(btn, false);
      }
    });
  });
}

export function bindWaitingListEvents() {
  const form = el("waitingListForm");
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const submitBtn = form.querySelector('button[type="submit"]');
      const specialty = el("wlSpecialty").value;
      const desiredDate = el("wlDate").value;
      const doctorId = el("wlDoctor").value || null;
      const visitType = el("wlVisitType").value || null;

      if (!specialty || !desiredDate) {
        toast("Vui lòng chọn chuyên khoa và ngày mong muốn");
        return;
      }

      setBusy(submitBtn, true);
      try {
        await api("/api/waiting-list", {
          method: "POST",
          body: JSON.stringify({ specialty, doctorId, desiredDate, visitType }),
        });
        toast("Đã đăng ký vào danh sách chờ");
        await loadPatientWaitingList();
      } catch (err) {
        toast(err.message);
      } finally {
        setBusy(submitBtn, false);
      }
    });
  }

  const refreshPatientBtn = el("refreshPatientWaitingList");
  if (refreshPatientBtn) {
    refreshPatientBtn.addEventListener("click", () => loadPatientWaitingList());
  }

  const refreshStaffBtn = el("refreshStaffWaitingList");
  if (refreshStaffBtn) {
    refreshStaffBtn.addEventListener("click", () => loadStaffWaitingList());
  }
}

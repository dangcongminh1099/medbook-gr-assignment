// HT-US-07 / 08 / 10 / 11 / 12 / 13 — màn hình nhân viên.
const { test, expect, ACCOUNTS, sql, dbDate, dbToday, viDay, loginAs, railRow } = require("./fixtures");

/** Các dòng lịch hẹn trong cột "Lịch hẹn" (bỏ vạch "Bây giờ"). */
const apptRows = (page) => railRow(page, "staffAppointments", "BS.");
/** Các dòng khung giờ trong cột "Lịch làm việc" (bỏ vạch "Bây giờ"). */
const slotRows = (page) => railRow(page, "manageSlots", "BS.");
/** Dòng khung giờ của một bác sĩ theo GIỜ BẮT ĐẦU (giờ kết thúc của dòng trước có thể trùng chữ). */
const slotRowAt = (page, doctor, startTime) =>
  slotRows(page)
    .filter({ hasText: doctor })
    .filter({ has: page.locator(".rail-time b", { hasText: startTime }) });

test.describe("HT-US-07 Nhân viên xem lịch hẹn theo ngày", () => {
  test("[HT-AC-07.1] [HT-BR-11] mặc định hôm nay: thấy lịch của mọi bệnh nhân kèm tên, SĐT, bác sĩ, phòng, hình thức, trạng thái", async ({ page }) => {
    const today = await dbToday();
    await loginAs(page, ACCOUNTS.mai.email);

    await expect(page.locator("#staffDate")).toHaveValue(today);
    await expect(page.locator("#staffAppointments .rail-day")).toHaveText([`Hôm nay · ${viDay(today)}`]);
    await expect(apptRows(page)).toHaveCount(2);

    const an = railRow(page, "staffAppointments", "Nguyễn Minh An · BS. Phạm Mạnh Hùng");
    await expect(an).toContainText("08:30");
    await expect(an).toContainText("0901 000 001");
    await expect(an).toContainText("Phòng A-201 · Khám trực tiếp");
    await expect(an).toContainText("Chờ xác nhận");

    const linh = railRow(page, "staffAppointments", "Trần Hà Linh · BS. Hoàng Anh Tuấn");
    await expect(linh).toContainText("15:00");
    await expect(linh).toContainText("0901 000 002");
    await expect(linh).toContainText("Phòng A-204 · Tư vấn online");
    await expect(linh).toContainText("Đã xác nhận");
  });

  test("[HT-AC-07.1] [HT-BR-11] đổi ngày ⇒ chỉ thấy lịch của ngày đó; ngày không có lịch ⇒ hiện thông báo rỗng", async ({ page }) => {
    const tomorrow = await dbDate(1);
    const plus2 = await dbDate(2);
    // Tiền điều kiện: Nam có lịch ngày mai với BS. Nguyễn Thu Mai (slot 5).
    await sql("update slots set status = 'booked' where id = 5");
    await sql("insert into appointments (patient_id, slot_id, status, type) values (5, 5, 'booked', 'in_person')");
    await loginAs(page, ACCOUNTS.mai.email);

    await page.locator("#staffDate").fill(tomorrow);
    await expect(page.locator("#staffAppointments .rail-day")).toHaveText([`Ngày mai · ${viDay(tomorrow)}`]);
    await expect(apptRows(page)).toHaveCount(1);
    await expect(apptRows(page)).toContainText("Đỗ Hoàng Nam · BS. Nguyễn Thu Mai");
    await expect(apptRows(page)).toContainText("0901 000 005");
    await expect(page.locator("#staffAppointments")).not.toContainText("Nguyễn Minh An");

    await page.locator("#staffDate").fill(plus2);
    await expect(page.getByText("Không có lịch hẹn nào trong ngày đã chọn.")).toBeVisible();
    await expect(apptRows(page)).toHaveCount(0);
  });

  test("[HT-AC-07.2] [HT-BR-11] bỏ ngày ⇒ mọi lịch mới nhất trước: ngày mai trước hôm nay, trong cùng ngày giờ muộn trước (như API)", async ({ page, request }) => {
    // HT-GAP-24 (đã sửa 2026-12-16, quyết định của Human: "mới nhất trước" là đúng): trước đây giao diện
    // sắp lại giờ TĂNG dần trong cùng một ngày, ngược thứ tự API. Nay danh sách lịch hẹn dùng renderRail order "desc".
    const [today, tomorrow] = [await dbToday(), await dbDate(1)];
    // Tiền điều kiện: ngoài 2 lịch hôm nay của seed (08:30 An, 15:00 Linh), Nam có lịch 10:30 ngày mai.
    await sql("update slots set status = 'booked' where id = 5");
    await sql("insert into appointments (patient_id, slot_id, status, type) values (5, 5, 'booked', 'in_person')");

    // API (staff, không lọc ngày): mới nhất trước — ngày mai 10:30, rồi hôm nay 15:00, 08:30.
    const res = await request.get("/api/appointments", { headers: { "X-Demo-User-Id": "2" } });
    expect(res.ok()).toBe(true);
    const { data } = await res.json();
    expect(data.map((a) => `${a.date} ${a.startTime}`)).toEqual([
      `${tomorrow} 10:30`,
      `${today} 15:00`,
      `${today} 08:30`,
    ]);

    await loginAs(page, ACCOUNTS.mai.email);
    await page.locator("#staffDate").fill("");

    await expect(page.locator("#staffAppointments .rail-day")).toHaveText([
      `Ngày mai · ${viDay(tomorrow)}`,
      `Hôm nay · ${viDay(today)}`,
    ]);
    // Trong nhóm "Hôm nay": 15:00 TRƯỚC 08:30 — cùng thứ tự với API.
    await expect(page.locator("#staffAppointments .rail-row .rail-time b")).toHaveText(["10:30", "15:00", "08:30"]);
    await expect(apptRows(page).nth(1)).toContainText("Trần Hà Linh");
    await expect(apptRows(page).nth(2)).toContainText("Nguyễn Minh An");
  });
});

test.describe("HT-US-08 Xác nhận lịch", () => {
  test("[HT-AC-08.4] [HT-BR-10] lịch đã xác nhận không có nút Xác nhận; xác nhận lịch đang chờ ⇒ nút biến mất", async ({ page }) => {
    await loginAs(page, ACCOUNTS.mai.email);
    const linh = railRow(page, "staffAppointments", "Trần Hà Linh");
    const an = railRow(page, "staffAppointments", "Nguyễn Minh An");

    await expect(linh).toContainText("Đã xác nhận");
    await expect(linh.getByRole("button", { name: "Xác nhận" })).toHaveCount(0);
    await expect(linh.getByRole("button", { name: "Hủy", exact: true })).toHaveCount(1);
    await expect(an).toContainText("Chờ xác nhận");
    await expect(an.getByRole("button", { name: "Xác nhận" })).toHaveCount(1);

    await an.getByRole("button", { name: "Xác nhận" }).click();

    await expect(page.locator("#toast")).toHaveText("Đã xác nhận lịch hẹn");
    await expect(an).toContainText("Đã xác nhận");
    await expect(an.getByRole("button", { name: "Xác nhận" })).toHaveCount(0);
    await expect(an.getByRole("button", { name: "Hủy", exact: true })).toHaveCount(1);
  });
});

test.describe("HT-US-10 Lịch làm việc", () => {
  test("[HT-AC-10.1] [HT-BR-03] nhân viên thấy slot của mọi bác sĩ trong ngày, cả trống lẫn đã đặt", async ({ page }) => {
    const today = await dbToday();
    await loginAs(page, ACCOUNTS.mai.email);

    await expect(page.locator("#manageSlots .rail-day")).toHaveText([`Hôm nay · ${viDay(today)}`]);
    const rows = slotRows(page);
    await expect(rows).toHaveCount(7);
    await expect(rows.filter({ hasText: "Còn trống" })).toHaveCount(5);
    await expect(rows.filter({ hasText: "Đã đặt" })).toHaveCount(2);
    for (const name of [
      "BS. Phạm Mạnh Hùng",
      "BS. Nguyễn Thu Mai",
      "BS. Lê Minh Quân",
      "BS. Hoàng Anh Tuấn",
      "BS. Vũ Ngọc Hà",
      "BS. Đặng Quốc Bảo",
    ]) {
      await expect(rows.filter({ hasText: name }).first()).toBeVisible();
    }
    // Sắp theo giờ; slot trống có "Chặn giờ", slot đã đặt có "Mở lại".
    const first = rows.nth(0);
    await expect(first).toContainText("08:00");
    await expect(first).toContainText("Còn trống");
    await expect(first.getByRole("button", { name: "Chặn giờ" })).toBeVisible();
    const second = rows.nth(1);
    await expect(second).toContainText("08:30");
    await expect(second).toContainText("Đã đặt");
    await expect(second.getByRole("button", { name: "Mở lại" })).toBeVisible();
  });

  test("[HT-AC-10.1] [HT-BR-03] lọc theo ngày; bỏ ngày ⇒ thấy mọi slot từ hôm nay, không thấy slot quá khứ", async ({ page }) => {
    const [today, tomorrow, plus2] = [await dbToday(), await dbDate(1), await dbDate(2)];
    // Tiền điều kiện: một slot của hôm qua.
    await sql(
      "insert into slots (doctor_id, date, start_time, end_time, status) values (3, current_date - 1, '07:00', '07:30', 'available')",
    );
    await loginAs(page, ACCOUNTS.mai.email);

    await page.locator("#staffDate").fill(tomorrow);
    await expect(page.locator("#manageSlots .rail-day")).toHaveText([`Ngày mai · ${viDay(tomorrow)}`]);
    await expect(slotRows(page)).toHaveCount(4);
    await expect(page.locator("#availableSlotMetric")).toHaveText("4");

    await page.locator("#staffDate").fill("");
    await expect(page.locator("#manageSlots .rail-day")).toHaveText([
      `Hôm nay · ${viDay(today)}`,
      `Ngày mai · ${viDay(tomorrow)}`,
      `${viDay(plus2)}/${plus2.slice(0, 4)}`,
    ]);
    await expect(slotRows(page)).toHaveCount(12);
    await expect(page.locator("#manageSlots")).not.toContainText("Hôm qua");
    await expect(page.locator("#manageSlots")).not.toContainText("07:00");
  });

  test("[HT-BR-03] bệnh nhân không thấy khu vực lịch hẹn / lịch làm việc của nhân viên", async ({ page }) => {
    await loginAs(page, ACCOUNTS.an.email);

    await expect(page.locator("#staffView")).toBeHidden();
    await expect(page.getByRole("heading", { name: "Lịch làm việc" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Thêm khung giờ" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Xác nhận" })).toHaveCount(0);
  });
});

test.describe("HT-US-11 Thêm khung giờ", () => {
  test("[HT-AC-11.1] [HT-BR-14] điền bác sĩ, ngày, giờ rồi bấm \"Thêm khung giờ\" ⇒ dòng mới đúng giờ, còn trống, có trong DB", async ({ page }) => {
    const today = await dbToday();
    await loginAs(page, ACCOUNTS.mai.email);
    await expect(slotRows(page)).toHaveCount(7);
    await expect(page.locator("#availableSlotMetric")).toHaveText("5");

    const form = page.locator("#slotForm");
    await form.getByLabel("Bác sĩ").selectOption({ label: "BS. Nguyễn Thu Mai · Da liễu" });
    await form.getByLabel("Ngày").fill(today);
    await form.getByLabel("Bắt đầu").fill("11:00");
    await form.getByLabel("Kết thúc").fill("11:30");
    await form.getByRole("button", { name: "Thêm khung giờ" }).click();

    await expect(page.locator("#toast")).toHaveText("Đã thêm khung giờ");
    await expect(slotRows(page)).toHaveCount(8);
    // Sắp theo giờ: 08:00, 08:30, 09:30, 10:00, [11:00], 14:00, 15:00, 16:00.
    const added = slotRows(page).nth(4);
    await expect(added.locator(".rail-time")).toHaveText(/^\s*11:00\s*11:30\s*$/);
    await expect(added).toContainText("BS. Nguyễn Thu Mai");
    await expect(added).toContainText("Phòng B-105 · Da liễu");
    await expect(added).toContainText("Còn trống");
    await expect(added.getByRole("button", { name: "Chặn giờ" })).toBeVisible();
    await expect(page.locator("#availableSlotMetric")).toHaveText("6");

    const rows = await sql(
      `select to_char(date, 'YYYY-MM-DD') as date, to_char(start_time, 'HH24:MI') as start,
              to_char(end_time, 'HH24:MI') as "end", status
         from slots where doctor_id = 2 and start_time = '11:00'`,
    );
    expect(rows).toEqual([{ date: today, start: "11:00", end: "11:30", status: "available" }]);
  });
});

test.describe("HT-US-12 Chặn giờ / mở lại khung giờ", () => {
  test("[HT-AC-12.1] [HT-AC-12.3] [HT-BR-15] [HT-BR-16] bấm \"Chặn giờ\" ⇒ slot đã đặt (không có lịch hẹn); bấm \"Mở lại\" ⇒ slot còn trống lại", async ({ page }) => {
    await loginAs(page, ACCOUNTS.mai.email);
    const metric = page.locator("#availableSlotMetric");
    // Slot 1: BS. Phạm Mạnh Hùng, 08:00–08:30 hôm nay, còn trống.
    const row = slotRowAt(page, "BS. Phạm Mạnh Hùng", "08:00");
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Còn trống");
    await expect(metric).toHaveText("5");

    // Chặn giờ.
    await row.getByRole("button", { name: "Chặn giờ" }).click();
    await expect(page.locator("#toast")).toHaveText("Đã chặn khung giờ");
    await expect(row).toContainText("Đã đặt");
    await expect(row).not.toContainText("Còn trống");
    await expect(row.getByRole("button", { name: "Mở lại" })).toBeVisible();
    await expect(row.getByRole("button", { name: "Chặn giờ" })).toHaveCount(0);
    await expect(metric).toHaveText("4");
    expect(await sql("select status from slots where id = 1")).toEqual([{ status: "booked" }]);
    expect(await sql("select count(*)::int as n from appointments where slot_id = 1")).toEqual([{ n: 0 }]);

    // Mở lại.
    await row.getByRole("button", { name: "Mở lại" }).click();
    await expect(page.locator("#toast")).toHaveText("Đã mở lại khung giờ");
    await expect(row).toContainText("Còn trống");
    await expect(row).not.toContainText("Đã đặt");
    await expect(row.getByRole("button", { name: "Chặn giờ" })).toBeVisible();
    await expect(row.getByRole("button", { name: "Mở lại" })).toHaveCount(0);
    await expect(metric).toHaveText("5");
    expect(await sql("select status from slots where id = 1")).toEqual([{ status: "available" }]);
    expect(await sql("select count(*)::int as n from appointments where slot_id = 1")).toEqual([{ n: 0 }]);
  });

  test("[HT-AC-12.2] [HT-BR-15] bấm \"Mở lại\" ở slot đang có lịch hẹn ⇒ báo \"Không thể mở lại khung giờ đang có lịch hẹn\", slot vẫn đã đặt", async ({ page }) => {
    await loginAs(page, ACCOUNTS.mai.email);
    // Slot 2: BS. Phạm Mạnh Hùng, 08:30–09:00 hôm nay, đang giữ lịch 1 (chờ xác nhận) của An.
    const row = slotRowAt(page, "BS. Phạm Mạnh Hùng", "08:30");
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Đã đặt");

    await row.getByRole("button", { name: "Mở lại" }).click();

    await expect(page.locator("#toast")).toHaveText("Không thể mở lại khung giờ đang có lịch hẹn");
    await expect(row).toContainText("Đã đặt");
    await expect(row.getByRole("button", { name: "Mở lại" })).toBeVisible();
    await expect(page.locator("#availableSlotMetric")).toHaveText("5");
    expect(await sql("select status from slots where id = 2")).toEqual([{ status: "booked" }]);
    expect(await sql("select status from appointments where id = 1")).toEqual([{ status: "booked" }]);
  });
});

test.describe("HT-US-13 Chỉ số tổng quan (nhân viên)", () => {
  test("[HT-AC-13.2] tổng quan nhân viên: lịch trong ngày tính cả lịch đã hủy, giờ trống trong ngày, số bác sĩ", async ({ page }) => {
    await loginAs(page, ACCOUNTS.mai.email);
    await expect(page.locator("#staffAppointmentMetric")).toHaveText("2");
    await expect(page.locator("#availableSlotMetric")).toHaveText("5");
    await expect(page.locator("#staffDoctorMetric")).toHaveText("6");

    // Nhân viên hủy lịch của An ⇒ slot trống lại (+1) nhưng lịch đã hủy VẪN được đếm.
    const an = railRow(page, "staffAppointments", "Nguyễn Minh An");
    await an.getByRole("button", { name: "Hủy", exact: true }).click();
    await expect(page.locator("#toast")).toHaveText("Đã hủy lịch hẹn");
    await expect(an).toContainText("Đã hủy");
    await expect(an.getByRole("button")).toHaveCount(0);
    await expect(page.locator("#availableSlotMetric")).toHaveText("6");
    await expect(page.locator("#staffAppointmentMetric")).toHaveText("2");
    await expect(page.locator("#staffDoctorMetric")).toHaveText("6");

    // Đổi ngày ⇒ chỉ số theo ngày đã chọn.
    await page.locator("#staffDate").fill(await dbDate(1));
    await expect(page.locator("#availableSlotMetric")).toHaveText("4");
    await expect(page.locator("#staffAppointmentMetric")).toHaveText("0");
    await expect(page.locator("#staffDoctorMetric")).toHaveText("6");
  });
});

// HT-US-02 / 03 / 04 / 05 / 06 / 13 — màn hình bệnh nhân.
const {
  test,
  expect,
  ACCOUNTS,
  sql,
  dbDate,
  dbToday,
  viDay,
  loginAs,
  doctorCard,
  railRow,
} = require("./fixtures");

/** Các dòng khung giờ có nút "Giữ chỗ" trong cột "Khung giờ trống". */
const bookableRows = (page) =>
  page
    .locator("#slotList")
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: "Giữ chỗ" }) });

/** Các dòng lịch hẹn trong "Lịch của tôi" (bỏ vạch "Bây giờ"). */
const myRows = (page) => railRow(page, "myAppointments", "BS.");

test.describe("HT-US-02 Tìm bác sĩ", () => {
  test("[HT-AC-02.4] [HT-BR-13] tìm tên không khớp bác sĩ nào ⇒ hiện \"Không có bác sĩ nào khớp bộ lọc hiện tại.\"", async ({ page }) => {
    await loginAs(page, ACCOUNTS.an.email);
    await expect(page.locator("#doctorList").getByRole("article")).toHaveCount(6);

    await page.getByLabel("Tên bác sĩ").fill("Không có ai tên này");
    await page.getByRole("button", { name: "Tìm", exact: true }).click();

    await expect(page.getByText("Không có bác sĩ nào khớp bộ lọc hiện tại.")).toBeVisible();
    await expect(page.locator("#doctorList").getByRole("article")).toHaveCount(0);
    await expect(page.locator("#doctorMetric")).toHaveText("0");
    await expect(page.locator("#patientSlotMetric")).toHaveText("0");
  });
});

test.describe("HT-US-03 Xem khung giờ trống", () => {
  test("[HT-AC-03.1] [HT-BR-12] bấm \"Xem giờ\" ⇒ thấy slot còn trống sắp theo ngày, giờ, mỗi slot có nút \"Giữ chỗ\"", async ({ page }) => {
    const today = await dbToday();
    const tomorrow = await dbDate(1);
    await loginAs(page, ACCOUNTS.an.email);
    await expect(page.getByLabel("Ngày khám")).toHaveValue(today);

    await doctorCard(page, "BS. Phạm Mạnh Hùng").getByRole("button", { name: "Xem giờ" }).click();

    await expect(page.locator("#slotHint")).toHaveText("BS. Phạm Mạnh Hùng · Tim mạch · Phòng A-201");
    // Ngày mặc định = hôm nay: chỉ slot 08:00–08:30 còn trống; slot 08:30–09:00 đã có lịch ⇒ không hiện.
    await expect(bookableRows(page)).toHaveCount(1);
    await expect(bookableRows(page).first()).toContainText("08:00");
    await expect(page.locator("#slotList")).not.toContainText(/08:30\s*09:00/);

    // Bỏ chọn ngày ⇒ mọi slot trống từ hôm nay, nhóm theo ngày, sắp theo giờ.
    await page.getByLabel("Ngày khám").fill("");
    await expect(page.locator("#slotList .rail-day")).toHaveText([
      `Hôm nay · ${viDay(today)}`,
      `Ngày mai · ${viDay(tomorrow)}`,
    ]);
    await expect(bookableRows(page)).toHaveCount(2);
    await expect(bookableRows(page).nth(0)).toContainText("08:00");
    await expect(bookableRows(page).nth(1)).toContainText("09:00");
    await expect(page.locator("#slotList")).not.toContainText(/08:30\s*09:00/);
  });

  test("[HT-AC-03.3] [HT-BR-12] bác sĩ hết giờ trống (vừa đặt slot cuối) ⇒ hiện \"Bác sĩ này không còn giờ trống cho lựa chọn hiện tại.\"", async ({ page }) => {
    await loginAs(page, ACCOUNTS.an.email);
    await page.getByLabel("Ngày khám").fill("");
    await doctorCard(page, "BS. Lê Minh Quân").getByRole("button", { name: "Xem giờ" }).click();
    await expect(bookableRows(page)).toHaveCount(1);

    await bookableRows(page).first().getByRole("button", { name: "Giữ chỗ" }).click();

    await expect(page.getByText("Bác sĩ này không còn giờ trống cho lựa chọn hiện tại.")).toBeVisible();
    await expect(bookableRows(page)).toHaveCount(0);
    await expect(doctorCard(page, "BS. Lê Minh Quân").getByText("giờ trống")).toHaveText("0giờ trống");
  });

  test("[HT-AC-03.3] [HT-BR-12] ngày đã chọn bác sĩ không có slot trống ⇒ hiện thông báo không còn giờ trống", async ({ page }) => {
    const tomorrow = await dbDate(1);
    await loginAs(page, ACCOUNTS.an.email);

    await page.getByLabel("Ngày khám").fill(tomorrow);
    await doctorCard(page, "BS. Lê Minh Quân").getByRole("button", { name: "Xem giờ" }).click();

    await expect(page.locator("#slotHint")).toHaveText("BS. Lê Minh Quân · Nhi khoa · Phòng C-302");
    await expect(page.getByText("Bác sĩ này không còn giờ trống cho lựa chọn hiện tại.")).toBeVisible();
    await expect(bookableRows(page)).toHaveCount(0);
  });

  test("[HT-AC-03.4] slot hôm nay nhóm dưới \"Hôm nay · …\", vạch \"Bây giờ\" chen đúng vị trí giờ hiện tại", async ({ page }) => {
    const today = await dbToday();
    // Tiền điều kiện: bác sĩ Hùng có 2 slot trống hôm nay (08:00 có sẵn + 16:00 thêm vào).
    await sql(
      "insert into slots (doctor_id, date, start_time, end_time, status) values (1, current_date, '16:00', '16:30', 'available')",
    );
    // Cố định đồng hồ trình duyệt vào giữa ngày của DB (timezone UTC) ⇒ vị trí vạch xác định được.
    await page.clock.setFixedTime(new Date(`${today}T12:00:00Z`));
    await loginAs(page, ACCOUNTS.an.email);

    const card = doctorCard(page, "BS. Phạm Mạnh Hùng").getByRole("button", { name: "Xem giờ" });
    const items = page.locator("#slotList").getByRole("listitem");
    await card.click();

    await expect(page.locator("#slotList .rail-day")).toHaveText([`Hôm nay · ${viDay(today)}`]);
    await expect(items).toHaveText([/08:00\s*08:30/, "Bây giờ 12:00", /16:00\s*16:30/]);

    // Trước mọi slot ⇒ vạch đứng đầu.
    await page.clock.setFixedTime(new Date(`${today}T07:15:00Z`));
    await card.click();
    await expect(items).toHaveText(["Bây giờ 07:15", /08:00\s*08:30/, /16:00\s*16:30/]);

    // Sau mọi slot ⇒ vạch đứng cuối.
    await page.clock.setFixedTime(new Date(`${today}T17:45:00Z`));
    await card.click();
    await expect(items).toHaveText([/08:00\s*08:30/, /16:00\s*16:30/, "Bây giờ 17:45"]);
  });
});

test.describe("HT-US-04 Đặt lịch", () => {
  test("[HT-AC-04.1] [HT-BR-05] [HT-BR-06] giữ chỗ online 2 bước ⇒ xác nhận đặt lịch và làm mới các danh sách", async ({ page }) => {
    const tomorrow = await dbDate(1);
    await loginAs(page, ACCOUNTS.an.email);
    await expect(page.locator("#myAppointmentMetric")).toHaveText("1");
    await expect(page.locator("#patientSlotMetric")).toHaveText("10");

    await page.getByLabel("Ngày khám").fill(tomorrow);
    await page.getByLabel("Hình thức khám").selectOption({ label: "Tư vấn online" });
    await doctorCard(page, "BS. Phạm Mạnh Hùng").getByRole("button", { name: "Xem giờ" }).click();
    await bookableRows(page).filter({ hasText: "09:00" }).getByRole("button", { name: "Giữ chỗ" }).click();

    await expect(page.locator("#toast")).toContainText("Đã giữ chỗ trong 5 phút");
    await expect(page.locator("#myReservationPanel")).toBeVisible();
    await page.locator("#confirmReservationBtn").click();
    await expect(page.locator("#toast")).toContainText("Đã xác nhận đặt lịch thành công");

    // Danh sách khung giờ làm mới: slot vừa đặt biến mất.
    await expect(page.getByText("Bác sĩ này không còn giờ trống cho lựa chọn hiện tại.")).toBeVisible();
    // "Lịch của tôi" có lịch mới, đúng giờ, hình thức online, đang chờ xác nhận.
    const booked = railRow(page, "myAppointments", "Tư vấn online");
    await expect(booked).toHaveCount(1);
    await expect(booked).toContainText("09:00");
    await expect(booked).toContainText("BS. Phạm Mạnh Hùng");
    await expect(booked).toContainText("Chờ xác nhận");
    // Chỉ số và thẻ bác sĩ làm mới.
    await expect(page.locator("#myAppointmentMetric")).toHaveText("2");
    await expect(page.locator("#patientSlotMetric")).toHaveText("9");
    await expect(doctorCard(page, "BS. Phạm Mạnh Hùng").getByText("giờ trống")).toHaveText("1giờ trống");
  });
});

test.describe("HT-US-05 Lịch của tôi", () => {
  test("[HT-AC-05.1] [HT-BR-11] \"Lịch của tôi\" hiện lịch của mình, mới nhất trước, đủ bác sĩ, chuyên khoa, phòng, hình thức, nhãn trạng thái", async ({ page }) => {
    const [today, tomorrow, plus2] = [await dbToday(), await dbDate(1), await dbDate(2)];
    // Tiền điều kiện: An có 3 lịch ở 3 trạng thái, 3 ngày khác nhau; Linh có lịch riêng (seed).
    await sql("update slots set status = 'booked' where id = 3");
    await sql(
      `insert into appointments (patient_id, slot_id, status, type) values
         (1, 3, 'confirmed', 'online'),
         (1, 12, 'cancelled', 'in_person')`,
    );
    await loginAs(page, ACCOUNTS.an.email);

    await expect(page.locator("#myAppointments .rail-day")).toHaveText([
      `${viDay(plus2)}/${plus2.slice(0, 4)}`,
      `Ngày mai · ${viDay(tomorrow)}`,
      `Hôm nay · ${viDay(today)}`,
    ]);
    const rows = myRows(page);
    await expect(rows).toHaveCount(3);

    await expect(rows.nth(0)).toContainText("BS. Đặng Quốc Bảo");
    await expect(rows.nth(0)).toContainText("Cơ xương khớp · Phòng C-118 · Khám trực tiếp");
    await expect(rows.nth(0)).toContainText("Đã hủy");
    await expect(rows.nth(0).getByRole("button", { name: "Hủy", exact: true })).toHaveCount(0);

    await expect(rows.nth(1)).toContainText("BS. Phạm Mạnh Hùng");
    await expect(rows.nth(1)).toContainText("Tim mạch · Phòng A-201 · Tư vấn online");
    await expect(rows.nth(1)).toContainText("Đã xác nhận");

    await expect(rows.nth(2)).toContainText("BS. Phạm Mạnh Hùng");
    await expect(rows.nth(2)).toContainText("Tim mạch · Phòng A-201 · Khám trực tiếp");
    await expect(rows.nth(2)).toContainText("Chờ xác nhận");

    // Lịch của Linh (BS. Hoàng Anh Tuấn) không lọt vào danh sách của An.
    await expect(page.locator("#myAppointments")).not.toContainText("BS. Hoàng Anh Tuấn");
  });

  test("[HT-AC-05.1] [HT-BR-11] hai lịch cùng một ngày ⇒ giờ muộn trước như API (mới nhất trước), vạch Bây giờ đứng đúng chỗ", async ({ page, request }) => {
    // HT-GAP-24 (đã sửa 2026-12-16, quyết định của Human: "mới nhất trước" là đúng): trước đây giao diện
    // sắp lại giờ TĂNG dần trong cùng một ngày, ngược thứ tự API. Nay danh sách lịch hẹn dùng renderRail order "desc".
    const today = await dbToday();
    // Tiền điều kiện: ngoài lịch 08:30 hôm nay của seed (slot 2), An có thêm lịch 08:00 hôm nay (slot 1).
    await sql("update slots set status = 'booked' where id = 1");
    await sql("insert into appointments (patient_id, slot_id, status, type) values (1, 1, 'confirmed', 'online')");

    // API: mới nhất trước — 08:30 rồi 08:00.
    const res = await request.get("/api/my-appointments", { headers: { "X-Demo-User-Id": "1" } });
    expect(res.ok()).toBe(true);
    const { data } = await res.json();
    expect(data.map((a) => `${a.date} ${a.startTime}`)).toEqual([`${today} 08:30`, `${today} 08:00`]);

    // Cố định đồng hồ trình duyệt 08:15 (UTC = giờ DB) ⇒ vạch "Bây giờ" phải nằm GIỮA 08:30 (sắp tới) và 08:00 (đã qua).
    await page.clock.setFixedTime(new Date(`${today}T08:15:00Z`));
    await loginAs(page, ACCOUNTS.an.email);

    await expect(page.locator("#myAppointments .rail-day")).toHaveText([`Hôm nay · ${viDay(today)}`]);
    // Giao diện: 08:30 TRƯỚC 08:00 — cùng thứ tự với API.
    await expect(page.locator("#myAppointments .rail-row .rail-time b")).toHaveText(["08:30", "08:00"]);
    await expect(page.locator("#myAppointments .rail > li")).toHaveText([/08:30/, "Bây giờ 08:15", /08:00/]);
    await expect(myRows(page).nth(0)).toContainText("Khám trực tiếp");
    await expect(myRows(page).nth(0)).toContainText("Chờ xác nhận");
    await expect(myRows(page).nth(1)).toContainText("Tư vấn online");
    await expect(myRows(page).nth(1)).toContainText("Đã xác nhận");
  });

  test("[HT-AC-05.2] [HT-BR-11] bệnh nhân chưa có lịch ⇒ hiện \"Bạn chưa có lịch hẹn nào. Chọn một bác sĩ để bắt đầu.\"", async ({ page }) => {
    await loginAs(page, ACCOUNTS.nhi.email);

    await expect(page.getByText("Bạn chưa có lịch hẹn nào. Chọn một bác sĩ để bắt đầu.")).toBeVisible();
    await expect(myRows(page)).toHaveCount(0);
    await expect(page.locator("#myAppointmentMetric")).toHaveText("0");
  });

  test("[HT-AC-05.3] chỉ số \"Lịch của tôi\" không tính lịch đã hủy", async ({ page }) => {
    await loginAs(page, ACCOUNTS.an.email);
    await expect(page.locator("#myAppointmentMetric")).toHaveText("1");

    // Đặt thêm 1 lịch ⇒ 2.
    await doctorCard(page, "BS. Vũ Ngọc Hà").getByRole("button", { name: "Xem giờ" }).click();
    await bookableRows(page).first().getByRole("button", { name: "Giữ chỗ" }).click();
    await expect(page.locator("#myAppointmentMetric")).toHaveText("2");

    // Hủy lịch cũ ⇒ danh sách vẫn còn 2 dòng nhưng chỉ số còn 1.
    await railRow(page, "myAppointments", "BS. Phạm Mạnh Hùng").getByRole("button", { name: "Hủy", exact: true }).click();
    await expect(railRow(page, "myAppointments", "BS. Phạm Mạnh Hùng")).toContainText("Đã hủy");
    await expect(myRows(page)).toHaveCount(2);
    await expect(page.locator("#myAppointmentMetric")).toHaveText("1");
  });
});

test.describe("HT-US-06 Hủy lịch của tôi", () => {
  test("[HT-AC-06.5] [HT-BR-09] hủy lịch ⇒ nhãn \"Đã hủy\", lịch đó không còn nút Hủy", async ({ page }) => {
    await loginAs(page, ACCOUNTS.an.email);
    const row = railRow(page, "myAppointments", "BS. Phạm Mạnh Hùng");
    await expect(row).toContainText("Chờ xác nhận");
    await expect(row.getByRole("button", { name: "Hủy", exact: true })).toHaveCount(1);

    await row.getByRole("button", { name: "Hủy", exact: true }).click();

    await expect(page.locator("#toast")).toHaveText("Đã hủy lịch hẹn");
    await expect(row).toContainText("Đã hủy");
    await expect(row.getByRole("button", { name: "Hủy", exact: true })).toHaveCount(0);
    // Slot được trả lại: thẻ bác sĩ Hùng tăng từ 2 lên 3 giờ trống.
    await expect(doctorCard(page, "BS. Phạm Mạnh Hùng").getByText("giờ trống")).toHaveText("3giờ trống");
  });

  test("[HT-AC-06.6] [HT-BR-09] [CHARACTERIZATION] bệnh nhân vẫn thấy nút Hủy và hủy được lịch đã xác nhận", async ({ page }) => {
    // HT-GAP-19: chưa rõ bệnh nhân có được hủy lịch ĐÃ XÁC NHẬN không — khóa hành vi hiện tại (được hủy).
    await sql("update appointments set status = 'confirmed' where id = 1");
    await loginAs(page, ACCOUNTS.an.email);
    const row = railRow(page, "myAppointments", "BS. Phạm Mạnh Hùng");
    await expect(row).toContainText("Đã xác nhận");

    await row.getByRole("button", { name: "Hủy", exact: true }).click();

    await expect(page.locator("#toast")).toHaveText("Đã hủy lịch hẹn");
    await expect(row).toContainText("Đã hủy");
    await expect(row.getByRole("button", { name: "Hủy", exact: true })).toHaveCount(0);
  });
});

test.describe("HT-US-13 Chỉ số tổng quan (bệnh nhân)", () => {
  test("[HT-AC-13.1] tổng quan bệnh nhân: số bác sĩ và giờ trống theo bộ lọc, số lịch của tôi không tính lịch đã hủy", async ({ page }) => {
    // Tiền điều kiện: An có thêm 1 lịch ĐÃ HỦY (ngoài lịch đang chờ của seed).
    await sql("insert into appointments (patient_id, slot_id, status, type) values (1, 12, 'cancelled', 'in_person')");
    await loginAs(page, ACCOUNTS.an.email);

    await expect(myRows(page)).toHaveCount(2);
    await expect(page.locator("#doctorMetric")).toHaveText("6");
    await expect(page.locator("#myAppointmentMetric")).toHaveText("1");
    await expect(page.locator("#patientSlotMetric")).toHaveText("10");

    await page.getByLabel("Chuyên khoa", { exact: true }).selectOption({ label: "Tim mạch" });
    await expect(page.locator("#doctorList").getByRole("article")).toHaveCount(2);
    await expect(page.locator("#doctorMetric")).toHaveText("2");
    await expect(page.locator("#patientSlotMetric")).toHaveText("3");
    await expect(page.locator("#myAppointmentMetric")).toHaveText("1");

    await page.getByLabel("Tên bác sĩ").fill("hùng");
    await page.getByLabel("Tên bác sĩ").press("Enter");
    await expect(page.locator("#doctorList").getByRole("article")).toHaveCount(1);
    await expect(page.locator("#doctorMetric")).toHaveText("1");
    await expect(page.locator("#patientSlotMetric")).toHaveText("2");
  });
});

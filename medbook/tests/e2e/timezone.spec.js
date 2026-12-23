// HT-GAP-23 — múi giờ người dùng: "hôm nay" của giao diện là ngày THEO GIỜ MÁY NGƯỜI DÙNG.
//
// Mọi spec khác chạy timezoneId "UTC" (trùng DB) nên không phân biệt được "ngày theo giờ máy"
// với "ngày UTC" (vd. new Date().toISOString().slice(0, 10)). Ở đây trình duyệt chạy giờ Việt Nam
// (UTC+7) và đồng hồ cố định lúc 00:30 giờ VN = 17:30 UTC NGÀY HÔM TRƯỚC: ô ngày mặc định phải là
// ngày theo giờ VN. Chỉ kiểm giá trị ô ngày — không phụ thuộc dữ liệu slot / lịch hẹn của DB.
const { test, expect, ACCOUNTS, loginAs } = require("./fixtures");

// 2026-12-31T17:30:00Z = 00:30 ngày 01/01/2027 giờ Việt Nam (qua cả ranh giới năm).
const NOW_UTC = new Date("2026-12-31T17:30:00Z");
const VN_TODAY = "2027-01-01";
const UTC_TODAY = "2026-12-31";

test.describe("HT-GAP-23 Ô ngày mặc định theo giờ máy người dùng (Asia/Ho_Chi_Minh)", () => {
  test.use({ timezoneId: "Asia/Ho_Chi_Minh" });

  test("[HT-AC-07.1] nhân viên lúc 00:30 giờ VN ⇒ ô ngày lịch hẹn và ô ngày \"Thêm khung giờ\" mặc định là ngày theo giờ VN, không phải ngày UTC", async ({ page }) => {
    // HT-GAP-23: ngày UTC lúc này vẫn là hôm trước — giao diện phải lấy ngày theo giờ máy (api.js today()).
    await page.clock.setFixedTime(NOW_UTC);
    await loginAs(page, ACCOUNTS.mai.email);

    await expect(page.locator("#staffDate")).toHaveValue(VN_TODAY);
    await expect(page.locator("#slotForm").getByLabel("Ngày")).toHaveValue(VN_TODAY);
    await expect(page.locator("#staffDate")).not.toHaveValue(UTC_TODAY);
  });

  test("[HT-AC-03.1] bệnh nhân lúc 00:30 giờ VN ⇒ ô \"Ngày khám\" mặc định là ngày theo giờ VN, không phải ngày UTC", async ({ page }) => {
    // HT-GAP-23: như trên, ở màn hình bệnh nhân.
    await page.clock.setFixedTime(NOW_UTC);
    await loginAs(page, ACCOUNTS.an.email);

    await expect(page.getByLabel("Ngày khám")).toHaveValue(VN_TODAY);
    await expect(page.getByLabel("Ngày khám")).not.toHaveValue(UTC_TODAY);
  });
});

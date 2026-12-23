// HT-US-01 — Đăng nhập và giữ phiên (hành vi giao diện).
const { test, expect, ACCOUNTS, PASSWORD, loginAs } = require("./fixtures");

test.describe("HT-US-01 Đăng nhập và giữ phiên", () => {
  test("[HT-AC-01.1] [HT-BR-01] nhập email + mật khẩu đúng ⇒ vào ứng dụng, hiện \"Xin chào <tên>\"", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();

    await page.getByLabel("Email").fill(ACCOUNTS.an.email);
    await page.getByLabel("Mật khẩu").fill(PASSWORD);
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();

    await expect(page.locator("#toast")).toHaveText(`Xin chào ${ACCOUNTS.an.name}`);
    await expect(page.locator("#loginScreen")).toBeHidden();
    await expect(page.locator("#currentName")).toHaveText(ACCOUNTS.an.name);
    await expect(page.locator("#currentUser")).toHaveText(ACCOUNTS.an.email);
    await expect(page.locator("#roleBadge")).toHaveText("Bệnh nhân");
    await expect(page.getByRole("heading", { name: "Đặt lịch khám" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Lịch của tôi" })).toBeVisible();
  });

  test("[HT-AC-01.1] [HT-BR-01] chọn nhanh tài khoản có sẵn ⇒ tự điền email, đăng nhập vào màn hình nhân viên", async ({ page }) => {
    await page.goto("/");

    await page
      .getByLabel("Tài khoản có sẵn")
      .selectOption({ label: `${ACCOUNTS.mai.name} - ${ACCOUNTS.mai.email}` });
    await expect(page.getByLabel("Email")).toHaveValue(ACCOUNTS.mai.email);
    await expect(page.getByLabel("Mật khẩu")).toHaveValue(PASSWORD);
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();

    await expect(page.locator("#toast")).toHaveText(`Xin chào ${ACCOUNTS.mai.name}`);
    await expect(page.locator("#roleBadge")).toHaveText("Nhân viên");
    await expect(page.getByRole("heading", { name: "Điều phối trong ngày" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Lịch làm việc" })).toBeVisible();
  });

  test("[HT-AC-01.6] [HT-BR-02] đã đăng nhập, tải lại trang ⇒ vào thẳng ứng dụng, không qua màn hình đăng nhập", async ({ page }) => {
    await loginAs(page, ACCOUNTS.an.email);
    expect(await page.evaluate(() => localStorage.getItem("medbookUserId"))).toBe("1");

    await page.reload();

    await expect(page.locator("#currentName")).toHaveText(ACCOUNTS.an.name);
    await expect(page.locator("#apiStatus")).toHaveText("Đã kết nối");
    await expect(page.locator("#loginScreen")).toBeHidden();
    await expect(page.getByRole("button", { name: "Đăng nhập", exact: true })).toBeHidden();
    await expect(page.locator("#myAppointmentMetric")).toHaveText("1");
  });

  test("[HT-AC-01.6] [HT-BR-02] mã người dùng đã lưu không còn hợp lệ ⇒ về màn hình đăng nhập và xóa mã đã lưu", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.setItem("medbookUserId", "999"));

    await page.reload();

    await expect(page.getByRole("button", { name: "Đăng nhập", exact: true })).toBeVisible();
    await expect(page.locator("#appShell")).toBeHidden();
    await expect.poll(() => page.evaluate(() => localStorage.getItem("medbookUserId"))).toBeNull();
  });

  test("[HT-AC-01.7] bấm \"Đăng xuất\" ⇒ xóa mã người dùng đã lưu, về màn hình đăng nhập (tải lại vẫn ở đó)", async ({ page }) => {
    await loginAs(page, ACCOUNTS.an.email);

    await page.getByRole("button", { name: "Đăng xuất" }).click();

    await expect(page.getByRole("button", { name: "Đăng nhập", exact: true })).toBeVisible();
    await expect(page.locator("#appShell")).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem("medbookUserId"))).toBeNull();

    await page.reload();
    await expect(page.getByLabel("Tài khoản có sẵn")).toContainText(ACCOUNTS.an.email);
    await expect(page.getByRole("button", { name: "Đăng nhập", exact: true })).toBeVisible();
    await expect(page.locator("#appShell")).toBeHidden();
  });
});

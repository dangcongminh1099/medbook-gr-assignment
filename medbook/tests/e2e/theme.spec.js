// HT-US-14 — Giao diện sáng / tối.
const { test, expect, ACCOUNTS, loginAs } = require("./fixtures");

// Máy người dùng đặt chế độ tối — ứng dụng vẫn phải mở ở giao diện sáng (HT-AC-14.1).
test.use({ colorScheme: "dark" });

const LIGHT_BG = "rgb(238, 241, 245)"; // --bg sáng  (#eef1f5)
const DARK_BG = "rgb(8, 13, 19)"; //     --bg tối   (#080d13)

test.describe("HT-US-14 Giao diện sáng / tối", () => {
  test("[HT-AC-14.1] lần đầu vào là giao diện sáng dù máy đặt chế độ tối", async ({ page }) => {
    await page.goto("/");
    expect(await page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches)).toBe(true);

    await expect(page.locator("body")).toHaveCSS("background-color", LIGHT_BG);
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", "dark");

    await loginAs(page, ACCOUNTS.an.email, { goto: false });
    await expect(page.locator("body")).toHaveCSS("background-color", LIGHT_BG);
    const toggle = page.getByRole("button", { name: "Giao diện tối" });
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(await page.evaluate(() => localStorage.getItem("medbookTheme"))).toBeNull();
  });

  test("[HT-AC-14.2] bấm \"Giao diện tối\" ⇒ chuyển tối, lưu trong trình duyệt, nhãn nút đổi; tải lại vẫn tối", async ({ page }) => {
    await loginAs(page, ACCOUNTS.an.email);

    await page.getByRole("button", { name: "Giao diện tối" }).click();

    const toggle = page.getByRole("button", { name: "Giao diện sáng" });
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("body")).toHaveCSS("background-color", DARK_BG);
    expect(await page.evaluate(() => localStorage.getItem("medbookTheme"))).toBe("dark");

    await page.reload();
    await expect(page.locator("#apiStatus")).toHaveText("Đã kết nối");
    await expect(page.locator("body")).toHaveCSS("background-color", DARK_BG);
    await expect(page.getByRole("button", { name: "Giao diện sáng" })).toHaveAttribute("aria-pressed", "true");
  });

  test("[HT-AC-14.2] bấm lần nữa ⇒ trở lại giao diện sáng và lưu lựa chọn sáng", async ({ page }) => {
    await loginAs(page, ACCOUNTS.mai.email);

    await page.getByRole("button", { name: "Giao diện tối" }).click();
    await expect(page.locator("body")).toHaveCSS("background-color", DARK_BG);
    await page.getByRole("button", { name: "Giao diện sáng" }).click();

    await expect(page.getByRole("button", { name: "Giao diện tối" })).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("body")).toHaveCSS("background-color", LIGHT_BG);
    expect(await page.evaluate(() => localStorage.getItem("medbookTheme"))).toBe("light");

    await page.reload();
    await expect(page.locator("#apiStatus")).toHaveText("Đã kết nối");
    await expect(page.locator("body")).toHaveCSS("background-color", LIGHT_BG);
  });
});

// Cấu hình Playwright cho bộ test hồi quy GIAO DIỆN (E2E) của các chức năng đã có.
//
//   DATABASE_URL=postgres://... npx playwright test
//
// - Mọi test dùng CHUNG một database và reset dữ liệu trước mỗi test (tests/e2e/fixtures.js)
//   ⇒ chạy tuần tự: workers = 1, fullyParallel = false.
// - Trình duyệt chạy ở múi giờ UTC, trùng múi giờ của PostgreSQL ⇒ "hôm nay" của giao diện
//   (ô ngày mặc định, nhóm "Hôm nay · …") trùng current_date của DB (xem HT-GAP-23).
//   Riêng tests/e2e/timezone.spec.js đổi sang Asia/Ho_Chi_Minh để kiểm "hôm nay" theo giờ máy người dùng.
// - Server do Playwright tự khởi động (node server.js) trên cổng riêng E2E_PORT (mặc định 4310).

const { defineConfig, devices } = require("@playwright/test");

// Test sẽ TRUNCATE dữ liệu ⇒ không bao giờ để rơi về DB mặc định "medbook" của pool.js.
const DATABASE_URL =
  process.env.DATABASE_URL || "postgres://medbook:medbook@localhost:55432/medbook_e2e";
process.env.DATABASE_URL = DATABASE_URL;

const PORT = Number(process.env.E2E_PORT || 4310);
const baseURL = `http://127.0.0.1:${PORT}`;

module.exports = defineConfig({
  testDir: "tests/e2e",
  // Thư mục con riêng: Playwright dọn sạch outputDir mỗi lần chạy, không được xóa
  // test-results/traceability.md (ma trận truy vết).
  outputDir: "test-results/playwright",
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  // CI chạy lại 1 lần để có trace của lần thất bại, nhưng test CHẬP CHỜN (thất bại rồi đạt khi chạy lại)
  // vẫn làm CI đỏ — không để retry che lỗi chập chờn.
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: Boolean(process.env.CI),
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    timezoneId: "UTC",
    locale: "vi-VN",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node server.js",
    url: `${baseURL}/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: "ignore",
    stderr: "pipe",
    env: {
      ...process.env,
      PORT: String(PORT),
      DATABASE_URL,
    },
  },
});

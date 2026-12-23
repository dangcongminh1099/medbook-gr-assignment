// Fixture dùng chung cho bộ E2E.
//
// - Trước MỖI test: xóa sạch và nạp lại dữ liệu mẫu (seed({ reset: true })) ⇒ test độc lập.
// - Cuối worker: đóng pool kết nối PostgreSQL.
// - Helper: loginAs (thao tác như người dùng), dbToday / dbDate (ngày theo DB), sql (dựng tiền điều kiện).
//
// DATABASE_URL đã được playwright.config.js chốt trước khi file này được nạp.

const base = require("@playwright/test");
const { pool } = require("../../src/db/pool");
const { migrate } = require("../../src/db/migrate");
const { seed } = require("../../src/db/seed");

const PASSWORD = "demo123";

const ACCOUNTS = {
  an: { email: "an@medbook.local", name: "Nguyễn Minh An" },
  linh: { email: "linh@medbook.local", name: "Trần Hà Linh" },
  nhi: { email: "nhi@medbook.local", name: "Phạm Thảo Nhi" },
  mai: { email: "mai.staff@medbook.local", name: "Điều phối viên Mai" },
};

const test = base.test.extend({
  // Một lần mỗi worker: bảo đảm có bảng; hết worker thì đóng pool.
  dbWorker: [
    // eslint-disable-next-line no-empty-pattern -- Playwright bắt buộc tham số đầu là object destructuring
    async ({}, use) => {
      await migrate();
      await use(pool);
      await pool.end();
    },
    { scope: "worker", auto: true },
  ],
  // Trước mỗi test: dữ liệu mẫu sạch.
  resetDb: [
    async ({ dbWorker }, use) => {
      void dbWorker;
      await seed({ reset: true });
      await use();
    },
    { auto: true },
  ],
});

/** Chạy SQL trực tiếp — chỉ để dựng tiền điều kiện mà giao diện không tạo được nhanh. */
async function sql(text, params = []) {
  const result = await pool.query(text, params);
  return result.rows;
}

/** Ngày "hôm nay" theo DB (YYYY-MM-DD), có thể dịch thêm `offsetDays` ngày. */
async function dbDate(offsetDays = 0) {
  const rows = await sql(
    "select to_char(current_date + $1::int, 'YYYY-MM-DD') as d",
    [offsetDays],
  );
  return rows[0].d;
}

const dbToday = () => dbDate(0);

const WEEKDAYS = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

/** "2026-07-20" ⇒ "Thứ Hai, 20/07" — phần ngày trong tiêu đề nhóm của time rail. */
function viDay(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const pad = (n) => String(n).padStart(2, "0");
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${pad(d)}/${pad(m)}`;
}

/**
 * Đăng nhập như người dùng thật: mở trang, gõ email + mật khẩu, bấm "Đăng nhập",
 * rồi chờ ứng dụng tải xong dữ liệu ("Đã kết nối").
 */
async function loginAs(page, email, { goto = true } = {}) {
  if (goto) await page.goto("/");
  // Chờ ứng dụng nạp xong danh sách "Tài khoản có sẵn": lúc đó nó tự điền email của tài khoản đầu
  // tiên (và đã gắn sự kiện cho form). Gõ email trước thời điểm này thì bị ghi đè ⇒ đăng nhập nhầm
  // người (chập chờn đã gặp: vào "huy@medbook.local" thay vì tài khoản được yêu cầu).
  await base.expect(page.locator("#quickAccount option")).not.toHaveCount(0);
  await base.expect(page.getByLabel("Email")).not.toHaveValue("");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu").fill(PASSWORD);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await base.expect(page.locator("#currentUser")).toHaveText(email);
  await base.expect(page.locator("#apiStatus")).toHaveText("Đã kết nối");
}

/** Thẻ bác sĩ trong danh sách "Tìm bác sĩ". */
function doctorCard(page, name) {
  return page.locator("#doctorList").getByRole("article").filter({ hasText: name });
}

/** Một dòng (lịch hẹn / khung giờ) trong một danh sách time rail, lọc theo nội dung. */
function railRow(page, listId, hasText) {
  return page.locator(`#${listId}`).getByRole("listitem").filter({ hasText });
}

module.exports = {
  test,
  expect: base.expect,
  ACCOUNTS,
  PASSWORD,
  sql,
  dbDate,
  dbToday,
  viDay,
  loginAs,
  doctorCard,
  railRow,
};

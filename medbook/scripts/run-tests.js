#!/usr/bin/env node
// Chạy test bằng node:test, tự tìm file — không phụ thuộc glob của shell (chạy được cả Windows/Linux, Node 20).
//
//   node scripts/run-tests.js            # all: test cũ (tests/*.test.js) + hồi quy (tests/regression) + test của tính năng mới
//   node scripts/run-tests.js legacy     # chỉ tests/api.test.js (14 test gốc)
//   node scripts/run-tests.js regression # chỉ tests/regression/
//   node scripts/run-tests.js all --experimental-test-coverage   # tham số thêm được chuyển thẳng cho node
//
// Vì sao --test-concurrency=1: mọi file test dùng CHUNG một database và reset dữ liệu trước mỗi test.
// Chạy song song nhiều file ⇒ file này truncate dữ liệu file kia đang dùng ⇒ test chập chờn.

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const TESTS = path.join(ROOT, "tests");
const EXCLUDED_DIRS = new Set(["e2e", "helpers", "fixtures"]);

function findTestFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!EXCLUDED_DIRS.has(entry.name)) out.push(...findTestFiles(full));
    } else if (entry.name.endsWith(".test.js")) {
      out.push(full);
    }
  }
  return out.sort();
}

const [suite = "all", ...extraArgs] = process.argv.slice(2);
const all = findTestFiles(TESTS);
const regressionDir = path.join(TESTS, "regression") + path.sep;

const suites = {
  all,
  legacy: all.filter((f) => path.basename(f) === "api.test.js" && path.dirname(f) === TESTS),
  regression: all.filter((f) => f.startsWith(regressionDir)),
};

const files = suites[suite];
if (!files) {
  console.error(`Suite không hợp lệ: "${suite}". Dùng: ${Object.keys(suites).join(" | ")}`);
  process.exit(2);
}
if (files.length === 0) {
  console.error(`Không tìm thấy file test nào cho suite "${suite}".`);
  process.exit(1);
}

if (!process.env.DATABASE_URL) {
  // HT-GAP-14: không có DATABASE_URL ⇒ pool.js rơi về DB PHÁT TRIỂN (localhost:55432/medbook) và test sẽ TRUNCATE nó.
  console.warn("⚠️  Chưa đặt DATABASE_URL — test sẽ xóa sạch DB mặc định localhost:55432/medbook.");
  console.warn('   Nên dùng DB riêng: export DATABASE_URL="postgres://medbook:medbook@localhost:55432/medbook_test"');
}

console.log(`▶ Suite "${suite}" — ${files.length} file:`);
for (const f of files) console.log(`   • ${path.relative(ROOT, f)}`);

const result = spawnSync(
  process.execPath,
  ["--test", "--test-concurrency=1", ...extraArgs, ...files],
  { stdio: "inherit", cwd: ROOT, env: process.env },
);
process.exit(result.status ?? 1);

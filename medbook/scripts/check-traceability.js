#!/usr/bin/env node
// Cổng truy vết (traceability gate) cho bộ test hồi quy của các chức năng CŨ.
//
// Trả lời 3 câu hỏi, và FAIL (exit 1) nếu câu trả lời nào là "không":
//   1. Mọi tiêu chí chấp nhận HT-AC-* trong spec đều có test chưa?
//        - AC có nguồn kiểm chứng `Test`/`Probe` (hành vi API)  ⇒ cần ≥ 1 test API  (tests/regression/*.test.js)
//        - AC có nguồn kiểm chứng `UI` (hành vi giao diện)       ⇒ cần ≥ 1 test E2E  (tests/e2e/*.spec.js)
//   2. Mọi quy tắc nghiệp vụ HT-BR-* đều có ít nhất 1 test chưa?
//   3. Bộ test hồi quy có bị "rút ruột" không?
//        - không có .only / .skip / .todo / fixme trong tests/regression và tests/e2e
//        - mọi test đã đăng ký trong tests/regression/manifest.json vẫn còn (không bị xóa / đổi tên lén)
//
// Cách gắn thẻ: đặt mã vào TIÊU ĐỀ test (không tính comment):
//   test("[HT-AC-04.3] [HT-BR-05] bệnh nhân đặt slot đã có lịch ⇒ 409", ...)
//
//   node scripts/check-traceability.js                    # kiểm tra
//   node scripts/check-traceability.js --update-manifest  # ghi lại manifest sau khi CỐ Ý thêm/sửa test (phải review trong PR)

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const SPEC_DIR = path.join(ROOT, "context", "boi-canh-chung");
const AC_FILE = path.join(SPEC_DIR, "03-user-story-va-tieu-chi.md");
const BR_FILE = path.join(SPEC_DIR, "02-quy-tac-nghiep-vu.md");
const API_DIR = path.join(ROOT, "tests", "regression");
const E2E_DIR = path.join(ROOT, "tests", "e2e");
const MANIFEST = path.join(API_DIR, "manifest.json");
const OUT_DIR = path.join(ROOT, "test-results");
const OUT_FILE = path.join(OUT_DIR, "traceability.md");

const updateManifest = process.argv.includes("--update-manifest");
const rel = (f) => path.relative(ROOT, f).split(path.sep).join("/");

// ---------- 1. Đọc spec ----------
function readAcceptanceCriteria() {
  const acs = [];
  for (const line of fs.readFileSync(AC_FILE, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\|\s*\*\*(HT-AC-\d{2}\.\d+)\*\*\s*\|/);
    if (!m) continue;
    const cells = line.split("|").map((c) => c.trim()).filter(Boolean);
    const evidence = cells[cells.length - 1];
    acs.push({
      id: m[1],
      title: cells[4] ? cells[4].replace(/\*\*/g, "").slice(0, 70) : "",
      needsApi: /`(Test|Probe)`/.test(evidence),
      needsE2e: /`UI`/.test(evidence),
    });
  }
  return acs;
}

function readBusinessRules() {
  const brs = [];
  for (const line of fs.readFileSync(BR_FILE, "utf8").split(/\r?\n/)) {
    const m = line.match(/^###\s+(HT-BR-\d{2})\s+—\s+(.*)$/);
    if (m) brs.push({ id: m[1], title: m[2].trim() });
  }
  return brs;
}

// ---------- 2. Đọc test ----------
function listFiles(dir, suffix) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full, suffix));
    else if (entry.name.endsWith(suffix)) out.push(full);
  }
  return out.sort();
}

// Bắt test("title"...) và it("title"...), KHÔNG bắt test.describe / test.before / describe(...)
const TITLE_RE = /(?:^|[^.\w])(?:test|it)\s*\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;
const FORBIDDEN_RE = /\b(?:test|it|describe)\.(only|skip|todo|fixme)\s*\(|\{\s*(?:skip|todo|only)\s*:/g;

function readTests(files, kind) {
  const tests = [];
  const violations = [];
  for (const file of files) {
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(TITLE_RE)) {
      const title = m[2];
      tests.push({
        kind,
        file: rel(file),
        title,
        acs: [...title.matchAll(/HT-AC-\d{2}\.\d+/g)].map((x) => x[0]),
        brs: [...title.matchAll(/HT-BR-\d{2}/g)].map((x) => x[0]),
      });
    }
    for (const m of src.matchAll(FORBIDDEN_RE)) {
      const lineNo = src.slice(0, m.index).split("\n").length;
      violations.push(`${rel(file)}:${lineNo} — dùng "${m[0].trim()}" (cấm trong bộ hồi quy: test phải luôn chạy đủ)`);
    }
  }
  return { tests, violations };
}

// ---------- 3. Đối chiếu ----------
const acs = readAcceptanceCriteria();
const brs = readBusinessRules();
const api = readTests(listFiles(API_DIR, ".test.js"), "api");
const e2e = readTests(listFiles(E2E_DIR, ".spec.js"), "e2e");
const tests = [...api.tests, ...e2e.tests];
const errors = [...api.violations, ...e2e.violations];
const warnings = [];

if (acs.length === 0) errors.push(`Không đọc được AC nào từ ${rel(AC_FILE)} — định dạng spec đã đổi?`);
if (brs.length === 0) errors.push(`Không đọc được BR nào từ ${rel(BR_FILE)} — định dạng spec đã đổi?`);

const knownAc = new Set(acs.map((a) => a.id));
const knownBr = new Set(brs.map((b) => b.id));
for (const t of tests) {
  for (const id of t.acs) if (!knownAc.has(id)) errors.push(`${t.file}: "${t.title}" gắn ${id} — mã không tồn tại trong spec`);
  for (const id of t.brs) if (!knownBr.has(id)) errors.push(`${t.file}: "${t.title}" gắn ${id} — mã không tồn tại trong spec`);
}

const byAc = (id, kind) => tests.filter((t) => t.kind === kind && t.acs.includes(id));
const byBr = (id) => tests.filter((t) => t.brs.includes(id));

const acRows = acs.map((ac) => {
  const apiTests = byAc(ac.id, "api");
  const e2eTests = byAc(ac.id, "e2e");
  const missing = [];
  if (ac.needsApi && apiTests.length === 0) missing.push("API");
  if (ac.needsE2e && e2eTests.length === 0) missing.push("E2E");
  if (missing.length) errors.push(`${ac.id} chưa có test ${missing.join(" + ")} — "${ac.title}"`);
  return { ac, apiTests, e2eTests, missing };
});

const brRows = brs.map((br) => {
  const list = byBr(br.id);
  if (list.length === 0) errors.push(`${br.id} chưa có test nào — "${br.title}"`);
  return { br, list };
});

// ---------- 4. Manifest: chống xóa / đổi tên test lén ----------
const currentTitles = api.tests.map((t) => `${t.file} :: ${t.title}`).concat(e2e.tests.map((t) => `${t.file} :: ${t.title}`)).sort();
if (updateManifest) {
  fs.writeFileSync(MANIFEST, JSON.stringify({ note: "Danh sách test hồi quy đã được duyệt. Chỉ cập nhật bằng --update-manifest và phải review trong PR.", tests: currentTitles }, null, 2) + "\n");
  console.log(`✔ Đã ghi ${rel(MANIFEST)} (${currentTitles.length} test).`);
} else if (fs.existsSync(MANIFEST)) {
  const approved = JSON.parse(fs.readFileSync(MANIFEST, "utf8")).tests || [];
  const current = new Set(currentTitles);
  for (const t of approved) if (!current.has(t)) errors.push(`Test hồi quy đã duyệt bị XÓA hoặc ĐỔI TÊN: ${t}`);
  const approvedSet = new Set(approved);
  for (const t of currentTitles) if (!approvedSet.has(t)) warnings.push(`Test mới chưa đăng ký trong manifest: ${t} (chạy --update-manifest nếu đã review)`);
} else {
  warnings.push(`Chưa có ${rel(MANIFEST)} — chạy với --update-manifest để khóa danh sách test.`);
}

// ---------- 5. Báo cáo ----------
const ok = (b) => (b ? "✅" : "❌");
const lines = [];
lines.push("# Ma trận truy vết — chức năng cũ ↔ test hồi quy", "");
lines.push(`Sinh tự động bởi \`scripts/check-traceability.js\` lúc ${new Date().toISOString()}.`, "");
lines.push(`- Test API: **${api.tests.length}** · Test E2E: **${e2e.tests.length}**`);
lines.push(`- AC phủ đủ: **${acRows.filter((r) => !r.missing.length).length}/${acs.length}** · BR có test: **${brRows.filter((r) => r.list.length).length}/${brs.length}**`, "");
lines.push("## Tiêu chí chấp nhận (AC)", "", "| AC | Cần | Test API | Test E2E | Đạt |", "| --- | --- | ---: | ---: | :-: |");
for (const r of acRows) {
  const need = [r.ac.needsApi && "API", r.ac.needsE2e && "E2E"].filter(Boolean).join(" + ") || "—";
  lines.push(`| ${r.ac.id} | ${need} | ${r.apiTests.length} | ${r.e2eTests.length} | ${ok(!r.missing.length)} |`);
}
lines.push("", "## Quy tắc nghiệp vụ (BR)", "", "| BR | Quy tắc | Số test | Đạt |", "| --- | --- | ---: | :-: |");
for (const r of brRows) lines.push(`| ${r.br.id} | ${r.br.title} | ${r.list.length} | ${ok(r.list.length)} |`);
if (errors.length) lines.push("", "## ❌ Lỗi", "", ...errors.map((e) => `- ${e}`));
if (warnings.length) lines.push("", "## ⚠️ Cảnh báo", "", ...warnings.map((w) => `- ${w}`));
const report = lines.join("\n") + "\n";

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_FILE, report);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);

console.log(`AC phủ đủ: ${acRows.filter((r) => !r.missing.length).length}/${acs.length} · BR có test: ${brRows.filter((r) => r.list.length).length}/${brs.length} · test API ${api.tests.length} · test E2E ${e2e.tests.length}`);
console.log(`Ma trận: ${rel(OUT_FILE)}`);
for (const w of warnings) console.log(`⚠️  ${w}`);
if (errors.length && !updateManifest) {
  console.error(`\n❌ Cổng truy vết KHÔNG ĐẠT (${errors.length} lỗi):`);
  for (const e of errors) console.error(`   - ${e}`);
  process.exit(1);
}
if (!updateManifest) console.log("✅ Cổng truy vết ĐẠT.");

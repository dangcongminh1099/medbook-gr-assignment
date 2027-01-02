# AGENTS.md — medbook-gr-assignment

## 1. Project Overview

- **Mục tiêu:** repo thực hành khóa *AI-Driven Software Development Lifecycle*. Chứa (1) **MedBook** — app demo đặt lịch khám bệnh viện, (2) hai chức năng phát triển theo Spec-Driven Development bằng Spec-Kit: `001-waitlist-management` (danh sách chờ + offer engine), `002-booking-reservation-expiration` (giữ chỗ có hạn), (3) bộ kiểm thử hồi quy bảo vệ chức năng cũ.
- **Backend:** Node.js 20, Express `^4.19.2`, `pg ^8.12.0` (chỉ 2 runtime dependency).
- **Database:** PostgreSQL 16 — SQL thuần tham số hóa, **không ORM** (ADR-001); migrate idempotent bằng `src/db/migrate.js` (`create table if not exists`).
- **Frontend:** HTML + CSS + vanilla JS (ES module), **không framework, không bước build** (ADR-007); phục vụ tĩnh từ `public/`.
- **Auth:** demo header `X-Demo-User-Id` + middleware `demoAuth` / `requireRole` (ADR-002) — không JWT, không dùng cho production.
- **Test:** `node:test` (API) + `@playwright/test ^1.66.0` (E2E, devDependency); lint bằng ESLint `^8.57.1`.
- **Deploy/dev:** Docker Compose — app cổng `4300`, PostgreSQL `55432`; timezone `Asia/Ho_Chi_Minh`.
- **Ràng buộc bất biến** (`.specify/memory/constitution.md` v1.2.0): không phá contract 24 endpoint hiện có; không thêm runtime dependency; kiến trúc phân lớp không nhảy tầng; SQL thuần; đổi trạng thái đồng thời phải an toàn (transaction + lock + unique index).

## 2. Repository Structure

| Đường dẫn | Ý nghĩa |
| --- | --- |
| `medbook/` | Toàn bộ ứng dụng (có thể tách thành repo riêng) |
| `medbook/server.js` | Khởi động: middleware, mount router `/api`, xử lý lỗi, `migrate + seed`, sweeper `setInterval` |
| `medbook/src/routes/` | Tầng HTTP — `*.routes.js`, chỉ nhận/trả JSON rồi gọi service |
| `medbook/src/services/` | Nghiệp vụ + transaction — `*Service.js` |
| `medbook/src/repositories/` | SQL tham số hóa — `*Repository.js` |
| `medbook/src/db/` | `pool.js` (`DATABASE_URL`, `getClient`), `migrate.js`, `seed.js` (idempotent) |
| `medbook/src/middleware/`, `src/utils/`, `src/errors.js` | `demoAuth`, `requireRole`, `validate.js`, `httpError(status, message)` |
| `medbook/public/` | UI: `index.html`, `styles.css`, `js/` (`api.js`, `state.js`, `ui.js`, `main.js`, `views/`) |
| `medbook/tests/` | `api.test.js` (legacy), `waitlist.test.js`, `reservation.test.js`, `helpers/harness.js`, `regression/`, `e2e/` |
| `medbook/specs/001-…`, `specs/002-…` | Nguồn sự thật: `spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/`, `tasks.md` |
| `medbook/context/` | Đầu vào bài thực hành: `boi-canh-chung/` (10 tài liệu), `features/`, `yeu-cau-chuc-nang-moi.md` |
| `medbook/doc/` | Tài liệu kỹ thuật: `adr/` (7 ADR), `data-model.md`, `backend-flows.md`, `cicd.md`, `prod.md`, `test-cases/` |
| `medbook/scripts/` | `run-tests.js` (chạy test theo nhóm), `check-traceability.js` (cổng truy vết) |
| `medbook/.specify/`, `medbook/.claude/skills/`, `.agents/skills/`, `.gemini/` | Cấu hình Spec-Kit: constitution, template, các lệnh `/speckit-*` |
| `.github/workflows/medbook-ci.yml` | CI bản gốc repo (sinh lại từ `medbook/.github/workflows/ci.yml`) |
| `All-WB/` | Bài tập WB-1…WB-3 (`.md`/`.docx`/`.pdf`, Activity 1–2) |
| `Final-test-doc/` | Tài liệu nộp cuối khóa (PDF/HTML/md) |
| `README.md`, `HUONG-DAN-DAY-DU.md` | Tổng quan repo và hướng dẫn đầy đủ |

## 3. Build, Run & Test Commands

Tất cả lệnh chạy **trong `medbook/`**.

```sh
# Chạy app (tự migrate + seed ở lần chạy đầu)
docker compose up --build            # http://localhost:4300

npm ci                               # cài dependency theo lockfile
npm run start                        # node server.js (cần PostgreSQL sẵn sàng)
npm run db:migrate                   # node src/db/migrate.js
npm run db:seed                      # node src/db/seed.js
npm run lint                         # eslint .
```

**Chuẩn bị DB test riêng** (test sẽ TRUNCATE dữ liệu — không trỏ vào DB demo):

```sh
docker compose up -d --wait db
docker compose exec db psql -U medbook -d medbook -c "CREATE DATABASE medbook_test;"
npx playwright install chromium
export DATABASE_URL="postgres://medbook:medbook@localhost:55432/medbook_test"
# PowerShell: $env:DATABASE_URL = "postgres://medbook:medbook@localhost:55432/medbook_test"
```

```sh
npm test              # toàn bộ test API (legacy + waitlist + reservation + regression)
npm run test:legacy   # chỉ test gốc
npm run test:regression
npm run test:e2e      # Playwright, tự start server ở E2E_PORT=4310
npm run test:trace    # cổng truy vết AC/BR — bắt buộc xanh trước khi merge
npm run test:coverage
npm run hooks:install # bật .githooks/pre-push (từ gốc repo: git config core.hooksPath medbook/.githooks)
```

CI: `medbook/.github/workflows/ci.yml` → job **`Regression gate`** là check bắt buộc.

## 4. Coding Conventions & Architecture

- **Phân lớp một chiều:** `routes → services → repositories → PostgreSQL`. Route không viết SQL/không chứa luật nghiệp vụ; service không chạm `req`/`res`; repository không quyết định mã HTTP. **Service không gọi service** (nguyên tắc III).
- **Đặt tên:** `*.routes.js`, `*Service.js`, `*Repository.js`; hàm `camelCase`, hằng số `UPPER_SNAKE`; repository map row DB → object `camelCase`.
- **Module style:** CommonJS (`require` / `module.exports`); 2 spaces, ngoặc kép, **luôn có `;`** (ESLint `semi: always`); biến không dùng đặt tiền tố `_`.
- **Lỗi:** ném `httpError(statusCode, message)` với message **tiếng Việt**, không lộ SQL; middleware lỗi cuối `server.js` trả `{ error }` theo `statusCode`.
- **Dữ liệu:** bảng/cột `snake_case`; trạng thái là `varchar` + `CHECK (… in (…))`; bất biến nghiệp vụ bảo vệ bằng **partial unique index**; thao tác đổi trạng thái chạy trong transaction `getClient()` + `SELECT … FOR UPDATE`.
- **Tài liệu trước, code sau:** cập nhật `specs/<feature>/*.md` và đánh dấu `tasks.md` (`- [x]`) khi xong; quyết định kiến trúc mới ghi thành ADR trong `medbook/doc/adr/`.
- **Test:** API test dùng `tests/helpers/harness.js`; test hồi quy phải gắn mã `HT-AC-*` / `HT-BR-*` trong tiêu đề và khai báo trong `tests/regression/manifest.json`; E2E chạy tuần tự (`workers: 1`), reset dữ liệu qua `tests/e2e/fixtures.js`, mặc định timezone `UTC`.
- **UI:** tiếng Việt đầy đủ, badge màu theo trạng thái, không thêm framework hay build step.

## 5. Guardrails — file/thư mục nhạy cảm, không tự ý sửa

- `medbook/.env`, `.env.*`: chỉ commit `.env.example`; không hardcode secret/`DATABASE_URL` thật vào code.
- `medbook/tests/regression/manifest.json` và các test hồi quy: **cấm xóa/đổi tên/skip** (cổng truy vết + `Regression gate` sẽ đỏ). Không dùng `--no-verify` để vượt `.githooks/pre-push`.
- Contract 24 endpoint hiện có (`doc/prod.md` mục 10, `specs/*/contracts/`): chỉ được **thêm** endpoint mới, không sửa request/response/mã lỗi cũ.
- `medbook/src/db/migrate.js`: chỉ bổ sung migration idempotent; không sửa/xóa bước cũ gây mất dữ liệu.
- `.specify/memory/constitution.md`: muốn sửa phải bump version + ghi Sync Impact Report.
- `docker-compose.yml` (app `4300`, db `55432`, credential demo), `docker-compose.override.yml` (`15432`), `docker-compose.v2.yml` (`4301`/`15433`), `Dockerfile`: hỏi trước khi đổi.
- Thư mục sinh tự động, không commit/sửa tay: `node_modules/`, `test-results/`, `playwright-report/`, `coverage/`.
- `scripts/check-traceability.js`: không nới lỏng điều kiện kiểm tra.
- `All-WB/`, `Final-test-doc/` là tài liệu nộp — chỉ sửa khi được yêu cầu rõ ràng.
- Auth demo (`DEMO_AUTH_ENABLED`) chỉ để dạy học: không "nâng cấp" thành auth thật nửa vời, không thêm dependency auth.

## 6. MCP Memory Rules

- Prefix tên mỗi entity bằng `[medbook-gr-assignment]` để không lẫn context giữa các dự án.
- Chỉ lưu: quyết định kiến trúc, API contract đã chốt, nguyên nhân bug khó, và trạng thái task đang dở.
- KHÔNG lưu code block dài hay raw stacktrace.
- Bắt đầu task mới: gọi `search_nodes` theo tên dự án trước khi đọc code.

## 7. Library docs
- Khi cần tra cứu cú pháp/API thư viện phiên bản mới (Express, PostgreSQL, Playwright, Node.js, Spring Boot...), hãy dùng `context7` để lấy docs chuẩn thay vì đoán.
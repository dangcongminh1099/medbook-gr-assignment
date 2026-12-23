# MedBook - CI/CD demo

Tài liệu này tách riêng khỏi PROD/PRD để phần sản phẩm không bị dài. CI/CD ở đây phục vụ demo và kiểm tra chất lượng cơ bản, không phải pipeline production.

## 1. Mục tiêu

- Giúp người học thấy một luồng kiểm tra tự động trước khi merge/deploy.
- Chạy được với repo demo, không yêu cầu kết nối cloud bên ngoài.
- Ưu tiên lệnh đơn giản, dễ đọc, dễ sửa.
- Không phụ thuộc secret production, registry riêng, SMS/email hay hạ tầng bệnh viện thật.

## 2. Nguyên tắc

- Pipeline chỉ kiểm tra những thứ cần cho demo: install, lint, test, migration smoke, build/start smoke.
- Nếu chạy trên GitHub Actions thì dùng như ví dụ học tập; local vẫn là nguồn chính.
- Không deploy production thật.
- Không cần JWT secret thật; nếu app cần biến môi trường thì dùng giá trị demo.
- Database dùng PostgreSQL service trong CI hoặc Docker Compose local.

## 3. Lệnh local chuẩn

Các lệnh nên được mô tả trong `README.md` và giữ ổn định:

```bash
npm install
npm run lint
npm test
docker compose up --build
```

Nếu có migration/seed riêng:

```bash
npm run db:migrate
npm run db:seed
```

## 4. Quality gates

Mọi push (mọi nhánh) và mọi Pull Request chạy lại **toàn bộ** các cổng dưới đây. Job tổng hợp **Regression gate** chỉ xanh khi tất cả xanh — đặt nó làm *required status check* của nhánh `main` (xem §6.2).

| Gate | Job | Mục đích | Tiêu chí đạt |
| --- | --- | --- | --- |
| Install | mọi job | Kiểm tra dependency | `npm ci` thành công |
| Lint | `static` | Bắt lỗi style/cú pháp cơ bản | `npm run lint` không lỗi |
| Truy vết | `static` | Chức năng cũ được test **đủ** | `npm run test:trace`: mọi `HT-AC-*`/`HT-BR-*` có test; không `.skip/.only/.todo`; không test hồi quy nào bị xóa/đổi tên so với `tests/regression/manifest.json` |
| Migration smoke | `regression-api` | Database khởi tạo được | `db:migrate` + `db:seed` thành công |
| Hồi quy API | `regression-api` | Chức năng cũ vẫn **đúng** | `npm run test:coverage` — 14 test gốc + 107 test `tests/regression/` + 33 test danh sách chờ (`tests/waitlist.test.js`) đều xanh |
| Hồi quy giao diện | `regression-e2e` | Giao diện cũ vẫn đúng | `npm run test:e2e` (Playwright, Chromium) xanh |
| App smoke | `docker-smoke` | App start được trong Docker | `/health` trả 200 |

## 5. Biến môi trường demo

Ví dụ `.env.example`:

```env
NODE_ENV=development
PORT=4300
DATABASE_URL=postgres://medbook:medbook@db:5432/medbook
DEMO_AUTH_ENABLED=true
OFFER_TTL_MINUTES=15
```

Không đưa secret thật vào repo. Với demo auth, không cần `JWT_SECRET`. Test **TRUNCATE** mọi bảng của `DATABASE_URL` — CI dùng DB `medbook_test` riêng; ở máy cá nhân cũng nên dùng DB test riêng. `E2E_PORT` (mặc định 4310) là cổng server mà Playwright tự khởi động.

## 6. GitHub Actions

File: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).

```
static (lint + truy vết) ──┬── regression-api   (PostgreSQL 16 service)
                           ├── regression-e2e   (PostgreSQL 16 + Chromium)
                           └── docker-smoke
                                     └── Regression gate   ← required check
```

- Kích hoạt: `push` mọi nhánh, `pull_request`, `workflow_dispatch` (bấm tay), `schedule` hằng đêm 02:00 giờ VN (bắt lỗi phụ thuộc ngày vì seed dùng `current_date`).
- `concurrency` hủy lần chạy cũ của cùng nhánh khi có commit mới.
- Artifact: `traceability` (ma trận AC/BR ↔ test), `playwright-report` (khi E2E đỏ — mở trace để xem từng bước).
- Ma trận truy vết cũng được in vào **Job summary** của lần chạy.
- Repo này có gốc git là thư mục cha của `medbook/`, nên GitHub chạy bản ở gốc: `.github/workflows/medbook-ci.yml` (cùng nội dung, `working-directory: medbook`). Bản `medbook/.github/workflows/ci.yml` chỉ chạy khi tách `medbook/` thành repo riêng.

### 6.1 Chặn từ máy cá nhân — hook pre-push

```bash
npm run hooks:install      # git config core.hooksPath .githooks
```

Mỗi `git push` chạy `lint → test:trace → npm test` và từ chối push nếu đỏ (E2E và Docker để CI lo cho nhanh). Hook từ chối chạy nếu chưa đặt `DATABASE_URL` để không xóa nhầm DB đang demo.

### 6.2 Bắt buộc trên GitHub — branch protection

Settings → Branches (hoặc Rules → Rulesets) → nhánh `main`:
1. Require a pull request before merging.
2. Require status checks to pass → chọn **Regression gate** (check chỉ hiện trong danh sách sau khi workflow đã chạy ít nhất một lần).
3. Require branches to be up to date before merging.
4. Không cho bypass (Do not allow bypassing the above settings).

## 7. Docker Compose smoke test

Nếu muốn thêm một job smoke đơn giản:

```bash
docker compose up --build -d
curl -f http://localhost:4300/health
docker compose down
```

Trong workshop, phần này có thể chạy local thay vì bắt học viên cấu hình CI thật.

## 8. Deploy demo

Deploy thật không nằm trong phạm vi hiện tại. Nếu cần trình diễn, dùng một trong hai cách:

- Local demo: `docker compose up --build`, mở `http://localhost:4300`.
- Recorded demo: quay màn hình luồng patient/staff, đặt lịch và quản lý slot.

Không cần cloud hosting cho mục tiêu bài học.

## 9. Checklist trước khi nộp bài

- `README.md` có hướng dẫn chạy local.
- `.env.example` không chứa secret thật.
- `docker compose up --build` chạy được.
- `npm test`, `npm run test:e2e`, `npm run test:trace` đều xanh (chức năng cũ không hồi quy).
- UI thao tác được đủ 3 luồng: đặt lịch, xác nhận lịch, quản lý slot.
- Tài liệu ghi rõ auth là demo auth, không phải production auth.

# MedBook × Spec-Kit


## Tóm tắt

Kho mã này là tài liệu thực hành cho khóa học *AI-Driven Software Development Lifecycle* (5 ngày).
Nó gồm ba thành phần. (1) **MedBook**, một ứng dụng web đặt lịch khám bệnh viện viết bằng Node.js,
Express và PostgreSQL. (2) Chức năng **quản lý linh hoạt danh sách chờ** (*waitlist*) được thêm vào
MedBook theo phương pháp phát triển hướng đặc tả (*Spec-Driven Development*) với công cụ Spec-Kit
và trợ lý Claude Code. (3) Bộ **kiểm thử hồi quy** bảo vệ các chức năng có sẵn khi thêm chức năng
mới. Kho mã chứa đủ mã nguồn, bộ đặc tả và bộ kiểm thử để học viên làm lại
toàn bộ quy trình. Ở trạng thái hiện tại, bộ kiểm thử gồm 154 test API và 34 test giao diện, phủ
54/54 tiêu chí chấp nhận và 16/16 quy tắc nghiệp vụ của chức năng cũ.

**Từ khóa:** Spec-Driven Development, Spec-Kit, kiểm thử hồi quy, Human-AI collaboration,
MedBook, waitlist.

---

## 1. Giới thiệu

### 1.1. Bối cảnh

Trong phát triển phần mềm có AI tham gia, mã nguồn được sinh nhanh nhưng dễ lệch khỏi yêu cầu nếu
không có một nguồn sự thật chung. Phát triển hướng đặc tả giải quyết vấn đề này: đặc tả được viết
và duyệt **trước**, rồi mọi bước sau (kế hoạch, chia việc, lập trình, kiểm thử) đều đối chiếu với nó.

### 1.2. Bài toán thực hành

MedBook đã chạy được với các chức năng đặt, hủy và xác nhận lịch khám. Hệ thống chưa có cơ chế nào
khi một khung giờ khám trống đột ngột, nên nhân viên phải gọi điện cho từng bệnh nhân đang chờ.
Học viên dùng AI để thêm chức năng danh sách chờ: hệ thống tự chọn bệnh nhân phù hợp nhất, gửi đề
xuất, và chuyển sang người kế tiếp khi bị từ chối hoặc hết hạn.

---

## 2. Cấu trúc kho mã

### Thư mục `medbook/`

**Bảng 1.** Các thư mục con chính của dự án MedBook.

| Thư mục / file | Nội dung |
| --- | --- |
| `server.js` | Điểm khởi động: middleware, router, xử lý lỗi, sweeper của danh sách chờ |
| `src/` | Mã nguồn backend, chia ba tầng `routes/` → `services/` → `repositories/`, cùng `db/`, `middleware/`, `utils/` |
| `public/` | Giao diện HTML/CSS/JavaScript thuần, không có bước build |
| `context/` | Đầu vào của bài thực hành: mô tả hệ thống hiện có (`boi-canh-chung/`, 10 tài liệu) và yêu cầu thô của chức năng mới (`yeu-cau-chuc-nang-moi.md`) |
| `specs/001-waitlist-management/` | Bộ đặc tả của chức năng danh sách chờ do Spec-Kit sinh (mục 5) |
| `.specify/`, `.claude/skills/` | Cấu hình Spec-Kit: constitution, mẫu tài liệu, script và 10 lệnh `/speckit-*` |
| `tests/` | Kiểm thử: test gốc, test danh sách chờ, test hồi quy API, test giao diện E2E (mục 6) |
| `scripts/` | `run-tests.js` (chạy test theo nhóm) và `check-traceability.js` (cổng truy vết) |
| `doc/` | Tài liệu kỹ thuật: 7 ADR, luồng backend, mô hình dữ liệu, CI/CD, bảng test case |
| `.github/workflows/ci.yml`, `.githooks/` | CI khi tách `medbook/` thành repo riêng; hook chặn `git push` khi test đỏ |
| `docker-compose.yml`, `Dockerfile` | Chạy ứng dụng và PostgreSQL bằng một lệnh |

---

## 3. Hệ thống MedBook

### 3.1. Công nghệ

**Bảng 2.** Ngăn xếp công nghệ.

| Lớp | Công nghệ | Ghi chú |
| --- | --- | --- |
| Backend | Node.js 20, Express 4 | Chỉ hai thư viện runtime: `express`, `pg` |
| Cơ sở dữ liệu | PostgreSQL 16 | SQL thuần có tham số, không ORM (ADR-001) |
| Giao diện | HTML, CSS, JavaScript thuần (ES module) | Không framework, không build (ADR-007) |
| Xác thực | Header giả lập `X-Demo-User-Id` | Chỉ dùng để dạy học, không dùng thật (ADR-002) |
| Kiểm thử | `node:test`, Playwright | Playwright chỉ là dependency phát triển |
| Triển khai | Docker Compose | Ứng dụng ở cổng 4300, PostgreSQL ở cổng 55432 |

### 3.2. Kiến trúc

MedBook là ứng dụng nguyên khối, chia ba tầng (ADR-006). Mỗi tầng chỉ gọi tầng ngay dưới nó.

```
Trình duyệt ──HTTP/JSON──► Routes ──► Services ──► Repositories ──► PostgreSQL
                           (HTTP)     (nghiệp vụ,    (SQL thuần)
                                       transaction)
```

Quy tắc "service không gọi service" (nguyên tắc III của constitution) giữ cho các luồng nghiệp vụ
độc lập với nhau. Các thao tác đổi trạng thái khung giờ chạy trong transaction có khóa dòng, và
unique index trong cơ sở dữ liệu là lớp phòng thủ cuối cùng chống đặt trùng (ADR-004).

### 3.3. Chức năng có sẵn

**Bảng 3.** Chức năng của MedBook trước khi thêm danh sách chờ (16 endpoint).

| Vai trò | Chức năng |
| --- | --- |
| Bệnh nhân | Đăng nhập; tìm bác sĩ theo tên hoặc chuyên khoa; xem khung giờ còn trống; đặt lịch trực tiếp hoặc online; xem và hủy lịch của mình |
| Nhân viên | Xem lịch hẹn theo ngày; xác nhận hoặc hủy lịch; thêm khung giờ; chặn hoặc mở lại khung giờ |

Dữ liệu mẫu gồm 5 tài khoản bệnh nhân và 3 tài khoản nhân viên, cùng một mật khẩu `demo123`.

---

## 4. Chức năng danh sách chờ

### 4.1. Mô tả

Khi một khung giờ đã đặt bị trống lại (do bệnh nhân hủy hoặc nhân viên mở lại), hệ thống tự chọn
bệnh nhân phù hợp nhất trong danh sách chờ và gửi đề xuất. Bệnh nhân có 15 phút để nhận hoặc từ
chối. Nếu bệnh nhân từ chối hoặc không phản hồi, đề xuất chuyển sang người kế tiếp.

### 4.2. Quy tắc chọn ứng viên

Ứng viên phải chờ đúng chuyên khoa của khung giờ, và đúng bác sĩ nếu đã chọn một bác sĩ cụ thể.
Hệ thống xếp hạng theo thứ tự:

1. mức ưu tiên y tế do nhân viên gán: `urgent` > `high` > `normal`;
2. thời điểm vào danh sách chờ, ai sớm hơn đứng trước;
3. mã lượt đăng ký tăng dần.

Hệ thống loại những người có lịch khác trùng giờ, đang giữ một đề xuất khác, hoặc đã từng từ chối
chính khung giờ này. Khung giờ bắt đầu trong vòng dưới 30 phút thì không tạo đề xuất.

### 4.3. Thiết kế kỹ thuật

Phương án được chọn là một *Offer Engine* chạy trong cùng tiến trình (`src/services/offerService.js`)
với PostgreSQL làm nguồn sự thật. Một tiến trình quét (*sweeper*) bằng `setInterval` xử lý các đề
xuất hết hạn mỗi 30 giây. Phương án này được chọn trong 3 phương án qua ma trận trọng số
(`specs/001-waitlist-management/research.md`). Chức năng thêm 2 bảng (`waitlist_entries`,
`appointment_offers`), 3 unique index và 8 endpoint mới, không đổi 16 endpoint cũ.

**Bảng 4.** Endpoint mới.

| Method | Đường dẫn | Vai trò | Chức năng |
| --- | --- | --- | --- |
| POST | `/api/waitlist` | Nhân viên | Thêm bệnh nhân vào danh sách chờ |
| GET | `/api/waitlist` | Nhân viên | Xem danh sách chờ theo thứ hạng |
| GET | `/api/my-waitlist` | Bệnh nhân | Xem lượt đăng ký chờ của mình |
| DELETE | `/api/waitlist/:id` | Bệnh nhân | Rời danh sách chờ |
| GET | `/api/my-offers` | Bệnh nhân | Xem đề xuất của mình (giao diện hỏi lại định kỳ) |
| POST | `/api/offers/:id/accept` | Bệnh nhân | Nhận đề xuất, hệ thống tạo lịch hẹn |
| POST | `/api/offers/:id/decline` | Bệnh nhân | Từ chối, chuyển sang người kế tiếp |
| GET | `/api/offers` | Nhân viên | Xem hoạt động đề xuất theo khung giờ |

---

## 5. Phương pháp: phát triển hướng đặc tả với Spec-Kit

### 5.1. Chuỗi lệnh

Chức năng danh sách chờ được xây dựng qua chuỗi lệnh Spec-Kit. Mỗi lệnh sinh ra một tài liệu để
con người duyệt trước khi sang bước kế tiếp.

**Bảng 5.** Chuỗi lệnh Spec-Kit và sản phẩm.

| Lệnh | Chức năng | Sản phẩm |
| --- | --- | --- |
| `/speckit-constitution` | Đặt 8 nguyên tắc bất biến của dự án | `.specify/memory/constitution.md` |
| `/speckit-specify` | Viết đặc tả: user story, yêu cầu, tiêu chí chấp nhận | `spec.md` |
| `/speckit-clarify` | Hỏi để xóa chỗ mơ hồ, ghi câu trả lời vào đặc tả | Mục Clarifications của `spec.md` |
| `/speckit-plan` | Lập kế hoạch kỹ thuật, so sánh kiến trúc, thiết kế dữ liệu và API | `plan.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md` |
| `/speckit-checklist` | Kiểm tra chất lượng yêu cầu | `checklists/*.md` |
| `/speckit-tasks` | Chia việc theo user story | `tasks.md` |
| `/speckit-analyze` | Tìm chỗ bất nhất giữa các tài liệu (chỉ đọc) | Báo cáo |
| `/speckit-implement` | Viết mã theo task, đánh dấu task đã xong | Mã nguồn, `tasks.md` |
| `/speckit-converge` | Đối chiếu mã với đặc tả, bổ sung task còn thiếu | `tasks.md` |

### 5.2. Bộ đặc tả

Thư mục `medbook/specs/001-waitlist-management/` là nguồn sự thật của chức năng danh sách chờ.

**Bảng 6.** Nội dung bộ đặc tả.

| File | Câu hỏi được trả lời | Nội dung chính |
| --- | --- | --- |
| `spec.md` | Làm gì và vì sao? | 4 user story, 17 tiêu chí chấp nhận Given-When-Then, 23 yêu cầu chức năng, 7 tiêu chí thành công, 17 quyết định làm rõ |
| `plan.md` | Làm thế nào? | Kiến trúc, file cần sửa, đối chiếu constitution |
| `research.md` | Vì sao chọn cách này? | 3 phương án kiến trúc và ma trận trọng số |
| `data-model.md` | Lưu dữ liệu ra sao? | 2 bảng mới, vòng đời trạng thái, mã quy tắc nghiệp vụ |
| `contracts/` | API trông như thế nào? | 8 endpoint, đầu vào, đầu ra, mã lỗi |
| `checklists/` | Yêu cầu đủ tốt chưa, sẵn sàng merge chưa? | Checklist yêu cầu, offer engine, trước khi merge |
| `tasks.md` | Làm việc gì, theo thứ tự nào? | 54 task, đều đã hoàn thành |

---

## 6. Hệ thống kiểm thử và tích hợp liên tục

### 6.1. Các nhóm kiểm thử

**Bảng 7.** Các nhóm kiểm thử.

| Nhóm | Vị trí | Số test | Đối tượng |
| --- | --- | ---: | --- |
| Test gốc | `tests/api.test.js` | 14 | Chức năng cũ, có từ đầu khóa học |
| Test danh sách chờ | `tests/waitlist.test.js` | 33 | Tiêu chí chấp nhận của chức năng mới |
| Hồi quy API | `tests/regression/` (6 file) | 107 | Mọi tiêu chí chấp nhận và quy tắc nghiệp vụ của chức năng cũ |
| Hồi quy giao diện | `tests/e2e/` (Playwright, Chromium) | 34 | Hành vi giao diện của chức năng cũ |

Mỗi test hồi quy gắn mã tiêu chí (`HT-AC-*`) hoặc mã quy tắc (`HT-BR-*`) trong tiêu đề. Bảng mô tả
từng ca kiểm thử nằm ở `medbook/doc/test-cases/`.

### 6.2. Cổng truy vết

Script `scripts/check-traceability.js` kiểm tra ba điều kiện. (1) Mọi tiêu chí chấp nhận có test ở
đúng tầng: tiêu chí kiểm bằng API cần test API, tiêu chí kiểm bằng giao diện cần test E2E. (2) Mọi
quy tắc nghiệp vụ có ít nhất một test. (3) Không test hồi quy nào bị xóa, đổi tên hoặc đánh dấu bỏ
qua so với `tests/regression/manifest.json`. Ma trận truy vết được ghi ra `test-results/traceability.md`.

### 6.3. Tích hợp liên tục

Quy trình `.github/workflows/medbook-ci.yml` chạy trên mọi push và pull request, gồm 4 job:
kiểm tra tĩnh (lint và truy vết), hồi quy API, hồi quy giao diện, và khởi động thử bằng Docker. Job
tổng hợp **Regression gate** chỉ đạt khi cả 4 job đạt. Khi được đặt làm kiểm tra bắt buộc của nhánh
`main`, nó ngăn mọi thay đổi làm hỏng chức năng cũ được hợp nhất.

---

## 7. Hướng dẫn sử dụng

### 7.1. Yêu cầu môi trường

Node.js 20 trở lên, Git, và Docker Desktop đang chạy. Để làm lại bài thực hành cần thêm `uv`,
Spec-Kit (`specify-cli` v0.16.2) và Claude Code.

### 7.2. Chạy ứng dụng

```sh
cd medbook
docker compose up --build
```

Mở `http://localhost:4300`. Ứng dụng tự tạo bảng và nạp dữ liệu mẫu ở lần chạy đầu.

**Kịch bản thử chức năng danh sách chờ:**

1. Đăng nhập `mai.staff@medbook.local` (mật khẩu `demo123`), thêm `an@medbook.local` vào danh
   sách chờ với mức `urgent`.
2. Đăng nhập `linh@medbook.local`, đặt rồi hủy một khung giờ cùng chuyên khoa.
3. Đăng nhập lại `an@medbook.local`: thẻ đề xuất xuất hiện, bấm **Chấp nhận**, lịch hẹn mới hiện
   trong "Lịch của tôi".

### 7.3. Chạy kiểm thử

Bộ test xóa và nạp lại dữ liệu của cơ sở dữ liệu mà nó kết nối tới, nên phải dùng một cơ sở dữ liệu
test riêng.

```sh
cd medbook
npm ci
docker compose up -d --wait db
docker compose exec db psql -U medbook -d medbook -c "CREATE DATABASE medbook_test;"
npx playwright install chromium
export DATABASE_URL="postgres://medbook:medbook@localhost:55432/medbook_test"

npm run lint          # kiểm tra mã
npm run test:trace    # cổng truy vết
npm test              # 154 test API
npm run test:e2e      # 34 test giao diện
```

Trên PowerShell, đặt biến bằng `$env:DATABASE_URL = "postgres://medbook:medbook@localhost:55432/medbook_test"`.

**Bảng 8.** Các lệnh kiểm thử.

| Lệnh | Chức năng |
| --- | --- |
| `npm test` | Chạy mọi test API (gốc, danh sách chờ, hồi quy) |
| `npm run test:legacy` | Chỉ 14 test gốc |
| `npm run test:regression` | Chỉ test hồi quy API |
| `npm run test:e2e` | Test giao diện bằng Playwright |
| `npm run test:trace` | Cổng truy vết tiêu chí và quy tắc |
| `npm run test:coverage` | Như `npm test`, kèm báo cáo độ phủ mã |
| `npm run hooks:install` | Bật hook chặn `git push` khi test đỏ (khi `medbook/` là repo riêng). Với repo này, chạy `git config core.hooksPath medbook/.githooks` ở thư mục gốc |




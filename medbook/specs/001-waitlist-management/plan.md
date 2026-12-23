# Implementation Plan: Quản lý linh hoạt danh sách chờ

**Branch**: `001-waitlist-management` | **Date**: 2026-10-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-waitlist-management/spec.md`

## Summary

Hệ thống cần tự động lấp các slot vừa trống trở lại (hủy lịch, hoặc staff mở lại slot) bằng bệnh
nhân phù hợp nhất trong một danh sách chờ có ưu tiên y tế, với luồng đề xuất → phản hồi (đồng ý/từ
chối) trong 15 phút → tự động chuyển sang người kế tiếp khi bị từ chối hoặc hết hạn — thay thế
việc nhân viên gọi/nhắn thủ công từng người. Giải pháp kỹ thuật: một **Offer Engine in-process**
(Phương án B trong `research.md`) — hai bảng Postgres mới (`waitlist_entries`,
`appointment_offers`), một service mới (`offerService`, chỉ gọi xuống repository, không gọi
service khác), một sweeper `setInterval` (built-in Node, không thêm dependency) quét đề xuất hết
hạn, và 7 endpoint mới. Hai điểm chạm vào code hiện có (route hủy lịch, route mở lại slot) chỉ
thêm một lệnh gọi *sau khi đã commit*, bọc `try/catch` riêng — không đổi request/response/mã lỗi
của 16 endpoint cũ.

## Technical Context

**Language/Version**: JavaScript, Node.js 20, CommonJS (`require`/`module.exports`) — đúng runtime
hiện có của dự án, không đổi.

**Primary Dependencies**: `express` ^4.19.2, `pg` ^8.12.0 — **không thêm gì mới**. Sweeper dùng
`setInterval` built-in của Node; không cần thư viện lập lịch (xem `research.md` §1, Phương án B).

**Storage**: PostgreSQL 16, cùng schema hiện có (`medbook` database qua `pool.js`). Hai bảng mới:
`waitlist_entries`, `appointment_offers` — thêm vào `src/db/migrate.js` bằng `create table if not
exists`, idempotent giống 6 bảng hiện có.

**Testing**: `node:test` + `node:assert/strict` (built-in Node), cùng kiểu với
`tests/api.test.js` hiện có — không thêm framework test mới.

**Target Platform**: Container `node:20-alpine`, khởi động bằng một lệnh `docker compose up` (hai
service: `app`, `db`) — không thêm service/container mới.

**Project Type**: Web service nguyên khối hiện có (`src/routes` → `src/services` →
`src/repositories`, Express) + frontend tĩnh thuần (`public/`, ES module, không build). Tính năng
mới thêm file vào đúng ba tầng này, không tạo thư mục cấp cao mới.

**Performance Goals**: Không có chỉ tiêu số cụ thể nào được đặt ra cho dự án này (xem
`context/boi-canh-chung/07-phi-chuc-nang-va-cau-hinh.md` §6: "Không có yêu cầu và không có số
đo"); quy mô demo (seed mặc định: 12 slot, 5 bệnh nhân).

**Constraints**: Không thêm dependency runtime (constitution II); 14 test tích hợp hiện có
(`tests/api.test.js`) phải luôn xanh; 16 endpoint cũ giữ nguyên request/response/mã lỗi
(constitution I); sweeper **không được** chạy trong môi trường test (`tests/api.test.js` không
gọi `start()`, chỉ gọi `app.listen` trực tiếp) để không làm test không xác định (flaky) hoặc đụng
transaction đang chạy giữa các test.

**Scale/Scope**: 2 bảng mới, 1 service mới (`offerService`), 1 service mới nhỏ hơn
(`waitlistService`), 2 repository mới, 2 file route mới, 7 endpoint mới, 2 điểm chạm tối thiểu vào
route cũ (không đổi contract).

*Không còn `NEEDS CLARIFICATION` nào trong mục này — toàn bộ đã được quyết định qua
`/speckit-specify`, `/speckit-clarify`, và chỉ dẫn kiến trúc tường minh của người dùng trong lệnh
`/speckit-plan` này.*

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Trước Phase 0

| Nguyên tắc | Đánh giá |
| --- | --- |
| I. Không phá hợp đồng đang chạy | **PASS** — chỉ thêm endpoint mới (7 cái); 2 route cũ (`POST /appointments/:id/cancel`, `PUT /slots/:id`) chỉ thêm một lệnh gọi Offer Engine *sau* khi response đã được xác định, bọc riêng để không bao giờ đổi response/status/lỗi hiện có. |
| II. Không thêm dependency runtime | **PASS** — chỉ `express`/`pg`; sweeper dùng `setInterval` built-in. |
| III. Kiến trúc phân lớp, không nhảy tầng | **PASS, có quyết định thiết kế tường minh** — `offerService` chỉ gọi xuống repository, không gọi `appointmentService`/`slotService`. Lệnh gọi Offer Engine sau khi hủy lịch/mở lại slot đặt ở **route**, không ở trong service gốc, để route-gọi-hai-service-độc-lập không bị hiểu lầm là service-gọi-service. Chi tiết: `research.md` §2. |
| IV. SQL thuần, tham số hóa | **PASS** — mọi câu lệnh mới dùng tham số, không ORM. |
| V. Đổi trạng thái đồng thời an toàn | **PASS** — tái dùng đúng idiom đã có (transaction + khóa dòng cho đặt lịch qua đề xuất; cập nhật có điều kiện cho sweeper, giống `confirmBooked`); 2 unique index mới (`one_pending_offer_per_slot`, `one_pending_offer_per_patient`) làm lớp phòng thủ cuối, cùng kiểu `one_active_appointment_per_slot` đã có. |
| VI. Mọi quy tắc có mã + nguồn | **PASS** — bảng mã quy tắc (`WL-BR-01…03`, `OF-BR-01…05`) trong `data-model.md`, mỗi mã trỏ về đúng FR của `spec.md` hoặc mục Clarifications. |
| VII. Tài liệu trước, code sau | **PASS** — plan này được viết sau khi spec đã qua `/speckit-clarify`; chưa có code nào được viết. |
| VIII. Kiểm thử từ tiêu chí chấp nhận | **Chuyển tiếp sang `/speckit-tasks`** — plan không viết test; `tasks.md` phải sinh test cho từng Acceptance Scenario của `spec.md`, và test đồng thời cho 2 unique index mới (bắt buộc theo Nguyên tắc VIII với ràng buộc duy nhất ở DB). |
| Ràng buộc kỹ thuật bổ sung (stack, auth, lỗi tiếng Việt, seed) | **PASS** — không đổi stack; `accept`/`decline`/`leave-waitlist` kiểm quyền sở hữu ở tầng service (không dựa vào role); lỗi mới đều tiếng Việt, không lộ SQL (bắt `23505` dịch sang thông báo rõ nghĩa); 2 bảng mới dùng `create table if not exists`, không có seed data mới nên không có rủi ro ghi đè. |

Không có vi phạm nào cần đưa vào **Complexity Tracking**.

### Sau Phase 1 (re-check sau khi có `data-model.md`, `contracts/`, `quickstart.md`)

Thiết kế chi tiết ở Phase 1 không phát sinh vi phạm mới:

- `data-model.md` xác nhận `appointment_offers` là entity độc lập (không mượn `appointments.status`
  hay `slots.status`) — đúng yêu cầu thiết kế, và không đụng tới 6 bảng hiện có (Nguyên tắc I).
- `contracts/*.md` xác nhận cả 7 endpoint mới đều là **thêm**, dùng đúng quy ước response
  `{data}`/`{error}` và bảng mã lỗi tiếng Việt hiện có — không route nào trùng đường dẫn với 16
  endpoint cũ.
- `quickstart.md` §6 yêu cầu `npm test` (14 test cũ) chạy sạch như một bước xác nhận bắt buộc,
  không phải tùy chọn.

**Kết luận**: Constitution Check **PASS** ở cả hai mốc. Không cần mục nào trong Complexity
Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/001-waitlist-management/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output — 3 phương án Offer Engine, quyết định B
├── data-model.md        # Phase 1 output — waitlist_entries, appointment_offers
├── quickstart.md        # Phase 1 output — kịch bản xác nhận đầu-cuối
├── contracts/
│   ├── waitlist-api.md  # POST/GET /api/waitlist, DELETE /api/waitlist/:id
│   └── offers-api.md    # GET /api/my-offers, POST /api/offers/:id/accept|decline, GET /api/offers
└── tasks.md              # Phase 2 output (/speckit-tasks — NOT created by /speckit-plan)
```

### Source Code (repository root)

Dự án hiện có là một service Express nguyên khối (`src/routes` → `src/services` →
`src/repositories`) cộng frontend tĩnh thuần (`public/`) — tính năng mới chỉ thêm file vào đúng
cấu trúc đã có, không tạo thư mục cấp cao mới, không tách frontend/backend.

```text
src/
├── db/
│   ├── migrate.js            # SỬA: thêm 2 "create table if not exists" + 2 unique index mới (additive)
│   ├── pool.js                # không đổi
│   └── seed.js                 # không đổi — không có seed data mới cho 2 bảng này
├── middleware/                 # không đổi (demoAuth, requireRole dùng lại nguyên)
├── repositories/
│   ├── waitlistRepository.js   # MỚI — SQL cho waitlist_entries
│   ├── offerRepository.js      # MỚI — SQL cho appointment_offers
│   └── (4 repository hiện có — không đổi)
├── services/
│   ├── waitlistService.js      # MỚI — thêm/liệt kê/rời danh sách chờ; validate WL-BR-01..03
│   ├── offerService.js         # MỚI — "Offer Engine": triggerForSlot, acceptOffer, declineOffer,
│   │                            #   sweepExpiredOffers, listMyOffers, listOffersForStaff.
│   │                            #   Chỉ gọi waitlistRepository/offerRepository/slotRepository/
│   │                            #   appointmentRepository — KHÔNG gọi appointmentService/slotService.
│   └── (appointmentService.js, slotService.js — không đổi logic; xem routes bên dưới)
├── routes/
│   ├── waitlist.routes.js      # MỚI — POST/GET /api/waitlist, DELETE /api/waitlist/:id
│   ├── offers.routes.js        # MỚI — GET /api/my-offers, POST /api/offers/:id/accept|decline,
│   │                            #   GET /api/offers
│   ├── appointments.routes.js  # SỬA (bounded) — trong handler POST /:id/cancel, sau
│   │                            #   `await appointmentService.cancelAppointment(...)`, thêm
│   │                            #   `try { await offerService.triggerForSlot(result.slotId); }
│   │                            #   catch (e) { console.error(e); }` — không đổi response/status
│   └── doctors.routes.js       # SỬA (bounded) — trong handler PUT /slots/:id, sau
│                                #   `const updated = await slotService.updateSlot(...)`, nếu
│                                #   `updated.status === "available"` thì thêm cùng kiểu try/catch
│                                #   gọi `offerService.triggerForSlot(updated.id)` — dùng `updated.id`
│                                #   thực tế (không dùng `req.params.id`) để đúng hành vi ngay cả khi
│                                #   gặp HT-GAP-07 (id trong body ghi đè id trên path)
└── utils/validate.js            # không đổi

server.js                        # SỬA (bounded) — mount 2 router mới; trong start(), sau
                                  #   `await migrateAndSeed()`, gọi
                                  #   `setInterval(() => offerService.sweepExpiredOffers(), 30000)`
                                  #   — CHỈ trong start(), nên tests (không gọi start()) không bị ảnh hưởng

tests/api.test.js                 # không đổi — 14 test hiện có phải tiếp tục xanh (xác nhận ở quickstart.md §6)
```

**Structure Decision**: Giữ đúng cấu trúc phân lớp hiện có (route → service → repository, không
tách dự án mới). Hai service mới (`waitlistService`, `offerService`) đứng ngang hàng với
`appointmentService`/`slotService` đã có, không phụ thuộc vào nhau theo chiều ngang (Nguyên tắc
III) — điểm nối duy nhất giữa luồng cũ và Offer Engine nằm ở tầng route, nơi route được phép gọi
nhiều service độc lập theo trình tự.

## Complexity Tracking

*Không có vi phạm Constitution Check nào cần biện minh ở bảng này — xem lý do chi tiết trong
`research.md` §2 cho các quyết định thiết kế có đánh đổi (ví dụ: `offerService` tự lặp lại một
đoạn ngắn logic đặt lịch bằng repository thay vì gọi `appointmentService.bookAppointment`, để
không vi phạm Nguyên tắc III) — các đánh đổi này được ghi lại rõ ràng nhưng không phải là "vi phạm
constitution", nên không thuộc phạm vi bảng này.*

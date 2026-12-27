<!--
Sync Impact Report
==================
Version change: 1.1.0 → 1.2.0 (MINOR — cập nhật phạm vi bảo vệ theo hiện trạng sau 001-waitlist-management)
Modified sections:
- Principle I: mở rộng từ 16 endpoint / 14 test gốc lên 24 endpoint hiện có (16 gốc + 8 waitlist/offers) và toàn bộ lưới hồi quy (`tests/api.test.js`, `tests/regression/*.test.js`, `tests/waitlist.test.js`, `tests/e2e/*.spec.js`).
- Ràng buộc kỹ thuật bổ sung: ghi nhận `@playwright/test` là devDependency cho E2E (giữ nguyên Nguyên tắc II: không thêm runtime dependency ngoài `express`/`pg`).
- Governance cho mã do AI sinh (Gate 2): bổ sung `npm run test:trace` (bắt buộc trong CI & pre-push) và `npm run test:e2e` (khi chạm UI).
Source: cập nhật `context/boi-canh-chung/` v0.2, `.github/workflows/ci.yml`, `package.json`.
Follow-up TODOs: none.

--- Báo cáo v1.1.0 (giữ nguyên để truy vết) ---
Sync Impact Report
==================
Version change: 1.0.0 → 1.1.0 (MINOR — thêm mục mới, không đổi nguyên tắc I–VIII)
Added sections: "Governance cho mã do AI sinh" (3 hard gate + 5 mục kiểm bắt buộc trước khi merge)
Source: quy trình review Human-AI (HARD GATE 1–3),
        checklist governance AI (G1, G2, G3, G5, G8)
Modified principles: none. Removed sections: none.
Templates requiring updates:
- .specify/templates/plan-template.md — ⚠ pending manual check (Constitution Check nên nhắc mục Governance cho mã do AI sinh)
- .specify/templates/tasks-template.md — ⚠ pending manual check (cần task chạy analyze lại trước merge)
Follow-up TODOs: none.

--- Báo cáo v1.0.0 (giữ nguyên để truy vết) ---
Sync Impact Report
==================
Version change: [template, unratified] → 1.0.0
Rationale: Initial ratification. The constitution file previously contained only unfilled
template placeholders (no prior principles were ever adopted), so this is the first concrete
version rather than an amendment — MAJOR 1.0.0 per semantic versioning for initial adoption.

Modified principles: none (first fill of the template; no renames)

Added sections:
- Core Principles I–VIII (Không phá hợp đồng đang chạy; Không thêm dependency runtime; Kiến
  trúc phân lớp, không nhảy tầng; SQL thuần, tham số hóa, không ORM; Đổi trạng thái đồng thời
  phải an toàn; Không quy tắc nghiệp vụ nào thiếu mã và nguồn quyết định; Tài liệu trước, code
  sau; Kiểm thử từ tiêu chí chấp nhận, không từ code)
- Ràng buộc kỹ thuật bổ sung (stack cố định, xác thực demo + quyền sở hữu ở tầng service, lỗi
  tiếng Việt không lộ SQL, seed idempotent không ghi đè)
- Cách áp dụng khi viết yêu cầu, thiết kế hoặc task mới (định nghĩa "xong", thứ tự ưu tiên khi
  mâu thuẫn với tài liệu khác)
- Governance (quy trình sửa đổi, chính sách versioning, kỳ vọng rà soát tuân thủ)

Removed sections: none

Templates requiring updates:
- .specify/templates/plan-template.md — ⚠ pending manual check (Constitution Check gate should
  reference principles I–VIII by name; not modified by this command per scope guard)
- .specify/templates/spec-template.md — ⚠ pending manual check (no direct constitution
  references expected, but confirm no stale assumptions)
- .specify/templates/tasks-template.md — ⚠ pending manual check (task categorization should
  allow surfacing [CẦN XÁC NHẬN] items per Principle VI)
- .claude/commands/*, .specify/scripts/* — not inspected; out of scope for this command

Follow-up TODOs:
- None. All placeholders resolved from context/boi-canh-chung/10-nguyen-tac-va-rang-buoc.md
  and repo inspection (README.md, package.json). RATIFICATION_DATE set to the date this
  constitution was first ratified in this repo (today), since no earlier ratification date
  exists anywhere in the project history.
-->

# MedBook Constitution

## Core Principles

### I. Không phá hợp đồng đang chạy
24 endpoint hiện có (16 endpoint gốc + 8 endpoint waitlist/offers) PHẢI giữ nguyên request,
response và mã lỗi. Thay đổi chỉ được **thêm** endpoint mới, không sửa hợp đồng endpoint cũ.
Toàn bộ lưới kiểm thử hiện có (`tests/api.test.js` 14 test gốc, `tests/regression/*.test.js`
107 test, `tests/waitlist.test.js` 33 test, `tests/e2e/*.spec.js` 34 test) PHẢI luôn xanh; một
phần việc không giữ được các bộ test này xanh thì coi như chưa xong, bất kể phần mới đã đúng
đến đâu.

*Lý do:* đây là bản demo dạy học, không có môi trường thử riêng; hỏng hệ thống đang chạy là hỏng
buổi học. Nguồn: `K-10`, `HT-API-01…16`, `WL-API-01…04`, `OF-API-01…04`.

### II. Không thêm dependency runtime
Chỉ dùng `express` và `pg`. Thêm bất kỳ thư viện runtime nào — kể cả để tiện — là thay đổi một
quyết định kiến trúc, PHẢI được ghi lại và giải thích rõ trong tài liệu thiết kế, không được tự
quyết ở mức một phần việc nhỏ.

*Lý do:* dự án cam kết chạy bằng một lệnh `docker compose up`, không có bước build, không có ma
trận tương thích để bảo trì. Nguồn: `K-08`, `K-09`.

### III. Kiến trúc phân lớp, không nhảy tầng
Route chỉ nhận và trả HTTP rồi gọi service; route KHÔNG viết SQL hay chứa luật nghiệp vụ. Service
chứa luật nghiệp vụ và giao dịch; service KHÔNG đụng đối tượng request/response. Repository chỉ
chứa SQL tham số hóa; repository KHÔNG quyết định mã HTTP hay chứa luật nghiệp vụ. Service KHÔNG
được gọi service khác — chỉ gọi xuống repository, để tránh vòng phụ thuộc.

*Lý do:* bốn endpoint hiện có gọi thẳng repository từ route là một sai lệch đã biết, không phải
mẫu để nhân rộng. Nguồn: `K-06`, `HT-GAP-20`.

### IV. SQL thuần, tham số hóa, không ORM
Mọi câu lệnh SQL PHẢI dùng tham số (`$1, $2, …`). Nối chuỗi giá trị người dùng vào SQL bị từ chối
ngay khi rà soát, không có ngoại lệ. Không đưa ORM hay query builder vào dự án.

*Lý do:* đơn giản, minh bạch cho mục đích giảng dạy, và tránh lớp trừu tượng che giấu lỗi tiêm
SQL. Nguồn: `K-01`.

### V. Đổi trạng thái đồng thời phải an toàn
Mọi thao tác đổi `slots.status` PHẢI nằm trong một giao dịch, dùng khóa dòng trước khi đọc và
ghi. Mọi phép chuyển trạng thái đơn lẻ khác PHẢI dùng câu lệnh cập nhật có điều kiện (đổi khi đúng
trạng thái nguồn, trả về dòng đã đổi), không đọc-rồi-ghi. Ràng buộc nghiệp vụ sống còn PHẢI có một
chỉ mục duy nhất (unique index) ở cơ sở dữ liệu làm lớp phòng thủ cuối — không chỉ dựa vào kiểm
tra ở tầng service.

*Lý do:* việc sửa slot hiện tại kiểm tra rồi ghi ở hai câu lệnh riêng, không giao dịch, để lại một
khe hở đồng thời thật; không được lặp lại lỗi này ở phần việc mới. Nguồn: `K-04`, `HT-GAP-10`.

### VI. Không quy tắc nghiệp vụ nào thiếu mã và nguồn quyết định
Mọi quy tắc nghiệp vụ PHẢI có một mã ổn định, một nguồn quyết định (ai, khi nào, dựa trên gì), và
một thành phần chịu trách nhiệm duy nhất. Mã chỉ cấp một lần; loại bỏ thì đánh dấu bỏ, không xóa
mã. Khi thiếu thông tin để quyết một quy tắc, PHẢI dừng lại, gắn nhãn `[CẦN XÁC NHẬN]`, và nêu rõ:
thiếu gì, vì sao quan trọng, ai nên trả lời — không được tự đặt ra quy tắc rồi trình bày như đã
chốt.

*Lý do:* đây là điểm dễ tự bịa nhất khi đặc tả còn mơ hồ (ví dụ thứ tự ưu tiên chọn bệnh nhân), và
một quy tắc bịa ra mà không ai chịu trách nhiệm là quy tắc không tin được. Nguồn: `NT-02`,
`NT-03`.

### VII. Tài liệu trước, code sau
Phát hiện tài liệu (yêu cầu hoặc thiết kế) sai hoặc thiếu trong lúc viết code PHẢI dừng lại, sửa
tài liệu và đưa qua đúng cổng xác nhận của nó trước, rồi mới sửa code theo tài liệu đã sửa. KHÔNG
được sửa code cho "đúng ý" rồi để tài liệu lệch lại phía sau.

*Lý do:* đây chính là điểm đứt gãy thông tin mà buổi đầu tiên của case study chỉ ra là nguyên nhân
khiến việc rà soát tốn gấp đôi thời gian. Nguồn: `NT-05`.

### VIII. Kiểm thử từ tiêu chí chấp nhận, không từ code
Mỗi tiêu chí chấp nhận PHẢI có ít nhất một ca kiểm thử trỏ đúng về nó; ca kiểm thử được viết để
chứng minh tiêu chí, không được viết bằng cách quan sát code rồi mô tả lại hành vi của nó. Luồng
nào chạm tới ràng buộc duy nhất ở cơ sở dữ liệu PHẢI có kiểm thử đồng thời (nhiều yêu cầu cùng
lúc).

*Lý do:* 3 trong 16 quy tắc của hệ thống hiện có không có kiểm thử nào bảo vệ, 9 quy tắc chỉ được
bảo vệ một phần — "kiểm thử cũ vẫn xanh" là một bảo đảm yếu nếu không chủ động lấp khoảng trống
này ở phần việc mới. Nguồn: `NT-08`, `09-truy-vet.md`.

## Ràng buộc kỹ thuật bổ sung

Ngăn xếp cố định: Node.js 20, Express 4, PostgreSQL 16, giao diện HTML/CSS/JavaScript thuần (ES
module, không framework, không bước build). DevDependency cho kiểm thử chỉ gồm `eslint` và
`@playwright/test` (E2E); không thêm runtime dependency ngoài `express` và `pg`.

Xác thực là **xác thực demo có chủ ý yếu** (một header chứa mã người dùng, giả mạo được) — không
thay bằng cơ chế xác thực thật trong phạm vi bài tập; bù lại, mọi kiểm tra **quyền sở hữu dữ liệu**
(ví dụ "mục này có phải của người đang gọi không") PHẢI nằm ở tầng service, không được dựa vào vai
trò hay vào header để đảm bảo an toàn.

Thông báo lỗi PHẢI bằng tiếng Việt, ngắn, không lộ câu lệnh SQL, tên bảng hay dấu vết kỹ thuật —
lỗi hệ thống hiện tại lộ nguyên văn thông báo của cơ sở dữ liệu là một sai lệch đã biết và không
được nhân rộng sang phần việc mới.

Việc khởi tạo và nạp dữ liệu mẫu (migrate/seed) PHẢI chạy lại được nhiều lần mà không lỗi, và
KHÔNG BAO GIỜ được ghi đè dữ liệu do người dùng (hoặc một phiên chạy trước) đã tạo ra — cách nạp
dữ liệu mẫu hiện tại từng gây ra lỗi khởi động lại thật; phần việc mới không được lặp lại kiểu ghi
đè này.

## Cách áp dụng khi viết yêu cầu, thiết kế hoặc task mới

Thư mục `context/boi-canh-chung/` là nguồn sự thật về hệ thống đang chạy, có dẫn chứng dòng code,
và PHẢI được đọc trước khi thiết kế bất kỳ phần nào chạm vào luồng đặt lịch, hủy lịch, hoặc trạng
thái slot.

Một phần việc chỉ coi là xong khi: không thêm dependency runtime ngoài `express`/`pg`; 14 test cũ
vẫn xanh; mọi quy tắc được giao có vị trí hiện thực và kiểm thử tương ứng; kiểm tra quyền sở hữu ở
tầng service đã có kiểm thử; và mọi giả định trong lúc làm đã được xác nhận hoặc ghi lại thành
`[CẦN XÁC NHẬN]` — không được để ngầm định.

Tài liệu này có hiệu lực cao hơn các tài liệu tham khảo khác trong repo khi có mâu thuẫn về các
ràng buộc bất biến nêu trên; các tài liệu khác vẫn là nguồn đúng cho chi tiết nghiệp vụ và thiết
kế không được nêu ở đây. Vi phạm một nguyên tắc PHẢI được giải thích rõ lý do và phương án đơn
giản hơn đã bị bỏ qua vì sao — không được vi phạm âm thầm.

## Governance cho mã do AI sinh

Mã, test hoặc tài liệu do AI sinh chỉ được merge vào `main` khi qua đủ 3 hard gate:

1. **Gate 1 — Analyze:** `/speckit-analyze` không còn finding CRITICAL/HIGH trước khi `/speckit-implement`.
2. **Gate 2 — Test:** `npm test`, `npm run lint`, `npm run test:trace` (và `npm run test:e2e` nếu chạm UI) đều xanh; `tests/api.test.js` (14 test gốc) và `tests/regression/` không bị sửa/xóa lén.
3. **Gate 3 — Pre-merge:** checklist trước merge đạt 100% "Yes"; còn một mục "No" thì không merge.

Năm mục kiểm bắt buộc (mỗi mục trả lời được Yes/No bằng lệnh hoặc file):
- **G1:** mọi tiêu chí chấp nhận có ít nhất một test trỏ về (`AC-x.y`).
- **G2:** mọi business rule có mã ổn định và nguồn quyết định; chỗ thiếu gắn `[CẦN XÁC NHẬN]`.
- **G3:** mọi kiểm tra quyền sở hữu nằm ở tầng service và có test trả 403.
- **G5:** hook vào endpoint cũ có test chứng minh response cũ không đổi.
- **G8:** tài liệu được sửa trước code; analyze chạy lại sau implement.

Báo cáo của AI (review, test) PHẢI nêu rõ phần không kiểm tra được; khẳng định "đã chạy" phải kèm lệnh và đầu ra.

## Governance

Hiến pháp này có hiệu lực cao hơn mọi quy ước, mẫu (template) hay thói quen viết code khác trong
repo. Mọi spec, plan, task hoặc PR PHẢI tự kiểm tra tuân thủ tám nguyên tắc ở trên trước khi coi
là sẵn sàng rà soát; vi phạm phải được nêu rõ cùng lý do và phương án đơn giản hơn đã bị bỏ qua.

**Sửa đổi:** Thay đổi hiến pháp (thêm/sửa/xóa nguyên tắc hoặc ràng buộc) PHẢI đi qua
`/speckit-constitution`, kèm Sync Impact Report liệt kê phần đã đổi và các template/artefact phụ
thuộc cần rà soát lại. Không sửa trực tiếp file này bằng tay ngoài quy trình đó.

**Chính sách versioning (semantic versioning):**
- MAJOR: gỡ bỏ hoặc định nghĩa lại một nguyên tắc theo hướng không tương thích với các quyết định
  đã chốt trước đó.
- MINOR: thêm nguyên tắc mới hoặc mở rộng đáng kể một ràng buộc hiện có.
- PATCH: diễn đạt lại cho rõ, sửa lỗi chính tả, hoặc tinh chỉnh không đổi nghĩa.

**Rà soát tuân thủ:** Mỗi lần `/speckit-plan` hoặc `/speckit-tasks` chạy cho một tính năng mới,
PHẢI đối chiếu kết quả với tám nguyên tắc ở trên (Constitution Check). Mọi sai lệch phải được ghi
lại kèm lý do trong tài liệu thiết kế của tính năng đó, không được âm thầm bỏ qua.

**Version**: 1.2.0 | **Ratified**: 2026-10-09 | **Last Amended**: 2026-12-25

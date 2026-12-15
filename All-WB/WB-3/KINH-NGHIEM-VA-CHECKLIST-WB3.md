# Kinh Nghiệm Từ Các Buổi Thuyết Trình Trước & Kế Hoạch Hành Động Cho WB-3

Tài liệu này tổng hợp các lỗi phổ biến khiến nhiều nhóm bị đánh giá **Không đạt (Fail)** trong hai buổi review/thuyết trình (02/12 và 09/12), nguyên nhân cốt lõi và các bước cần làm để thực hiện **WB-3** đúng chuẩn **Spec-Driven Development (SDD)** với **SpecKit**.

---

## 1. Các nhóm trước bị cô giáo nhắc nhở những gì & Lý do?

| # | Vấn đề bị nhắc nhở | Biểu hiện thực tế của các nhóm | Lý do / Hậu quả |
| :--- | :--- | :--- | :--- |
| **1** | **Làm Spec đối phó, hiểu sai bản chất SDD** | Chỉ có `constitution` (8 nguyên tắc) mà thiếu đặc tả yêu cầu (`requirement`, `user story`, `AC`, `business rules`) cho tính năng mới; hoặc viết spec chỉ để nộp bài; hoặc slide chỉ liệt kê task prompt cho AI. | AI không có khung ràng buộc nên tự suy diễn logic (**"bóc túi mù"**). Người làm không dùng spec để dẫn dắt code mà vẫn làm theo thói quen cũ. |
| **2** | **Thiết kế kiến trúc quá chung chung** | Chỉ liệt kê thành phần bị ảnh hưởng ở mức tên thư mục (vd: `service`, `repository`), không chỉ rõ file, API, hay DB. | AI dễ tự tạo file mới, viết trùng lặp (duplicate) code, hoặc sửa sai chỗ khiến module mới không thể tích hợp chạy được. |
| **3** | **Tách rời ngữ cảnh hệ thống cũ** | Chỉ đưa spec của tính năng mới vào cho AI mà bỏ qua spec hệ thống cũ; không phân tích tác động của Business Rules mới lên Business Rules cũ và các bảng DB hiện có. | Dễ làm gãy logic nghiệp vụ cũ, xung đột dữ liệu, hoặc tạo ra một tính năng rời rạc không khớp với hệ thống MedBook đang chạy. |
| **4** | **Business Rules mơ hồ hoặc "chỉ viết trên giấy"** | Định nghĩa rule không đủ rõ để AI hiểu (vd: không làm rõ "không chọn bác sĩ bất kỳ" = ưu tiên cao nhất); hoặc có rất nhiều rule nhưng **rule trọng điểm nhất** lại không implement trong code (giả định/sinh ngẫu nhiên). | AI tự quyết định sai nghiệp vụ. Cô giáo nhấn mạnh: **Đã định nghĩa Business Rule trong spec thì bắt buộc phải có code implement nó, và phải chỉ rõ implement ở hàm nào.** |
| **5** | **Sinh Test từ Code thay vì từ Acceptance Criteria (AC)** | Dùng AI sinh unit test dựa trên chính source code AI vừa viết, hoặc chỉ test theo đầu API; thiếu bảng truy vết ngược `Test Case → User Story / AC`. | Test luôn "xanh hết" nhưng chỉ đo độ phủ câu lệnh (coverage), **không kiểm chứng được hành vi nghiệp vụ** khách hàng cần → lên production vẫn lỗi. |
| **6** | **Code không chạy được, làm thiếu phạm vi, không làm chủ logic** | Demo không vào được hệ thống; chưa gen xong code; chỉ làm 1 phần nhỏ (1 task/1 user story); lúng túng khi cô hỏi sâu vì không biết AI đã sửa gì bên trong. | **Chức năng không chạy được hoặc requirement không đầy đủ = Không có điểm.** |

---

## 2. Tôi cần cải thiện những gì?

1. **Thay đổi tư duy từ "Prompt để code" sang "Spec dẫn dắt code":**
   - Không nhảy thẳng vào bảo AI viết code hay sinh slide. Mọi logic nghiệp vụ, luồng xử lý, trường hợp biên phải được chốt rõ trong Spec trước.
2. **Nắm chắc tác động lên hệ thống hiện có:**
   - Luôn đối chiếu `medbook/context` và spec cũ (`HT-BR`, schema DB cũ, API cũ) trước khi thiết kế tính năng mới.
3. **Kiểm soát AI bằng Context Engineering & Ràng buộc chặt:**
   - Không nhồi cả repo vào AI (gây tràn context/nhiễu). Chỉ trích xuất **Task-specific Context** (`dev-context.md`, `qa-context.md`) vừa đủ cho từng task.
   - Bắt buộc AI đọc code thật và dẫn nguồn (`file:line`), không cho phép AI tự bịa rule hay tự suy đoán.
4. **Làm chủ code & kiểm thử thực chất:**
   - Hiểu rõ AI đã thêm/sửa file nào, hàm nào implement Business Rule nào.
   - Viết/sinh test xuất phát từ **Acceptance Criteria (Given–When–Then)**, không sinh test từ code.

---

## 3. Tôi cần làm gì cho WB-3? (Checklist hành động)

### Giai đoạn 1: Chuẩn bị Spec Package đầy đủ (AI-Ready)
- [ ] Rà soát đủ các tài liệu cốt lõi:
  - `constitution.md`: 8 nguyên tắc bất biến (không phá vỡ API contract cũ, không tự bịa business rule, giữ nguyên stack Node.js 20 / Express 4 / PostgreSQL 16 / `pg` SQL thuần / Vanilla JS, **không thêm runtime dependency mới**).
  - `spec.md`: User Stories, Functional Requirements (FR), Business Rules (đối chiếu rõ rule cũ `HT-BR` vs rule mới), Acceptance Criteria dạng **Given–When–Then** (bao phủ đủ happy path, alternative, edge case, timeout, conflict) và `Clarifications`.
  - `plan.md`, `research.md`, `data-model.md`, `contracts/`: Chỉ rõ **đến mức file cụ thể** cần thêm/sửa, **API contract** giữ nguyên/thêm mới, và **DB migration**.

### Giai đoạn 2: Tuân thủ chốt chặn SpecKit trước khi code
- [ ] Kiểm tra và tick `[x]` toàn bộ các mục trong `checklists/*.md` **dựa trên bằng chứng đối chiếu thực tế** (lệnh `/speckit-implement` sẽ chặn nếu chưa tick hết).
- [ ] Chạy `/speckit-analyze` để đối chiếu chéo `spec.md`, `plan.md`, `tasks.md`, `constitution.md` và **xử lý dứt điểm mọi lỗi mức `CRITICAL`** trước khi viết code.

### Giai đoạn 3: Implement theo từng Task nhỏ & Làm chủ logic
- [ ] Chia nhỏ từng coding task độc lập để AI thực hiện theo từng đợt (không giao làm cả feature một lần).
- [ ] Ghi nhận rõ ràng: **Mỗi Business Rule được implement ở `file:function` nào**.
- [ ] Chạy `/speckit-converge` ở cuối bước dev để đảm bảo code không bị thiếu task nào so với spec/plan.

### Giai đoạn 4: Testing, Code Review & QA chuẩn mực
- [ ] **Unit Test từ AC:** Sinh test từ AC & Business Rules; lập bảng truy vết **`AC → Test Case`** trong `unit-test-report.md`.
- [ ] **Kiểm thử Concurrency & Edge Cases:** Test các tình huống đồng thời (vd: 2 bệnh nhân cùng nhận 1 slot, dùng transaction + `SELECT ... FOR UPDATE`), hết hạn (timeout), danh sách chờ trống, múi giờ UTC...
- [ ] **Regression Test:** Chạy lại toàn bộ **14 regression tests hiện có** để chứng minh không làm hỏng tính năng cũ.
- [ ] **Code Review (`review-report.md`):** Review trên `git diff main` theo 8 nguyên tắc constitution và bảo mật (SQL injection, phân quyền, race condition), phân loại rõ `FIX NOW / TECH DEBT` để Human quyết định.
- [ ] **Quality Gate (`quality-gate.md` / `development-handoff.md`) & QA Reports:** Chỉ kết luận `PASS` khi có bằng chứng test chạy xanh thực tế, lint pass, `package.json` không thêm dependency.

### Giai đoạn 5: Chuẩn bị Demo & Thuyết trình
- [ ] Đảm bảo hệ thống **chạy được thực tế** (start server, thao tác UI/API mượt mà không lỗi, chuẩn bị mic/môi trường ổn định).
- [ ] Chuẩn bị slide đi đúng **khung trình bày 5 phút bắt buộc**:
  - **Activity 1:** Task đã chọn → Implementation Summary (file sửa/thêm) → Verification (Unit Test & Code Review) → Human–AI Collaboration → Quality Gate Decision.
  - **Activity 2:** QA Strategy (loại test & lý do) → QA Findings (defects quan trọng) → Human–AI Collaboration → QA Assessment (mức độ sẵn sàng & lý do).

---

## 4. Bổ sung chi tiết đặc thù cho Workshop 3 (Kiểm tra chéo từ NotebookLM)

### A. Lưu ý thêm từ các nhóm review trước
- **Nhóm 7 (09/12):** Bị yêu cầu mở file spec thực tế để chứng minh làm spec trước rồi mới define task và code; phải chứng minh được mỗi unit test ánh xạ ngược về AC nào.
- **Nhóm 15 (09/12):** Khi demo trực tiếp bị lúng túng **không biết tính năng mới nằm ở màn hình/giao diện nào** vì không nắm logic AI đã sửa.
- **Nhóm 3 (09/12):** Test thiên về Happy Path (thiếu Exception Path/xử lý xung đột) và gặp sự cố kỹ thuật lúc demo.

### B. Lưu ý kỹ thuật & 8 file bàn giao Activity 1 → Activity 2
- **Deadlock khi chạy `node --test`:** `node --test` chạy các file test **song song trên cùng một DB** nên dễ gây deadlock. Phải tìm nguyên nhân gốc rễ, **nghiêm cấm** xóa test, nới lỏng assertion, hoặc sửa hành vi của **14 regression test hiện có**.
- **Múi giờ UTC (`HT-GAP-23`):** Server chạy theo UTC và khung giờ khám không lưu múi giờ, nên mọi rule dạng *"còn bao lâu nữa đến lịch hẹn"* phải test rất kỹ.
- **Giữ nguyên tên 8 file đầu ra** bàn giao cho Activity 2: `task-plan.md`, `dev-context.md`, `coding-log.md` (ghi sau **mỗi** batch, không xóa batch cũ), `unit-test-report.md`, `review-report.md` (phải chỉ ra `≥ 3` vấn đề + `file:line` + `FIX NOW / TECH DEBT`, không sửa code trước khi Human điền `Decision`), `api-specification.md` (lấy code làm chuẩn, ghi cả API cũ bị đổi hành vi), `dev-handoff.md`, `quality-gate.md` (đánh giá đủ 7 tiêu chí kèm bằng chứng).

### C. Quy trình 5 bước Activity 2 (AI-Assisted QA & Release Readiness)
1. **`qa-context.md`:** Chỉ tổng hợp Scope, Components Under Test, Critical BR/AC, High-Risk Areas, Strategy (chưa thiết kế test case ở bước này).
2. **`test-scenarios.md`, `test-data.md`, `test-execution-report.md`:** Chỉ chọn loại test phù hợp với `QA Scope` (API / Integration / E2E).
3. **`test-analysis-report.md`:** Phân tích Pass/Fail, logs, root cause, mức độ (`Critical/High/Medium/Low`). Lưu ý: *"Test Fail chưa chắc do source code"* (kiểm tra cả test data & môi trường), và **chưa kết luận Release Readiness** ở bước này.
4. **`qa-assessment.md`:** Đối chiếu trạng thái từng AC/BR kèm bằng chứng; Human quyết định cuối: `Ready for Next Stage` / `Ready with Known Risks` / `Not Ready`.
5. **QA Handoff & Release Readiness:** Chốt `Ready for Release` / `Release with Accepted Risks` / `Not Ready for Release` (quyết định thuộc về **Human**).

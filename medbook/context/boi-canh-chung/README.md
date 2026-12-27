# Bối cảnh chung — MedBook (hiện trạng mới nhất từ code)

> **Mã:** CTX-HT · **Phiên bản:** v0.2 · **Cập nhật:** 2026-12-25 (từ bản Day 1 v0.1 ngày 2026-09-28)
> **Trạng thái:** Bối cảnh chung hiện hành · suy ngược từ code thực tế trong `medbook/` · không phải sản phẩm nộp
> **Nguồn:** toàn bộ mã nguồn `medbook/` (`server.js`, `src/`, `public/`, `tests/`, `scripts/`, `.github/`, cấu hình) · đã bao gồm tính năng `001-waitlist-management` và bộ kiểm thử hồi quy/E2E.

---

## 1. Đây là gì

Bộ tài liệu mô tả MedBook **đúng như trạng thái code hiện hành**, viết ngược từ mã nguồn: hệ thống làm gì, theo quy tắc nào, dữ liệu và API ra sao, thành phần nào lo việc gì, đâu là chỗ còn thiếu hoặc sai. Phiên bản v0.2 đã cập nhật bổ sung toàn bộ phần **Quản lý danh sách chờ & Offer Engine (`001-waitlist-management`)**, bộ **test hồi quy API / E2E Playwright** và **cổng truy vết (`check-traceability.js`)**.

Nó **không** phải yêu cầu do ai đặt ra. Code cho biết hệ thống **đang làm gì**, không cho biết nó **nên** làm gì. Vì vậy bộ này tách hai loại:

| Loại | Ở đâu | Nghĩa |
| --- | --- | --- |
| **Luật có chủ ý** | `02-quy-tac-nghiep-vu.md` | Có trong code **và** được xác nhận bằng tài liệu dự án, test hoặc chú thích của tác giả |
| **Hành vi ngẫu nhiên, thiếu sót, lỗi** | `08-khoang-trong.md` | Xảy ra thật nhưng không có căn cứ là ý định. **Không** được coi là luật |

Chỗ nào ý định không rõ đều ghi `[CẦN XÁC NHẬN]` hoặc nằm ở `08-`. Bộ này **không phân xử** và không đòi ai quyết định: nó chỉ cho người dùng sau biết hệ thống thật đang như thế nào.

## 2. Cách suy ra và độ tin cậy

1. Đọc toàn bộ mã nguồn (`server.js`, `src/`, `public/`, `tests/`, cấu hình), ghi dòng làm bằng chứng.
2. Chạy ứng dụng (`docker compose up --build`).
3. **Chạy thử hơn 30 hành vi** trên một bản ứng dụng tách biệt với cơ sở dữ liệu tạm (không đụng ứng dụng đang chạy).
4. Chạy thử seed trên cơ sở dữ liệu tạm khác để kiểm chứng hành vi khởi động lại.
5. Đối chiếu với tài liệu trong repo (`doc/prod.md`, `data-model.md`, ADR) và với đề bài WB-2.

| Ký hiệu | Nghĩa |
| --- | --- |
| `Code` / `tệp:dòng` | Đọc thấy trong mã nguồn tại dòng đó (tính từ `source-code/`) |
| `Test` | Có test trong `tests/api.test.js` (kèm dòng) |
| `Probe` | Đã chạy thật ngày 2026-09-28 và quan sát kết quả |
| `UI` | Đọc từ mã giao diện; **chưa mở trình duyệt để bấm** |
| `Suy ra` | Suy luận, chưa kiểm chứng |

## 3. Danh mục

| File | Nội dung |
| --- | --- |
| `01-pham-vi-va-boi-canh.md` | Hệ thống làm gì, cho ai; chức năng **có** và **không có**; công nghệ; màn hình; dữ liệu mẫu |
| `02-quy-tac-nghiep-vu.md` | **HT-BR-01 … 16** (cốt lõi) + **WL-BR / OF-BR** (danh sách chờ & đề xuất) |
| `03-user-story-va-tieu-chi.md` | **HT-US-01 … 14**, **HT-AC** (54 tiêu chí) + **WL-US / AC** (danh sách chờ & đề xuất) |
| `04-du-lieu.md` | **HT-ENT-01 … 08** — 8 bảng, chỉ mục, vòng đời, dữ liệu mẫu, cách seed chạy |
| `05-api.md` | **HT-API-01 … 16** + **8 endpoint danh sách chờ & đề xuất** (tổng 24 endpoint) |
| `06-thanh-phan-va-luong.md` | **HT-CMP-01 … 28** + các thành phần waitlist/offer, sweeper, hook sau commit |
| `07-phi-chuc-nang-va-cau-hinh.md` | Cấu hình (`OFFER_TTL_MINUTES`, `OFFER_SWEEP_INTERVAL_MS`), bảo mật, đồng thời, múi giờ, CI 4 job |
| `08-khoang-trong.md` | **HT-GAP-01 … 24** — lỗi, thiếu sót, rủi ro (cập nhật các mục đã lấp/sửa) |
| `09-truy-vet.md` | Quy tắc ↔ code ↔ test (14 legacy + 107 regression + 33 waitlist + 34 E2E; `54/54 AC`, `16/16 BR`) |
| `10-nguyen-tac-va-rang-buoc.md` | 8 nguyên tắc và ràng buộc bất biến, ràng buộc **mọi** yêu cầu, thiết kế, task viết thêm — không riêng tính năng nào |

**Thứ tự đọc:** `01` → `02` → `08` → `09` → `10`. Muốn dùng làm bối cảnh cho một task: `05`, `06`, `04`, `10`.

## 4. Mã

Tiền tố `HT-` (hiện trạng) để **không trùng** với các mã của tính năng mới ở WB-2 (`BR-xx`, `US-xx`, `AC-xx.y`, `API-xx`, `ENT-xx`, `CMP-xx`). Mã chỉ cấp một lần; bỏ một mục thì đánh `[BỎ]`, giữ mã.

`HT-BR` quy tắc · `HT-US` story · `HT-AC` tiêu chí · `HT-ENT` thực thể · `HT-API` endpoint · `HT-CMP` thành phần · `HT-GAP` khoảng trống.

## 5. Điều đáng biết nhất (đọc trước khi làm gì tiếp)

| # | Phát hiện | Mục |
| ---: | --- | --- |
| 1 | **Khởi động lại có thể làm ứng dụng không lên được**, và hoàn tác thao tác của người dùng trên dữ liệu mẫu (đã tái hiện) | HT-GAP-01, 02 |
| 2 | **Không có luật "một bệnh nhân không đặt hai lịch trùng giờ"** — đề bài WB-2 nói có, code không có (đã tái hiện) | HT-GAP-03 |
| 3 | **Đề bài WB-2 mô tả hiện trạng có "đổi lịch", "thông báo", Admin — hệ thống không có** | HT-GAP-21 |
| 4 | **Múi giờ:** máy chủ chạy UTC, giờ slot không kèm múi giờ — mọi luật dựa trên "còn bao lâu tới giờ khám" sẽ lệch | HT-GAP-23 |
| 5 | **3 trong 16 quy tắc không có test nào bảo vệ, 9 chỉ được bảo vệ một phần** — "14 test cũ xanh" là bảo đảm yếu | `09-truy-vet.md` §1 |
| 6 | Lỗi 500 lộ nguyên văn thông báo PostgreSQL; `id` trong body ghi đè `id` trên đường dẫn ở `PUT /api/slots/:id` | HT-GAP-06, 07 |

## 6. Lưu ý về các tài liệu dễ nhầm

`source-code/doc/specs/` (11 file, gồm `waitlist-feature.md`) và các đoạn nhắc nhánh `day03` trong `HUONG-DAN-CHAY.md` mô tả tính năng **chưa có trong code này**. Bộ hiện trạng **không** dùng chúng làm nguồn. Các tài liệu hợp lệ của Day 1 là `doc/prod.md`, `doc/data-model.md`, `doc/backend-flows.md`, `doc/cicd.md` và `doc/adr/001–007` — đã đối chiếu, xem `07-phi-chuc-nang-va-cau-hinh.md` §9.

## 7. Dùng bộ này thế nào ở các WB sau

| WB | Dùng để |
| --- | --- |
| **WB-1** | Đầu vào **IN-09**: bằng chứng cho Artifact Map và điểm đứt gãy |
| **WB-2** | Thay `00-boi-canh/01-he-thong-hien-tai.md` bằng bản có dẫn chứng dòng; `08-khoang-trong.md` là nguồn cho các mục R-xx; `HT-BR` là "luật đã có" mà `BR-xx` mới không được mâu thuẫn |
| **WB-3** | `09-truy-vet.md` cho biết test nào bảo vệ gì; thêm test cho quy tắc chưa được bảo vệ **trước** khi đổi |
| **WB-4** | `08-khoang-trong.md` §3 và `09-truy-vet.md` §4 là mẫu cho phân tích "AI sai ở đâu mà test không thấy" |
| **Mọi WB** | `10-nguyen-tac-va-rang-buoc.md` áp dụng ngay, không cần đợi cổng duyệt riêng — vi phạm một nguyên tắc phải giải thích rõ lý do |

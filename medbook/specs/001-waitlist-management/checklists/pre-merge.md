# Pre-merge Checklist (mã do AI sinh): Quản lý linh hoạt danh sách chờ

**Purpose**: Cổng trước khi merge vào `main`, dựa trên constitution v1.1.0 (mục "Governance cho mã do AI sinh").
**Created**: 2026-10-09
**Feature**: [spec.md](../spec.md)
**Kết quả kiểm chứng**: chạy thật ở Bước 31–32; mục chưa đạt giữ `[ ]`.

## Hard gate 1 — Analyze

- [x] CHK001 Không còn finding CRITICAL/HIGH chưa xử lý (C1, C2, U1 đã sửa; xem Bước 32)? — Yes; còn 2 finding MEDIUM mới (xem bên dưới)
- [x] CHK002 Tài liệu được sửa trước code (my-waitlist: spec/contract sửa ở T045 rồi mới code T046)? — Yes

## Hard gate 2 — Test

- [x] CHK003 `npm test` xanh (47 test) và `npm run lint` sạch? — Yes (đã chạy)
- [x] CHK004 `tests/api.test.js` (14 test cũ) không bị sửa (`git status` không liệt kê file này)? — Yes
- [x] CHK005 Không có dependency runtime ngoài `express`/`pg` (`git diff main -- package.json` không đổi `dependencies`)? — Yes

## Mục kiểm bắt buộc (G1, G2, G3, G5, G8)

- [x] CHK006 G1 — Mọi AC (16 scenario trong spec.md) có test trỏ về `AC-x.y`? — Yes (28 test `AC-*`; bảng ở `03-testing-package.md`)
- [x] CHK007 G2 — Mọi business rule có mã và nguồn quyết định do Human chốt? — Yes: `WL-BR-02` đã trỏ về Clarifications 2026-10-09 (data-model.md)
- [x] CHK008 G3 — Kiểm tra quyền sở hữu offer/lượt đăng ký ở tầng service và có test 403? — Yes (`loadOwnedOffer`, `leaveWaitlist`; 7 chỗ assert 403)
- [x] CHK009 G5 — Hook vào endpoint cũ có test chứng minh response không đổi khi Offer Engine lỗi? — Yes cho cả hủy lịch và mở lại slot (`Principle I…` ×2)
- [x] CHK010 G8 — Analyze chạy lại sau implement không còn lệch spec ↔ code? — Yes: b4 và hook `PUT /slots` đã sửa (spec trước: Clarifications, FR-006, FR-008, AC-2.7; rồi code T049–T051)

## Khác

- [x] CHK011 Mọi ràng buộc nghiệp vụ lệch spec ↔ code đã được xử lý (sửa spec rồi sửa code)? — Yes (T049–T051)
- [x] CHK012 Đã chạy quickstart trên server thật? — Yes bằng script (§1–3, §5, file tĩnh). **Chưa** mở trình duyệt thật và chưa `docker compose up` (Docker không khả dụng)

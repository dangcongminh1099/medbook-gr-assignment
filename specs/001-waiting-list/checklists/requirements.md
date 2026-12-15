# Specification Quality Checklist: Waiting List Management

**Feature**: `specs/001-waiting-list/spec.md`

- [x] Đầy đủ Business Context, In/Out of Scope và Ràng buộc từ `constitution.md` (v1.0.0)
- [x] Bao phủ các User Stories cốt lõi (`US-01..US-11`) và tuân thủ `BR-12` (chỉ `patient` & `staff` đăng nhập)
- [x] Acceptance Criteria viết chuẩn Given–When–Then, bao phủ Happy Path, Alternative, Conflict, Exception, Timeout và Concurrency
- [x] Đã sửa `AC-01-03` (`booked` hoặc `confirmed`), bổ sung `AC-10-06` (Priority thắng FIFO), và loại trừ `rejected`/`expired` ở `AC-03-02`, `AC-03-03`
- [x] Các điểm chưa chốt được gắn nhãn `[CẦN XÁC NHẬN]` rõ ràng theo Nguyên tắc VI

# Quick Start: Waiting List (`001-waiting-list`)

## 1. Khởi động hệ thống

Từ thư mục `medbook/`:

```bash
docker compose up -d
```

Hoặc chạy trực tiếp bằng Node.js 20 (khi PostgreSQL 16 đã sẵn sàng):

```bash
npm install
npm run migrate
npm run seed
npm start
```

## 2. Biến môi trường cấu hình (tùy chọn)

Có thể cấu hình trong `.env` (nếu không đặt sẽ dùng giá trị mặc định):

- `CUTOFF_MINUTES=60` — Ngưỡng tối thiểu trước giờ khám để kích hoạt danh sách chờ.
- `OFFER_TIMEOUT_MINUTES=15` — Thời hạn phản hồi đề xuất của bệnh nhân.

## 3. Chạy kiểm thử

- **Kiểm thử hệ thống cũ (bắt buộc luôn xanh 14/14 test)**:
  ```bash
  node --test tests/api.test.js
  ```
- **Kiểm thử tính năng Danh sách chờ**:
  ```bash
  node --test tests/waitingList.test.js
  ```

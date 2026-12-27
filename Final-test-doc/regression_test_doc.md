# **Test hồi quy** 

Test hồi quy giúp kiểm tra các chức năng cũ vẫn hoạt động sau khi sửa mã. 

**Ví dụ,** khi thêm tính năng danh sách chờ(waiting list), chúng ta cần chạy lại các test kiểm tra tính năng đặt lịch, hủy lịch và mởlại khung giờđểphát hiện lỗi phát sinh. 

## **1 Chuẩn bị.** 

Cần có Node.js 20 trởlên, Git và Docker Desktop đang chạy. Dùng `node -v` , `git --version` và `docker info` đểkiểm tra. 

Mởterminal ởthư mục gốc `medbook-finalterm` . Nếu terminal đã ởtrong `medbook/` , bỏqua lệnh `cd medbook` . Chạy từng lệnh và chờlệnh trước hoàn tất. 

```
cd medbook
```

```
npm ci
docker compose up -d --wait db
docker compose exec db psql -U medbook -d medbook -c "CREATE DATABASE medbook_test;
    "
```

```
npx playwright install chromium
```

## **2 Chọn Database trước mỗi lần mởterminal mới** 

#### **Chú ý:** 

- **Hãy luôn đặt** **`DATABASE_URL` trỏtới** **`medbook_test` trước khi chạy. Cơ sởdữliệu** **`medbook` dành cho bản demo.** 

Ởthư mục `medbook/` , bật Docker Desktop và chạy lại `docker compose up -d --wait db` nếu PostgreSQL đã dừng. Sau đó chọn lệnh đúng với terminal đang dùng. 

### **Windows PowerShell** 

```
$env:DATABASE_URL = "postgres://medbook:medbook@localhost:55432/medbook_test"
```

### **Git Bash, macOS hoặc Linux** 

```
export DATABASE_URL="postgres://medbook:medbook@localhost:55432/medbook_test"
```

## **3 Chạy các bước kiểm tra** 

Chạy lần lượt trong cùng terminal đã đặt `DATABASE_URL` . Bộtest API và bộtest giao diện dùng chung `medbook_test` , nên hãy chờbộnày chạy xong rồi mới chạy bộkia. 

```
npm run lint
npm run test:trace
npm test
```

```
npm run test:e2e
```

1 

- **`npm run lint`** kiểm tra mã bằng ESLint. Khi lệnh hoàn tất mà không báo lỗi, tiếp tục bước sau. 

- **`npm run test:trace`** kiểm tra các acceptance criteria (AC) và business rule (BR) đã có test tương ứng. Lệnh cũng phát hiện test hồi quy bịxóa, đổi tên hoặc đánh dấu bỏqua. 

- **`npm test`** chạy các test hồi quy API và các test tính năng mới do trình chạy test tìm thấy. 

- **`npm run test:e2e`** chạy các test giao diện trên Chromium, chẳng hạn kiểm tra nút bấm và trạng thái lịch hẹn. Playwright tựkhởi động ứng dụng ởcổng `4310` . 

## **4 Xem kết quảkhi test thất bại** 

1. Đọc tên test và thông báo lỗi trong terminal. **VD:** Các mã như `HT-AC-06.2` và `HT-BR-09` trong tên test => giúp tìm tiêu chí hoặc quy tắc tương ứng trong đặc tả. 

2. Nếu test giao diện lỗi, chạy `npx playwright show-report` từthư mục `medbook/` đểmở báo cáo và xem các bước dẫn đến lỗi. Báo cáo truy vết AC/BR nằm ở `test-results/traceability.md` . 

3. Nếu thay đổi mới làm hỏng chức năng cũ, sửa mã rồi chạy lại bộtest liên quan. Giữ nguyên test hồi quy đểbảo vệhành vi cũ. Nếu cần chủđộng đổi hành vi, ghi quyết định vào đặc tảtrước khi cập nhật test. 

Trên GitHub, xem kết quảởmục **Checks** của Pull Request. Khi nhánh `main` yêu cầu **Regression gate** , kiểm tra này phải đạt mới có thểhợp nhất. 

## **5 Các lỗi thường gặp** 

- **`ECONNREFUSED` ởcổng** **`55432` hoặc lỗi kết nối PostgreSQL.** Bật Docker Desktop, rồi chạy lại `docker compose up -d --wait db` . 

- **`database "medbook_test" does not exist` .** Chạy lại lệnh `CREATE DATABASE` ởmục 1, sau khi PostgreSQL đã sẵn sàng. 

- **`Chưa đặt DATABASE_URL` .** Nếu test còn chạy, nhấn Ctrl+C và đặt lại biến theo mục 2. Trình chạy test API có thểdùng cơ sởdữliệu demo `medbook` khi thiếu biến này. 

- **`Executable doesn't exist` khi chạy Playwright.** Chạy `npx playwright install chromium` rồi thửlại. 

- **`test:trace` báo test bịxóa hoặc đổi tên.** Khôi phục test hoặc tiêu đềcũ nếu thay đổi đó chưa được ghi trong đặc tả. 

2 

## **6 Chạy CI trên GitHub** 

### **CI chạy khi nào?** 

GitHub Actions chạy các bước kiểm tra trên máy chủGitHub. Sau khi bật Actions ởrepo và đưa file workflow vào `.github/workflows/` của repo đó, bạn có thểupload code lên GitHub để chạy CI. Clone vềmáy chỉtạo một bản sao đểlàm việc. 

Một lượt CI thông thường có năm job gồm lint và truy vết, hồi quy API, hồi quy giao diện, kiểm tra ứng dụng khởi động bằng Docker, và **Regression gate** . Job cuối tổng hợp kết quảvà chỉđạt khi cảbốn job trước đều đạt. 

### **Cách 1. Fork repo mẫu** 

1. Mởrepo môn học trên GitHub và bấm **Fork** đểtạo bản sao dưới tài khoản của bạn. 

2. Mởtab **Actions** của bản fork và bấm nút bật workflow nếu GitHub hiển thịyêu cầu. 

3. Clone bản fork vềmáy. Thay `TEN_GITHUB_CUA_BAN` bằng tên tài khoản của bạn. 

```
git clone https://github.com/TEN_GITHUB_CUA_BAN/medbook-finalterm.git
cd medbook-finalterm
```

Sau khi sửa mã, commit và push lên bản fork. Mởtab **Actions** đểxem lần chạy tương ứng với commit vừa đẩy. 

### **Cách 2. Clone và tạo repo riêng** 

Cách này dùng GitHub CLI ( `gh` ). Thay `TEN_GITHUB_GIANG_VIEN` bằng tên tài khoản của giảng viên. Lệnh dưới đây tạo một repo công khai mới dưới tài khoản bạn dùng đểđăng nhập. 

```
gh auth login
```

```
git clone https://github.com/TEN_GITHUB_GIANG_VIEN/medbook-finalterm.git
cd medbook-finalterm
```

```
git remote rename origin upstream
```

```
gh repo create medbook-finalterm --public --source . --remote origin --push
```

Sau khi tạo repo, `origin` trỏtới repo của bạn và `upstream` trỏtới repo của giảng viên. 

### **Chạy thủcông và xem kết quả** 

Nếu tab **Actions** chưa có lần chạy sau khi push, kiểm tra Actions đã bật và file workflow đã có trên nhánh mặc định. Với repo gốc môn học, kiểm tra cảcác đường dẫn thay đổi trong commit. Đểchạy thủcông, vào **Actions** , chọn **CI (medbook)** , bấm **Run workflow** , chọn nhánh rồi xác nhận. Bạn cần quyền ghi vào repo. 

Từterminal, chạy lệnh sau trong repo môn học. Thay `main` nếu nhánh của bạn có tên khác. Với repo chỉchứa MedBook, dùng tên workflow `CI` . 

```
gh workflow run "CI (medbook)" --ref main
```

Mởlần chạy vừa tạo trong tab **Actions** . Nếu **Regression gate** thất bại, mởjob thành phần bị lỗi đểđọc log. Trên Pull Request, có thểxem nhanh kết quảởtab **Checks** . 

3 

### **Yêu cầu Regression gate trước khi merge** 

Chạy CI thành công một lần đểGitHub ghi nhận check **Regression gate** . Sau đó mở **Settings** , vào **Branches** và thêm hoặc sửa quy tắc bảo vệnhánh `main` . 

1. Bật **Require a pull request before merging** . 

2. Bật **Require status checks to pass before merging** rồi chọn **Regression gate** . 

3. Bật **Require branches to be up to date before merging** . 

4. Bật **Do not allow bypassing the above settings** rồi lưu. Nếu dùng **Rules** _→_ **Rulesets** , áp dụng các yêu cầu tương ứng cho `main` và đểtrống danh sách bypass. 

Với GitHub Free, có thểbảo vệnhánh của repo công khai. Repo riêng tư cần gói hỗtrợtính năng này. Nếu yêu cầu **Regression gate** cho mọi Pull Request, workflow phải tạo check cho cả Pull Request chỉsửa tài liệu. Bộlọc đường dẫn của repo môn học hiện có thểkhiến các Pull Request đó chờcheck. 

### **Xửlý lỗi thường gặp** 

- **Actions trống hoặc push chưa thấy CI.** Bật Actions nếu đang dùng bản fork, kiểm tra vịtrí file workflow và các đường dẫn thay đổi, rồi thử **Run workflow** . 

- **Không chọn được Regression gate.** Chạy lại CI cho đến khi check này đạt trong chính repo đang cấu hình. 

- **Job báo tài khoản bịkhóa vì thanh toán.** Kiểm tra mục thanh toán của tài khoản hoặc tổchức trên GitHub. Sau khi xửlý, mởlần chạy và chọn **Re-run all jobs** . 

Nếu GitHub từchối cập nhật workflow vì OAuth token của GitHub CLI thiếu quyền `workflow` , cấp lại quyền rồi push lại. 

```
gh auth refresh -h github.com -s workflow
git push
```

### **Chạy trên máy khi chưa dùng GitHub** 

Trong thư mục `medbook/` , bật PostgreSQL và đặt `DATABASE_URL` trỏtới `medbook_test` theo mục 2. Sau đó chạy các bước kiểm tra như ởmục 3. 

```
npm run lint
npm run test:trace
npm test
npm run test:e2e
```

Bạn cũng có thểbật Git hook đểchạy lint, truy vết và test API trước khi push. Với repo nguyên môn học, chạy lệnh sau trong thư mục gốc. 

```
git config core.hooksPath medbook/.githooks
```

Nếu `medbook/` là repo Git riêng, chạy lệnh sau trong thư mục đó. 

```
npm run hooks:install
```

4 


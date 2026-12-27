# **Phát triển phần mềm hướng đặc tảvới Spec-Kit** 

Khái niệm, quy trình và phương pháp kiểm chứng yêu cầu 

#### **Tóm tắt nội dung** 

Phát triển phần mềm hướng đặc tả( _Spec-Driven Development_ , SDD) lấy các yêu cầu ( _requirements_ ) đã xác nhận làm căn cứcho thiết kế, lập trình và kiểm thửphần mềm ( _software testing_ ). Tài liệu trình bày cách dùng Spec-Kit đểliên kết từng yêu cầu với nhiệm vụ( _task_ ) và ca kiểm thử( _test case_ ) tương ứng. Ví dụvềđặt lịch khám minh họa hai câu hỏi cần phân biệt. Mã nguồn ( _source code_ ) có thực hiện đúng bản đặc tả( _specification_ ) không? Bản đặc tảcó phản ánh đầy đủnhu cầu của người sửdụng không? 

**Từkhóa:** SDD, Spec-Kit, sựtham gia của con người ( _human-in-the-loop_ ), truy vết yêu cầu ( _requirements traceability_ ), kiểm thửhồi quy ( _regression testing_ ). 

## **Mục lục** 

|**1**|**Giớ**|**i thiệu**|**2**|
|---|---|---|---|
||1.1|Bối cảnh . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . .<br>2|
||1.2|Phạm vi và giảđịnh của ví dụ<br>. . . . . . . . . . . . . . . . . . . .|. . . . . . . .<br>2|
||1.3|Mục tiêu học tập . . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . .<br>2|
|**2**|**Quy**|**trình phát triển với Spec-Kit**<br>|**2**<br>|
||2.1|Tổng quan quy trình . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . .<br>2|
||2.2|Vai trò của từng lệnh . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . .<br>4|
||2.3|Vai trò của con người trong quy trình<br>. . . . . . . . . . . . . . . .|. . . . . . . .<br>4|
||2.4|Truy vết từyêu cầu đến ca kiểm thử. . . . . . . . . . . . . . . . .|. . . . . . . .<br>4|
|**3**|**Ví d**|**ụminh họa quy trình đặc tảdanh sách chờ**|**5**|
||3.1|Chuẩn bịmôi trường . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . .<br>5|
||3.2|Giai đoạn đặc tả. . . . . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . .<br>5|
||3.3|Giai đoạn thiết kếvà lập kếhoạch<br>. . . . . . . . . . . . . . . . . .|. . . . . . . .<br>6|
||3.4|Kiểm tra tính nhất quán trước khi lập trình . . . . . . . . . . . . .|. . . . . . . .<br>8|
||3.5|Triển khai và kiểm thử. . . . . . . . . . . . . . . . . . . . . . . . .|. . . . . . . .<br>8|
|**4**|**Phư**|**ơng pháp kiểm chứng yêu cầu**|**9**|
||4.1|Phân biệt các đối tượng kiểm tra . . . . . . . . . . . . . . . . . . .|. . . . . . . .<br>9|
||4.2|Kiểm tra điều kiện thay đổi theo thời gian . . . . . . . . . . . . . .|. . . . . . . .<br>9|
||4.3|Giới hạn của việc kiểm chứng . . . . . . . . . . . . . . . . . . . . .|. . . . . . . .<br>9|
|**5**|**Kết **|**luận**|**9**|



1 

## **1 Giới thiệu** 

### **1.1 Bối cảnh** 

Một yêu cầu như “thông báo cho người đang chờkhi có lịch khám trống” có thểdẫn đến nhiều cách triển khai. Hệthống có thểgửi thông báo đồng thời cho mọi người hoặc lần lượt cho từng người. Hai cách này dẫn đến các quy tắc đặt lịch và các ca kiểm thửkhác nhau. 

Trong phương pháp SDD, bản đặc tảmô tảhành vi mong đợi của hệthống và các điều kiện áp dụng. Khi một quy tắc thay đổi, người phát triển có thểdựa vào đặc tảđểxác định những phần của thiết kế, mã nguồn và bộkiểm thử( _test suite_ ) cần xem xét lại. 

Spec-Kit [1] là bộcông cụmã nguồn mở( _open source_ ) hỗtrợáp dụng SDD. Thông qua các lệnh của Spec-Kit, trợlý trí tuệnhân tạo ( _artificial intelligence_ , AI) có thểđọc tài liệu hiện có, soạn tài liệu theo mẫu và đối chiếu kết quảgiữa các bước. 

### **1.2 Phạm vi và giảđịnh của ví dụ** 

Xét một ứng dụng đặt lịch khám có chức năng quản lý danh sách chờ( _waiting list_ ). Đểminh họa quy trình, giảsửmỗi khung giờ( _time slot_ ) chỉdành cho một bệnh nhân và hệthống gửi đề xuất đặt lịch lần lượt cho từng người. Các quy tắc ưu tiên, giới hạn thời gian và lựa chọn công nghệtrong ví dụlà giảđịnh phục vụphân tích. Chúng có thểthay đổi theo bối cảnh sửdụng. 

Theo yêu cầu ban đầu, hệthống cần chọn bệnh nhân phù hợp với chuyên khoa, có xét đến mức ưu tiên y tế( _medical priority_ ) và thời gian chờ. Hệthống gửi đềxuất đặt lịch cho người được chọn và chờphản hồi trong “X phút”. Nếu người này từchối hoặc không trảlời đúng hạn, hệthống chuyển đềxuất cho người kếtiếp. 

Đểkiểm thửyêu cầu trên, cần xác định rõ cách lựa chọn và thời hạn phản hồi. Nếu hai bệnh nhân có cùng mức ưu tiên, ai sẽnhận đềxuất trước? Thời hạn “X phút” cụthểlà bao lâu? 

### **1.3 Mục tiêu học tập** 

Sau khi đọc tài liệu, người học có thể 

1. giải thích vai trò của từng lệnh Spec-Kit và xác định những quyết định cần con người phê duyệt (mục 2), 

2. trình bày cách chuyển yêu cầu ban đầu thành điều kiện có thểkiểm thử(mục 3), 

3. phân biệt việc kiểm tra tính nhất quán ( _consistency_ ) của tài liệu với việc kiểm chứng ( _verification_ ) hành vi của phần mềm (mục 4). 

## **2 Quy trình phát triển với Spec-Kit** 

### **2.1 Tổng quan quy trình** 

Hình 1 trình bày chín lệnh của Spec-Kit phiên bản 0.16.2 trong một quy trình tham khảo. Ba lệnh đầu giúp xác định hệthống cần làm gì. Ba lệnh tiếp theo giúp lựa chọn giải pháp và phân chia công việc. Ba lệnh cuối giúp kiểm tra tính nhất quán của tài liệu, triển khai chức năng và đối chiếu mã nguồn với đặc tả. Tên lệnh và cách gọi trong tài liệu tương ứng với cấu hình Claude Code. Các điều kiện chuyển bước ( _quality gates_ ) trong hình là đềxuất cho ví dụminh họa. Trong tài liệu này, giao diện lập trình ứng dụng ( _application programming interface_ , API) quy định cách các thành phần phần mềm tương tác với nhau. 

Trong đặc tả, _câu chuyện người dùng_ ( _user story_ , US) mô tảnhu cầu của người sửdụng. _Yêu cầu chức năng_ ( _functional requirement_ , FR) quy định hành vi của hệthống. _Tiêu chí chấp nhận_ ( _acceptance criterion_ , AC) nêu điều kiện đểxác nhận hệthống đã đáp ứng yêu cầu. 

2 



<!-- Start of picture text -->
duyệt nguyên tắc xác nhận yêu cầu ra quyết định nghiệp vụ<br>1. constitution 2. specify 3. clarify<br>constitution.md spec.md : US, FR, AC spec.md : Clarifications<br>nguyên tắc dựán<br>4. plan 5. checklist 6. tasks<br>plan.md , research.md , checklists/*.md tasks.md<br>data-model.md ,<br>contracts/ Đã rà soát đủcác mục<br>còn thiếu so với đặc tả<br>7. analyze 8. implement 9. converge<br>báo cáo sai mã nguồn, kiểm thử, nhiệm vụbổsung<br>lệch (chỉđọc) tiến độnhiệm vụ<br>Không còn lỗi CRITICAL Kiểm thửvà kiểm tra tĩnh đạt<br>(có lỗi: sửa tài liệu, chạy lại)<br>tảĐặc<br>Thiếtkếvàkếhoạch<br>Triểnkhai<br><!-- End of picture text -->

**Hình 1:** Quy trình đềxuất gồm ba giai đoạn. Ô xanh biểu thịlệnh, ô trắng biểu thịkết quảvà ô cam biểu thịphần việc của con người. Chữđỏnêu các điều kiện bắt buộc đểchuyển bước. 

3 

### **2.2 Vai trò của từng lệnh** 

**Bảng 1:** Chức năng của các lệnh Spec-Kit. 

|**Lệnh**|**Chức năng**|**Việc cần thực hiện**|
|---|---|---|
|`/speckit-constitution`|Xác lập nguyên tắc chung của<br>dựán (_project constitution_)|Kiểm tra tính đầy đủvà phê<br>duyệt các nguyên tắc|
|`/speckit-specify`|Soạn đặc tảgồm các câu chuyện<br>người dùng theo mức ưu tiên,<br>yêu cầu chức năng và tiêu chí<br>chấp nhận|Giải đáp các câu hỏi có nhãn<br>`[NEEDS CLARIFICATION]`|
|`/speckit-clarify`|Đặt câu hỏi làm rõ và ghi câu<br>trảlời vào đặc tả|Xác nhận các quy tắc nghiệp vụ<br>(_business rules_)|
|`/speckit-plan`|So sánh phương án kiến trúc<br>(_architectural alternatives_), lập<br>kếhoạch, thiết kếdữliệu và<br>hợp đồng API (_API contract_)|Chọn phương án và đối chiếu<br>với nguyên tắc dựán|
|`/speckit-checklist`|Lập câu hỏi vềtính đầy đủ, rõ<br>ràng, nhất quán và khảnăng đo<br>lường của yêu cầu|Rà soát từng mục và giải quyết<br>điểm còn thiếu|
|`/speckit-tasks`|Chia công việc theo câu chuyện<br>người dùng và liên kết từng<br>nhiệm vụvới yêu cầu|Kiểm tra phạm vi và thứtự<br>thực hiện|
|`/speckit-analyze`|Tìm điểm bất nhất giữa đặc tả,<br>kếhoạch, nhiệm vụvà nguyên<br>tắc dựán|Xác nhận đã xửlý mọi vấn đề<br>mức CRITICAL|
|`/speckit-implement`|Thực hiện và đánh dấu các<br>nhiệm vụđã hoàn thành|Rà soát mã (_code review_), chạy<br>kiểm thửvà kiểm tra tĩnh mã<br>nguồn (_static code analysis_)|
|`/speckit-converge`|Đối chiếu mã nguồn với đặc tả<br>và đềxuất nhiệm vụbổsung|Duyệt các nhiệm vụbổsung|



### **2.3 Vai trò của con người trong quy trình** 

Trong quy trình có sựtham gia của con người, trợlý AI có thểđềxuất câu hỏi, phương án thiết kếvà ca kiểm thử. Người phụtrách nghiệp vụxác nhận các quy tắc, còn người phát triển đánh giá tính khảthi của giải pháp. Ví dụ, việc lựa chọn thời hạn phản hồi cần căn cứvào nhu cầu sửdụng. Cách lưu và kiểm tra thời hạn là một quyết định kỹthuật. 

### **2.4 Truy vết từyêu cầu đến ca kiểm thử** 

Truy vết là cách xác định mối liên hệgiữa yêu cầu, nhiệm vụvà ca kiểm thử(Hình 2). Mỗi tiêu chí chấp nhận có một mã riêng. Có thểghi mã này trong nhiệm vụliên quan và trong tên ca kiểm thử. Khi một ca kiểm thửkhông đạt, người lập trình có thểtra lại tiêu chí đểxác định kết quảmong đợi. Theo chiều ngược lại, người rà soát có thểtìm các ca kiểm thửtương ứng với từng tiêu chí. 

4 



<!-- Start of picture text -->
Yêu cầu Câu chuyện<br>Yêu cầu Tiêu chí<br>ban đầu người dùng<br>specify FR-01 AC-01<br>còn mơ hồ US3<br>plan tasks<br>Hợp đồng API Quy tắc có mã Nhiệm vụ<br>contracts/ BR-01 T01<br>implement<br>Mã nguồn Ca kiểm thử<br>src/ [AC-01]<br>truy ngược khi kiểm thửkhông đạt<br><!-- End of picture text -->

**Hình 2:** Mối liên hệgiữa yêu cầu ban đầu và ca kiểm thử. Đường nét đứt chỉhướng truy vết khi một ca kiểm thửkhông đạt. 

## **3 Ví dụminh họa quy trình đặc tảdanh sách chờ** 

### **3.1 Chuẩn bịmôi trường** 

Với một dựán mới, sau khi cài đặt công cụdòng lệnh ( _command-line tool_ ) Specify và Claude Code, có thểchạy lệnh sau từthư mục cha đểtạo thư mục thực hành `lich-kham` . 

```
specify init lich-kham --integration claude
```

Các lệnh ởBảng 1 được sửdụng trong phiên Claude Code mởtại thư mục dự án. Với dựán đã cấu hình Spec-Kit, bước chuẩn bịgồm đọc các nguyên tắc trong `.specify/memory/constitution.md` , xác định phạm vi thay đổi và chạy bộkiểm thửhiện có đểthiết lập mốc so sánh ( _baseline_ ). 

### **3.2 Giai đoạn đặc tả** 

**Xác lập nguyên tắc.** Lệnh `constitution` hỗtrợghi nhận các ràng buộc ( _constraints_ ) áp dụng cho toàn dựán. Chẳng hạn, mỗi thay đổi đối với quy tắc đặt lịch cần có ca kiểm thửtương ứng. Một ràng buộc khác có thểyêu cầu duy trì khảnăng tương thích ( _compatibility_ ) của API khi bổsung chức năng mới. 

**Mô tảnhu cầu.** Đầu vào của lệnh `specify` có thểlà phát biểu “Là bệnh nhân đang chờ khám, tôi muốn nhận đềxuất khi có người hủy lịch ởchuyên khoa đã đăng ký đểcó cơ hội khám sớm hơn”. Bảng 2 minh họa cách phân tách nhu cầu theo vai trò người sửdụng. 

**Làm rõ quy tắc.** Lệnh `clarify` hỗtrợxác định những điểm còn nhiều cách hiểu. Bảng 3 minh họa các câu trảlời có thểdùng đểxây dựng đặc tả. Trong ví dụtruy vết ởHình 2, quy tắc BR-01 quy định thời hạn phản hồi là 15 phút. Yêu cầu FR-01 của US3 quy định hệthống phải chọn người đủđiều kiện kếtiếp khi đềxuất hết hạn và khung giờvẫn còn trống. 

**Tiêu chí chấp nhận AC-01.** Mẫu mô tảkịch bản ( _Given–When–Then_ ) phân biệt điều kiện ban đầu, sựkiện và kết quảmong đợi. 

- **Giảsử** An nhận đềxuất lúc 9 giờcho một lịch khám lúc 14 giờ. Bình là người đủđiều kiện kếtiếp và khung giờvẫn trống. 

5 

- **Khi** đến 9 giờ15 phút mà An chưa phản hồi, đềxuất của An hết hạn. 

- **Khi đó** , hệthống phải xửlý việc hết hạn chậm nhất lúc 9 giờ16 phút và chuyển sang bước chọn Bình. 

Thời hạn 60 giây trong ví dụáp dụng cho việc xửlý đềxuất hết hạn. Nếu cần giới hạn thời gian Bình nhận thông báo, đặc tảphải quy định riêng thời điểm bắt đầu và kết thúc phép đo đó. 

**Bảng 2:** Các câu chuyện người dùng minh họa. P1 là mức ưu tiên triển khai cao nhất. 

|**Mã**|**Ưu tiên**|**Nhu cầu của người sửdụng**|
|---|---|---|
|US1|P1|Nhân viên cần ghi nhận lượt chờvà mức ưu tiên đểhệthống có căn cứlựa<br>chọn bệnh nhân.|
|US2|P1|Bệnh nhân cần xem và phản hồi đềxuất đểxác nhận lịch khám phù hợp.|
|US3|P2|Bệnh nhân kếtiếp cần có cơ hội nhận lịch khi người được mời trước từchối<br>hoặc đểđềxuất hết hạn.|
|US4|P3|Nhân viên cần theo dõi trạng thái các đềxuất đểhỗtrợngười đang chờ.|



**Bảng 3:** Ví dụvềcâu hỏi làm rõ và quy tắc nghiệp vụgiảđịnh. 

|**Câu hỏi**|**Giảđịnh của ví dụ**|
|---|---|
|“X phút” là bao lâu?|15 phút, cấu hình bằng biến<br>`OFFER_TTL_MINUTES`|
|Ai xác định mức ưu tiên?|Nhân viên chọn một trong ba mức, từcao đến<br>thấp là `urgent`, `high` và `normal`|
|Nếu cùng mức ưu tiên thì ai được chọn trước?|Người đăng ký sớm hơn được chọn trước. Nếu<br>thời điểm đăng ký trùng nhau, hệthống xét<br>mã lượt đăng ký|
|Chọn bác sĩ hay chuyên khoa?|Chuyên khoa bắt buộc, bác sĩ tùy chọn|
|Khi nào hệthống gửi đềxuất?|Khi khung giờchuyển từđã đặt sang còn<br>trống. Quy tắc này không áp dụng cho khung<br>giờmới tạo|
|Bệnh nhân nhận thông báo bằng cách nào?|Ứng dụng định kỳkiểm tra đềxuất mới và<br>hiển thịthông báo trong ứng dụng|
|Nếu bệnh nhân từchối thì hệthống xửlý thế<br>nào?|Hệthống chọn người kếtiếp và không đềxuất<br>lại khung giờđó cho người đã từchối|
|Có giới hạn nào trước giờkhám?|Hệthống ngừng đềxuất khi còn dưới 30 phút<br>trước giờkhám|
|Hệthống xửlý đềxuất hết hạn trong bao lâu?|Tối đa 60 giây kểtừkhi hết hạn|



### **3.3 Giai đoạn thiết kếvà lập kếhoạch** 

**Lựa chọn kiến trúc.** Lệnh `plan` hỗtrợmô tảgiải pháp kỹthuật trong `plan.md` . Với FR-01, vấn đềcần giải quyết là cách phát hiện đềxuất hết hạn khi người nhận không mởứng dụng. 

6 

**Bảng 4:** Các phương án xửlý đềxuất hết hạn và điều kiện cần xem xét. 

|**Phương án**|**Cơ chếhoạt động**|**Điều kiện cần xem xét**|
|---|---|---|
|Kiểm tra khi có yêu<br>cầu|Ứng dụng đối chiếu thời hạn khi<br>nhận yêu cầu từngười dùng.|Nếu không có yêu cầu mới, thời<br>điểm phát hiện hết hạn có thể<br>vượt quá giới hạn cho phép.|
|Quét<br>định<br>kỳ<br>(_periodic scanning_)|Máy chủtìm các đềxuất quá hạn<br>theo chu kỳ.|Độtrễ(_latency_) phụthuộc vào<br>chu kỳquét, thời gian chờthực<br>thi và thời gian xửlý.|
|Lập lịch xửlý riêng|Một tác vụđược lên lịch cho thời<br>điểm hết hạn của mỗi đềxuất.|Cần xửlý trường hợp tác vụchạy<br>muộn, chạy lặp hoặc đềxuất đã<br>có phản hồi.|



Giảsửtác vụquét chạy mỗi 30 giây. Nếu một đềxuất hết hạn ngay sau lần quét, thời gian chờđến lần quét tiếp theo có thểgần 30 giây. Đểđáp ứng giới hạn 60 giây, cần đánh giá cảthời gian chờthực thi và thời gian xửlý. Chỉbiết chu kỳquét chưa đủđểkết luận hệthống đáp ứng yêu cầu. 

Hình 3 minh họa cách các thành phần phối hợp. Sau khi giao dịch ( _transaction_ ) cập nhật lịch khám hoàn tất, lớp tiếp nhận yêu cầu gọi `offerService` . Dịch vụnày truy cập dữliệu thông qua bốn thành phần thuộc lớp truy cập dữliệu ( _repository layer_ ). Tác vụquét định kỳ ( _Sweeper_ ) cũng gọi dịch vụnày đểxửlý các đềxuất hết hạn. 



<!-- Start of picture text -->
appointments.routes doctors.routes<br>gọi sau khi gọi sau khi Sweeper<br>ghi nhận ghi nhận offers.routes waitlist.routes setInterval<br>giao dịch giao dịch<br>offerService<br>appointment- waitlistService<br>slotService Offer Engine<br>Service<br>waitlist-<br>appointment- offerRepository<br>slotRepository Repository<br>Repository<br>PostgreSQL: waitlist_entries , appointment_offers<br>Điểmvào<br>Service<br>Repository<br><!-- End of picture text -->

**Hình 3:** Ví dụkiến trúc sửdụng tác vụquét định kỳ. Màu xanh lá biểu thịcác thành phần và lời gọi liên quan đến danh sách chờ. Màu xanh dương biểu thịcác thành phần đặt lịch có sẵn. 

**Mô hình dữliệu (** **_data model_ ).** Trong mô hình dữliệu minh họa, bảng `waitlist_entries` lưu các lượt đăng ký chờvà bảng `appointment_offers` lưu đềxuất đặt lịch. Việc tách hai thực thể( _entities_ ) cho phép mô tảvòng đời ( _life cycle_ ) của từng đềxuất độc lập với lượt đăng ký (Hình 4). Nếu mỗi khung giờchỉđược có một đềxuất đang chờphản hồi, có thểsửdụng chỉ mục duy nhất có điều kiện ( _partial unique index_ ) trên mã khung giờđối với các bản ghi ởtrạng thái `pending` . 

7 



<!-- Start of picture text -->
accepted<br>declined<br>tạo chọn người kếtiếp<br>pending<br>( triggerForSlot )<br>expired<br>superseded<br>từchối<br>phát hiện quá hạn<br>đồngý,đủđiềukiện<br>khunghoặcgiờđãtrùngcólịchngườiđặt<br><!-- End of picture text -->

**Hình 4:** Vòng đời của đềxuất đặt lịch. Viền đôi biểu thịtrạng thái kết thúc. Khi bệnh nhân từchối hoặc đềxuất hết hạn, hệthống tìm người kếtiếp. 

**Rà soát và phân chia nhiệm vụ.** Lệnh `checklist` hỗtrợxây dựng câu hỏi vềchất lượng yêu cầu. Chẳng hạn, nếu bệnh nhân phản hồi đúng thời điểm hết hạn, quy tắc nào được áp dụng? Nếu không còn người đủđiều kiện, trạng thái của khung giờsẽthay đổi như thếnào? Sau khi các quy tắc được xác nhận, lệnh `tasks` hỗtrợphân chia công việc trong `tasks.md` . Ví dụ, nhiệm vụT01 là viết ca kiểm thửcho AC-01 bằng đồng hồmô phỏng ( _mock clock_ ). Ca kiểm thửcần điều khiển được thời điểm gửi đềxuất và quan sát được thời điểm hệthống ghi nhận trạng thái hết hạn. 

### **3.4 Kiểm tra tính nhất quán trước khi lập trình** 

Lệnh `analyze` đối chiếu các tệp `spec.md` , `plan.md` và `tasks.md` . Nếu đặc tảgiới hạn độtrễở 60 giây nhưng kếhoạch chỉkiểm tra mỗi 5 phút, có thểchỉra mâu thuẫn bằng một phản ví dụ ( _counterexample_ ). Một đềxuất hết hạn ngay sau lần quét có thểphải chờgần 5 phút mới được xửlý. Khi đó, cần xem lại phương án kỹthuật hoặc xác nhận lại giới hạn thời gian với người phụtrách nghiệp vụ. 

### **3.5 Triển khai và kiểm thử** 

Lệnh `implement` hỗtrợthực hiện các nhiệm vụtrong kếhoạch. Có thểchia việc triển khai theo từng hành vi có thểquan sát độc lập, chẳng hạn xác định đềxuất hết hạn, lựa chọn người kế tiếp và gửi thông báo. Hình 5 minh họa cách kết hợp rà soát mã, kiểm thửvà đối chiếu đặc tả. 



<!-- Start of picture text -->
implement rà soát mã, đạt đánh giá mã<br>converge<br>theo đợt kiểm thử, lint và bảo mật<br>thiếu yêu cầu<br>thiếu so với đặc tả<br>kiểm thử sửa tài liệu<br>không đạt trước<br>tìm nguyên<br>nhân gốc<br><!-- End of picture text -->

**Hình 5:** Vòng lặp kiểm tra khi triển khai. Khi yêu cầu thay đổi, tài liệu liên quan cần được cập nhật để duy trì khảnăng truy vết. 

Lệnh `converge` đối chiếu mã nguồn với đặc tả, kếhoạch và danh sách nhiệm vụđểbổsung công việc còn thiếu. Việc xác nhận một hành vi cần dựa trên bằng chứng phù hợp. Ví dụ, để 

8 

xác nhận giới hạn 60 giây, cần kiểm tra thời gian xửlý trong các điều kiện tải đã xác định. 

## **4 Phương pháp kiểm chứng yêu cầu** 

### **4.1 Phân biệt các đối tượng kiểm tra** 

Một ca kiểm thửkhông đạt cho biết có sựkhác biệt giữa kết quảquan sát và kết quảmong đợi. Đểxác định nguyên nhân, cần đối chiếu cảquy tắc nghiệp vụ, cách triển khai và cách xây dựng phép thử. 

**Bảng 5:** Các câu hỏi kiểm tra đối với quy tắc hết hạn. 

|**Đối tượng**|**Câu hỏi**|**Cách kiểm tra**|
|---|---|---|
|Đặc tả|Thời hạn được tính từlúc gửi hay<br>từlúc người nhận mởthông báo?|Đối chiếu định nghĩa thời điểm bắt<br>đầu với quy tắc đã được xác nhận.|
|Mã nguồn|Hệthống có chấp nhận phản hồi<br>đến sau thời hạn không?|Gửi phản hồi sau thời hạn nhưng<br>trước lần quét tiếp theo và kiểm tra<br>trạng thái đặt lịch.|
|Ca kiểm thử|Đồng hồmô phỏng có tác động đến<br>mọi thành phần đọc thời gian<br>không?|So sánh thời điểm mà ứng dụng, cơ<br>sởdữliệu (_database_) và mã kiểm<br>thửsửdụng.|



### **4.2 Kiểm tra điều kiện thay đổi theo thời gian** 

Giảsửmột bệnh nhân không được có hai lịch khám cùng giờ. Xét trình tựsau. 

1. Tại thời điểm _t_ 0, bệnh nhân chưa có lịch trùng và nhận đềxuất. 

2. Tại thời điểm _t_ 1, bệnh nhân đặt một lịch khác cùng giờqua chức năng đặt lịch trực tiếp. 

3. Tại thời điểm _t_ 2, bệnh nhân chấp nhận đềxuất khi đềxuất vẫn còn hiệu lực. 

Điều kiện không trùng lịch đúng tại _t_ 0 nhưng sai tại _t_ 2. Vì vậy, kiểm tra duy nhất ởthời điểm gửi đềxuất chưa đủđểbảo đảm quy tắc. Một tiêu chí chấp nhận cho tình huống này là hệthống giữnguyên lịch đã đặt tại _t_ 1 và không tạo thêm lịch trùng giờtại _t_ 2. 

Trong xửlý đồng thời ( _concurrency_ ), hai thao tác đặt lịch có thểdiễn ra trong cùng một khoảng thời gian. Vì vậy, cần xem xét cảkhoảng thời gian giữa thao tác kiểm tra và thao tác ghi dữliệu. Một phép thửtương ứng là gửi hai yêu cầu đặt lịch trùng giờcho cùng một bệnh nhân và xác nhận rằng tối đa một lịch được ghi nhận. 

### **4.3 Giới hạn của việc kiểm chứng** 

Tính nhất quán giữa các tài liệu không bảo đảm mọi tình huống nghiệp vụđều đã được mô tả. Tương tự, một ca kiểm thửđạt chỉcung cấp bằng chứng cho dữliệu, điều kiện thực thi và hành vi được quan sát trong phép thửđó. Khi diễn giải kết quả, cần nêu rõ phạm vi kiểm tra, các giảđịnh và những trường hợp chưa được xem xét. 

## **5 Kết luận** 

Trong phát triển phần mềm hướng đặc tả, mỗi yêu cầu cần gắn với điều kiện áp dụng và hành vi có thểquan sát. Spec-Kit hỗtrợtổchức các tài liệu và nhiệm vụliên quan. Việc đánh giá phần mềm cần kết hợp hai hoạt động bổsung cho nhau. Rà soát nghiệp vụgiúp xác định đặc 

9 

tảcó phản ánh nhu cầu sửdụng hay không. Kiểm thửgiúp đánh giá mức độphù hợp của phần mềm với các tiêu chí đã xác định. 

## **Tài liệu** 

- [1] GitHub. _Spec Kit: Toolkit for Spec-Driven Development_ . Phiên bản tham chiếu 0.16.2. `https: //github.com/github/spec-kit` . 

10 


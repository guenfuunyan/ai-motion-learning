# BE2 – Known Issues & Technical Improvements

## Cập nhật 18/12/2026 – tiếp nhận và rà soát bảo mật

Chi tiết và bằng chứng: [`Dung-session.md`](../../Dung-session.md), [`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md), [`AI3D_ASSET_LICENSE_MATRIX.md`](./AI3D_ASSET_LICENSE_MATRIX.md). Các thay đổi mã tương ứng **chưa commit** và chờ BE Lead xác nhận.

| Hạng mục | Trạng thái mới | Ghi chú |
|---|---|---|
| `/users*` không xác thực, lộ `password`/`token` (SEC-01) | FIXED trong working tree, NEED CONFIRMATION | `TokenGuard` + `AdminGuard` (`ADMIN_PHONES`); đổi hợp đồng: không token trả 401 |
| `DELETE /delete_post/:id` (SEC-02) | FIXED trong working tree, NEED CONFIRMATION | Chủ bài hoặc admin; thay cho quyết định A1 giữ legacy không token |
| `videoId` công khai chèn đường dẫn media server (SEC-03) | FIXED | Whitelist ký tự, có test |
| Quyền Admin (BE2-REVIEW-03) | PARTIAL | Không có role admin; GV tự đăng ký nên không phải admin. Các route `user_id` (SEC-04), `set_comment score` (SEC-09), `regrade_post` (SEC-10) còn mở cho mọi GV |
| `verifyCode` trong response, chiếm tài khoản đăng xuất (SEC-05/06) | NEED CONFIRMATION | Kết luận từ đọc code, chưa chạy end-to-end |
| Mật khẩu plaintext (SEC-07) | OPEN | Trái yêu cầu mã hóa dữ liệu privacy của đề |
| Credential Cloudinary | OPEN | Giá trị thật có trong lịch sử `main` cục bộ (`d42b3de`, `1d4c7df`), chưa thấy trên `origin`; cần rotate |
| BE2-014 | NEED CONFIRMATION (trước đây VERIFIED) | Đề gốc cho phép nộp 1 video, Frontend đang chặn |
| Sửa/xóa comment | Không cần endpoint | Đề quy định không sửa/xóa comment |
| A0.8 | BLOCKED, không đổi | GVHMR yêu cầu đăng ký dự án trước khi dùng; SMPL cấp cho cá nhân; chưa ai đăng ký |
| PostgreSQL thật, E2E, FCM | NOT TESTED | Docker không chạy khi rà soát |

## C2 – Danh mục trạng thái hiện hành sau A2

Các mục lịch sử bên dưới giữ nguyên giá trị tham chiếu theo thời điểm kiểm thử. Khi trạng thái khác nhau, dùng bảng C2 này cho review.

| Hạng mục | Trạng thái | Phạm vi còn lại |
|---|---|---|
| BE2-020 / BE2-003 | PASS trong phạm vi đã test | FFmpeg lỗi được cô lập, binary local cần đúng định dạng và chạy được; không tái kiểm upload sau A2 |
| BE2-015 | PASS 12/12 | Chưa chạy lại E2E duy trì socket sau A2 |
| BE2-019 | PASS 18/18 | Chưa chạy lại đa client browser sau A2 |
| Reconnect | PASS 12/12 | Kiểm thử Chrome trước A1/A2; regression sau A2 đã pass |
| A1 | PASS có giới hạn | Legacy API và chính sách truy cập còn thiếu quyết định |
| A2 | PASS có giới hạn | Mock transaction/rollback/concurrency; thực nghiệm DB chưa có |
| A0.8 | BLOCKED / tạm hoãn | Thiếu quyền sử dụng model assets và điều kiện model thực |
| FCM | NOT TESTED | Chưa xác nhận push thật trên thiết bị |
| E2E tổng thể sau A1/A2 | NOT TESTED | Cần môi trường cô lập và dữ liệu demo |
| PostgreSQL thật sau A2 | NOT TESTED | Cần xác minh transaction isolation, unique conflict, rollback và concurrent writes |

### Các vấn đề BE2 lịch sử còn cần review

| ID | Trạng thái hiện tại |
|---|---|
| BE2-001, BE2-002 | RESOLVED trong môi trường local đã kiểm thử |
| BE2-004, BE2-006, BE2-007 | PASS trong phạm vi RT và A1; nhiều thiết bị, quyền mở rộng cần xác nhận |
| BE2-005 | NOT TESTED trên thiết bị thật |
| BE2-008 | PARTIALLY VERIFIED, cần kiểm tra đầy đủ các loại push |
| BE2-009 | PARTIALLY VERIFIED, vòng đời token và nhiều thiết bị FCM chưa nghiệm thu |
| BE2-010, BE2-013 | PASS ở luồng đồng bộ đã test; contract payload đầy đủ cần review |
| BE2-011, BE2-012 | PASS ở các đường đã sửa A1, chính sách legacy còn cần xác nhận |
| BE2-014 | NEED CONFIRMATION về yêu cầu nghiệp vụ còn nêu ở các mục lịch sử |
| BE2-016, BE2-017 | RESOLVED trong đợt tích hợp trước |
| BE2-018 | PENDING, chưa xử lý đầy đủ trải nghiệm và kết quả HTML/ZIP |

### NEED CONFIRMATION – BE Lead / sản phẩm

| Vấn đề | Quyết định cần có |
|---|---|
| DELETE /delete_post/:id | Hợp đồng legacy không token được giữ theo quyết định A1. Xác định actor, quyền owner/admin, migration client |
| GET/POST/PATCH/DELETE /users | Legacy chưa bảo mật toàn diện; xác định contract xác thực, role quản trị, trường được trả về và ghi |
| set_comment nhận score | Giữ legacy theo quyết định A1. Xác nhận chuyển việc ghi score sang API chuyên dụng và xử lý tương thích client |
| Đọc/ghi dữ liệu theo user_id | Rà soát quyền giáo viên đọc/tác động tài khoản khác, saved search, block, notification và các API legacy liên quan |
| Chính sách hiển thị | Quyền đọc bài/bình luận/score sau rời khóa học, tài khoản bị khóa, video public và quyền truy cập media |
| Sửa/xóa bình luận | Chưa xác nhận endpoint trực tiếp và chính sách owner/admin, chưa có E2E |
| Upload trùng / retry | Idempotency cho upload, bài viết, comment và message cần contract; toggle Like có ý nghĩa toggle, cần làm rõ retry |
| Media lifecycle | Xóa trên remote storage, shared media reference, file orphan cần chính sách và khả năng API; không tự xóa file cũ |
| Event delivery | Durable outbox/replay và đối soát Elasticsearch sau lỗi đồng bộ chưa triển khai |
| Dữ liệu cũ | Kiểm tra dữ liệu hội thoại trùng hiện hữu bằng phương án được duyệt, chưa làm sạch dữ liệu |
| Credential | C3 loại bỏ fallback credential trong source. Cần BE Lead xác minh/rotate credential và phối hợp xử lý lịch sử Git; không đưa giá trị vào PR |

### BLOCKED / NOT TESTED bổ sung

- GVHMR thực, checkpoint, SMPL/SMPL-X assets và quyền cấp phép chưa đầy đủ, không có kết quả inference 3D. A0.8 hoãn.
- AI HTML/ZIP, FCM và các mục nghiệp vụ chờ xác nhận trong báo cáo lịch sử chưa được mở rộng trong C2. Không suy ra pass từ API mock.
- Hai Backend test skipped vẫn được báo riêng, không tính là PASS.
- Không có bằng chứng stress test production, rollback thực tế trên PostgreSQL sau A2, E2E toàn hệ thống sau A1/A2 hoặc triển khai production.
- A3, B2 và C1 chưa triển khai trong đợt này.


## 1. Thông tin chung

- **Dự án:** AI Motion Learning – Skill Assessment
- **Người thực hiện:** Đào Trọng Công
- **Vai trò:** BE/AI Integration & Technical Support (BE2)
- **Ngày cập nhật:** 14/12/2026
- **Môi trường:** Local Development
- **Frontend:** `ai-motion-learning/main` – `7ca6a54`
- **Backend:** `beta/main` – `97f0aa2`

## 2. Mục đích

Tài liệu ghi nhận các sự cố môi trường, vấn đề kỹ thuật và những nội dung cần xác nhận trong quá trình kiểm thử tích hợp hệ thống.

Các vấn đề được phân loại dựa trên kết quả kiểm thử thực tế, rà soát source code và mức độ ảnh hưởng đến hệ thống. Không tự ý thay đổi kiến trúc, API contract hoặc logic Backend khi chưa thống nhất với BE Integration Lead.

Các trạng thái dưới đây phản ánh phạm vi đã kiểm tra, không phải chứng nhận bảo mật hoặc khả năng triển khai production.

## 3. Quy ước trạng thái

| Trạng thái | Ý nghĩa |
|---|---|
| RESOLVED | Sự cố đã được xử lý |
| VERIFIED | Chức năng hoặc yêu cầu đã được xác minh trong phạm vi ghi nhận |
| PARTIALLY VERIFIED | Đã kiểm thử hoặc rà soát một phần |
| NEED VERIFICATION | Cần kiểm thử xác nhận |
| PENDING | Chờ thống nhất yêu cầu hoặc phạm vi |
| DEFERRED | Tạm hoãn xử lý |

## 4. Danh sách vấn đề kỹ thuật

| ID | Nội dung | Ưu tiên đề xuất | Trạng thái |
|---|---|---|---|
| BE2-001 | Backend không kết nối được Media Server | High | RESOLVED |
| BE2-002 | Prisma không kết nối được PostgreSQL | High | RESOLVED |
| BE2-003 | FFmpeg báo lỗi EFTYPE | High | RESOLVED |
| BE2-004 | Xác thực Socket.IO | High | PARTIALLY VERIFIED |
| BE2-005 | Tích hợp Firebase FCM | High | PARTIALLY VERIFIED |
| BE2-006 | Quản lý nhiều kết nối Socket.IO | Medium | PARTIALLY VERIFIED |
| BE2-007 | Kiểm tra quyền tham gia phòng chat | High | NEED VERIFICATION |
| BE2-008 | Áp dụng Push Settings cho các loại thông báo | Medium | PARTIALLY VERIFIED |
| BE2-009 | Kiểm tra chức năng đăng ký Device Token | Medium | VERIFIED |
| BE2-010 | Notification Payload chưa đồng nhất | Medium | PARTIALLY VERIFIED |
| BE2-011 | Phân quyền cuộc hội thoại | High | NEED VERIFICATION |
| BE2-012 | Kiểm tra trạng thái chặn người dùng | High | NEED VERIFICATION |
| BE2-013 | Message Payload chưa đồng nhất | Medium | PARTIALLY VERIFIED |
| BE2-014 | Yêu cầu nộp bài với một hoặc hai video | Medium | VERIFIED |
| BE2-015 | Socket.IO ngắt kết nối sau 200 giây | High | RESOLVED |
| BE2-016 | Danh sách hội thoại không đọc trường lastmessage | Medium | RESOLVED |
| BE2-017 | Notification API trả mã 1009 cho học viên | High | RESOLVED |
| BE2-018 | Trải nghiệm xem kết quả chấm điểm AI | Medium | PENDING |

## 5. Các sự cố đã xử lý

### BE2-001 – Backend không kết nối được Media Server

**Hiện tượng:** Backend không thể upload video do không kết nối được Media Server.

**Thông báo lỗi:**

    TypeError: fetch failed
    ECONNREFUSED 127.0.0.1:8000

**Hướng xử lý:**

- Kiểm tra địa chỉ Media Server trong cấu hình Backend.
- Khởi động Media/Grading Server và kiểm tra API health.
- Kiểm thử lại chức năng upload video.

**Kết quả:** Backend kết nối thành công với Media Server, upload video và tạo Grading Job hoạt động.

**Trạng thái:** RESOLVED.

### BE2-002 – Prisma không kết nối được PostgreSQL

**Hiện tượng:** Backend không thể kết nối database khi PostgreSQL hoặc Docker chưa hoạt động.

**Thông báo lỗi:**

    Prisma Error P1001

**Hướng xử lý:** Khởi động Docker Desktop và container PostgreSQL hiện có; kiểm tra trạng thái container, kết nối database và khởi động lại Backend.

**Kết quả:** PostgreSQL tiếp nhận kết nối, Backend hoạt động bình thường. Kiểm tra ngày 14/12/2026 xác nhận 16 migration và schema đã cập nhật.

**Trạng thái:** RESOLVED.

### BE2-003 – FFmpeg báo lỗi EFTYPE

**Hiện tượng:** Quá trình xử lý video thất bại khi Backend gọi FFmpeg.

**Thông báo lỗi:**

    spawn EFTYPE

**Nguyên nhân ghi nhận:** FFmpeg executable trong thư viện ffmpeg-static không hoạt động đúng trên môi trường local.

**Hướng xử lý:** Kiểm tra executable, rebuild ffmpeg-static, kiểm tra phiên bản FFmpeg và thực hiện lại upload.

**Kết quả:** FFmpeg hoạt động bình thường và upload video thành công.

**Trạng thái:** RESOLVED.

## 6. Các vấn đề Backend và Realtime cần phối hợp

### BE2-004 – Xác thực Socket.IO

**Hiện trạng:** Backend commit `0e696a4` đã bổ sung xác thực kết nối bằng token và ánh xạ socket với người dùng. Frontend tích hợp `handshake.auth.token`, quản lý kết nối theo phiên đăng nhập và dọn kết nối khi đăng xuất hoặc đổi phiên.

**Kết quả:** Kết nối, đăng nhập lại và đăng xuất đã được kiểm thử trên tài khoản demo; kiểm thử tự động vòng đời phiên đăng nhập đạt. Không sử dụng userId do client tự khai báo làm căn cứ xác thực socket.

**Nội dung còn lại:** Kiểm thử độc lập các trường hợp token không hợp lệ, hết hạn hoặc bị thu hồi, đặc biệt đối với kết nối dài hạn. Không suy ra bảo mật toàn diện từ các test chức năng.

**Phối hợp:** Dương và Nhân.

**Trạng thái:** PARTIALLY VERIFIED.

### BE2-005 – Firebase Cloud Messaging

**Hiện trạng:** Backend có Device Token API, PostgreSQL, Socket.IO và cơ chế gửi FCM được bổ sung tại `0e696a4`. Cơ chế FCM đã được rà soát sử dụng endpoint legacy; chưa xác nhận khả năng hoạt động với dịch vụ FCM thực tế.

**Kết quả:** Đã kiểm thử lưu Device Token và thông báo trong ứng dụng. Chưa có bằng chứng thiết bị thực tế nhận FCM khi offline.

**Hướng xử lý đề xuất:** Dương và Nhân xác nhận phạm vi FCM/RTDB, kiểm tra phương thức gửi được hỗ trợ và thống nhất cấu hình bảo mật trước khi kiểm thử trên thiết bị. Không đưa khóa dịch vụ hoặc token thật lên repository.

**Trạng thái:** PARTIALLY VERIFIED (rà soát source và API liên quan; FCM end-to-end chưa xác minh).

### BE2-006 – Quản lý nhiều kết nối Socket.IO

**Hiện trạng:** Backend quản lý tập socket theo người dùng; Frontend quản lý kết nối theo phiên.

**Kết quả:** RT-06 xác nhận cùng một tài khoản trên hai tab có thể nhận cập nhật; RT-06B xác nhận tab còn lại vẫn nhận thông báo sau khi đóng một tab.

**Nội dung còn lại:** Kiểm thử nhiều thiết bị, nhiều phiên đăng nhập độc lập và nhiều instance Backend. Chưa xác nhận cơ chế đồng bộ phân tán.

**Phối hợp:** Dương và Nhân.

**Trạng thái:** PARTIALLY VERIFIED.

### BE2-007 – Quyền tham gia phòng chat

**Hiện trạng:** Source Backend cập nhật có kiểm tra thành viên hội thoại trong xử lý joinchat.

**Ảnh hưởng tiềm ẩn:** Quyền truy cập phòng chat cần được xác minh để bảo vệ dữ liệu hội thoại.

**Hướng xử lý đề xuất:** Thực hiện kiểm thử phân quyền với tài khoản demo được phép và xác nhận kiểm tra quyền truy cập trước mọi thao tác Realtime. Chưa có kết quả kiểm thử độc lập đầy đủ cho trường hợp không có quyền.

**Phối hợp:** Dương.

**Trạng thái:** NEED VERIFICATION.

### BE2-008 – Áp dụng Push Settings

**Hiện trạng:** API đọc và cập nhật Push Settings đã được kiểm thử. Source sử dụng notificationOn, likeComment, video và các cấu hình khác khi xử lý một số loại thông báo.

**Kết quả đã xác nhận:**

- Bật/tắt notificationOn thành công; PostgreSQL cập nhật đúng, giữ các trường khác; giá trị không hợp lệ bị từ chối trong đợt kiểm thử trước.
- E2E-10: ON có thông báo tin nhắn, OFF không xuất hiện thông báo mới nhưng tin nhắn vẫn gửi được, RE-ON nhận lại thông báo.

**Nội dung còn lại:** Kiểm tra lưu cài đặt sau F5 nếu chưa xác nhận, từng loại thông báo và FCM thực tế.

**Phối hợp:** Dương và Nhân.

**Trạng thái:** PARTIALLY VERIFIED.

### BE2-009 – Device Token API

**Hiện trạng:** Đã kiểm thử API set_devtoken.

**Kết quả:** Đăng ký token thành công; không tạo bản ghi trùng khi đăng ký lại; từ chối token rỗng; dữ liệu lưu đúng trong PostgreSQL. Kết quả 3/3 PASS.

**Lưu ý:** Device Token giả lập chỉ xác nhận khả năng tiếp nhận và lưu trữ, không xác nhận gửi FCM.

**Trạng thái:** VERIFIED.

### BE2-010 – Notification Payload

**Hiện trạng:** REST và Socket.IO có một số khác biệt về cấu trúc dữ liệu.

**Hướng xử lý đã thực hiện:** Frontend chuẩn hóa các trường dữ liệu theo API hiện có; sự kiện Socket.IO kích hoạt tải lại dữ liệu qua REST, không phụ thuộc hoàn toàn vào payload sự kiện.

**Kết quả:** Thông báo tin nhắn, bài đăng và duyệt học viên đã xuất hiện trong các kịch bản kiểm thử local. Chưa xác nhận toàn bộ biến thể payload, phân trang và trường dữ liệu của mọi loại thông báo.

**Phối hợp:** Dương và Nhân. Chỉ thay đổi contract khi đã thống nhất.

**Trạng thái:** PARTIALLY VERIFIED.

### BE2-011 – Phân quyền cuộc hội thoại

**Hiện trạng:** Backend đã bổ sung kiểm tra thành viên hội thoại trong source cập nhật. Các thao tác nhắn tin hợp lệ đã được kiểm thử trên tài khoản demo.

**Nội dung còn lại:** Kiểm tra nhất quán quyền đọc, gửi, cập nhật và xóa hội thoại; xác minh Backend từ chối tài khoản không có quyền trong môi trường local được phép.

**Phối hợp:** Dương.

**Trạng thái:** NEED VERIFICATION.

### BE2-012 – Kiểm tra trạng thái chặn người dùng

**Hiện trạng:** Source code có xử lý trạng thái chặn nhưng chưa xác nhận áp dụng nhất quán trong các luồng nhắn tin.

**Hướng xử lý đề xuất:** Thống nhất nghiệp vụ chặn, kiểm thử trước/sau khi chặn và đối chiếu kết quả REST API với Frontend.

**Phối hợp:** Dương và Nhân.

**Trạng thái:** NEED VERIFICATION.

### BE2-013 – Message Payload

**Hiện trạng:** Cấu trúc dữ liệu lịch sử tin nhắn và sự kiện Socket.IO có thể khác nhau.

**Hướng xử lý đã thực hiện:** Frontend chuẩn hóa dữ liệu REST; sự kiện onmessage và deletemessage kích hoạt cập nhật danh sách hội thoại và tin nhắn. Đã sửa trường lastmessage tại BE2-016.

**Kết quả:** Các luồng gửi, nhận, cập nhật hội thoại và kiểm thử xóa tin nhắn đã được thực hiện. Chưa kiểm thử đầy đủ mọi biến thể payload, cập nhật liên tiếp và phân trang.

**Phối hợp:** Dương và Nhân.

**Trạng thái:** PARTIALLY VERIFIED.

## 7. Vấn đề liên quan đến AI Integration

### BE2-014 – Nộp bài với một video

**Hiện trạng:** Frontend yêu cầu học viên chọn đủ video góc trái và góc phải.

**Kết quả kiểm thử:** Khi chỉ chọn một video, Frontend hiển thị `Cần đủ video góc trái và góc phải.` và không gửi request add_post.

**Đánh giá cập nhật:** Dương xác nhận yêu cầu bài nộp cần cả hai video. Việc chặn bài nộp một video phù hợp với yêu cầu đã thống nhất; không cần sửa validation để cho phép nộp một video. Chưa kiểm thử độc lập validation Backend cho trường hợp thiếu video.

**Phối hợp:** Dương và Trọng.

**Trạng thái:** VERIFIED trong phạm vi yêu cầu và validation Frontend.

## 8. Các nội dung chưa thể xác minh

### 8.1. AI Server thực tế

Media/Grading Server hiện sử dụng Mock Grading. E2E-06 xác nhận hai job thành công và Backend lưu kết quả 0 điểm; E2E-07 xác nhận học viên xem được điểm và sai lệch hai góc tại trang chi tiết bài nộp.

Chưa đánh giá độ chính xác, thời gian xử lý và độ ổn định của mô hình AI thực tế. Cần xác nhận môi trường tích hợp và phạm vi được phê duyệt.

### 8.2. Kết quả HTML/ZIP

Chưa có API contract HTML/ZIP được xác nhận. Không tự bổ sung giao diện hoặc thay đổi Backend khi chưa thống nhất yêu cầu.

### 8.3. Phân quyền API regrade_post

Đã xác minh trong đợt kiểm thử trước: học viên không thấy nút Chấm lại; giảng viên có nút Chấm lại trong trường hợp phù hợp và thực hiện chấm lại thành công.

Chưa kiểm thử độc lập khả năng Backend từ chối yêu cầu của tài khoản không có quyền. Cần kiểm tra lại quyền xem kết quả phía giảng viên cho bài nộp E2E mới.

### 8.4. Thông báo lỗi Media Server

Frontend hiển thị Lỗi hệ thống khi Media Server không hoạt động. Hệ thống cho phép gửi lại bài sau khi dịch vụ được khôi phục. Có thể cải thiện nội dung thông báo; đây là đề xuất UX, không phải lỗi mới đã được xác nhận.

### 8.5. Reconnect và đồng bộ dữ liệu bị bỏ lỡ

RT-08 và E2E-12 xác nhận luồng tự động reconnect khi mạng trở lại và tiếp tục nhận thông báo mới trong phạm vi đã kiểm thử. Chưa xác nhận cơ chế đồng bộ đầy đủ các sự kiện phát sinh khi mất kết nối. Không coi reconnect thành công là bảo đảm không mất sự kiện.

### 8.6. Các giới hạn khác

- Chưa kiểm thử tải, bảo mật và triển khai production toàn diện.
- Một số test Backend có log lỗi trong nhánh xử lý dự phòng hoặc notification; 30/30 suite vẫn PASS, 311 test PASS và 2 skipped. Cần rà soát chất lượng mock và coverage riêng; không coi log này là bằng chứng lỗi production.
- E2E còn một số tiêu chí cần xác nhận; xem TEST_REPORT.md để biết phạm vi.
- Đã từng gặp lỗi thiếu bộ nhớ khi chạy nhiều tiến trình trên máy local. Sử dụng Vitest `--maxWorkers=1` và Jest `--runInBand` khi cần; không thay đổi cấu hình test chung chỉ vì giới hạn máy local.

## 9. Tổng hợp trạng thái

| Trạng thái | Số lượng |
|---|---:|
| RESOLVED | 6 |
| VERIFIED | 2 |
| PARTIALLY VERIFIED | 6 |
| NEED VERIFICATION | 3 |
| PENDING | 1 |
| DEFERRED | 0 |
| Tổng cộng | 18 |

## 10. Nguyên tắc xử lý tiếp theo

- Ưu tiên yêu cầu bắt buộc, thống nhất phạm vi với BE Integration Lead.
- Không tự ý thay đổi API contract hoặc làm trùng phần việc thành viên khác.
- Kiểm thử trên môi trường local được phép, dùng nhánh Git riêng và Pull Request khi phù hợp.
- Không công khai token, thông tin xác thực hoặc dữ liệu cá nhân.
- Không đánh dấu PASS cho các tiêu chí chưa có kết quả kiểm thử.

## 11. Kết luận

BE2 đã ghi nhận 18 hạng mục kỹ thuật. Sáu sự cố đã được xử lý, gồm ba sự cố môi trường và ba lỗi tích hợp Realtime/API. Hai hạng mục đã được xác minh trong phạm vi ghi nhận; các nội dung khác cần kiểm thử bổ sung hoặc thống nhất với team.

Backend và Frontend đã được cập nhật chính thức trên main. Kết quả local cho thấy các luồng nghiệp vụ chính hoạt động, nhưng chưa đủ căn cứ kết luận hệ thống hoàn thiện toàn diện. Danh sách này không phải danh sách 18 lỗi phần mềm đã được xác nhận.

## 12. Các hạng mục bổ sung sau tích hợp CONG-03

### BE2-015 – Socket.IO ngắt kết nối sau 200 giây

**Hiện tượng:** Kết nối đã xác thực bị Backend ngắt sau 200 giây nếu không gọi joinchat. Chat và thông báo không tiếp tục cập nhật trên kết nối bị ngắt.

**Nguyên nhân:** Timer chờ joinchat trong `src/events/events.gateway.ts` áp dụng cho kết nối sau xác thực.

**Hướng xử lý:** Sau khi thống nhất với Dương, bỏ timer chờ joinchat và phần quản lý timer tương ứng; giữ nguyên cơ chế xác thực và kiểm tra quyền hội thoại. Không thêm yêu cầu joinchat giả để duy trì kết nối.

**Kết quả:** Backend build thành công; Jest 30/30 suites, 311 PASS, 2 skipped. RT-09 duy trì kết nối hơn 6 phút và nhận thông báo mới lúc 01:06, không thấy log timeout trong ảnh Backend tương ứng.

**Bàn giao:** Commit Backend `97f0aa2` đã push vào `beta/main`. Patch tại [BE2-015.patch](./backend-patches/BE2-015.patch) đã merge qua PR #6 (`bc08ea2`) trong repo chung. Patch là bản bàn giao, không cần áp dụng lại trên Backend đã chứa commit sửa lỗi.

**Giới hạn:** Chưa xác minh đầy đủ việc thu hồi xác thực trên kết nối dài hạn (BE2-004).

**Trạng thái:** RESOLVED.

### BE2-016 – Danh sách hội thoại không hiển thị tin nhắn cuối

**Hiện tượng:** Danh sách hội thoại hiển thị nội dung mặc định hoặc thời gian không đúng dù đã có tin nhắn.

**Nguyên nhân:** Backend trả trường `lastmessage` nhưng Frontend chưa hỗ trợ biến thể tên trường chữ thường này.

**Hướng xử lý:** Bổ sung alias `lastmessage` trong `frontend/src/features/chat/api.ts`, giữ các alias hiện có. Thêm bốn test chuẩn hóa tại `frontend/test/cong-chat-normalize.test.ts`.

**Kết quả:** RT-04 retest thành công theo xác nhận người kiểm thử; Frontend 84/84 test PASS trước merge cuối.

**Bàn giao:** Commit `6df2532`, PR #5, merge commit `7ca6a54`.

**Trạng thái:** RESOLVED.

### BE2-017 – Notification API trả mã 1009 cho học viên

**Hiện tượng:** Học viên không tải được thông báo của chính mình, API trả `1009 – Not access`.

**Nguyên nhân:** Frontend truyền userId vào yêu cầu get_notification; Backend xử lý trường này theo luồng truy vấn đối tượng đích dành cho giảng viên thay vì luồng thông báo của người dùng hiện tại.

**Hướng xử lý:** Bỏ userId khỏi body của listNotifications trong `frontend/src/features/notifications/api.ts`; dùng phiên xác thực do shared API client cung cấp. Giữ nguyên kiểm tra quyền Backend. Cập nhật test `frontend/test/nhan.test.tsx` để xác nhận body không chứa userId.

**Kết quả:** Học viên tải được thông báo; RT-05 và E2E-10 xác nhận thông báo mới xuất hiện trong các trường hợp đã thử. Frontend 84/84 test PASS trước merge cuối.

**Bàn giao:** Commit `6df2532`, PR #5, merge commit `7ca6a54`.

**Trạng thái:** RESOLVED.

### BE2-018 – Trải nghiệm xem kết quả chấm điểm AI

**Hiện tượng:** Trang hồ sơ học viên hiển thị bài nộp và Bình luận 1 nhưng không hiển thị điểm; mở bình luận không thấy nội dung hệ thống.

**Kết quả phân tích:** API get_comment trả code 1000, score dạng chuỗi `"0"`, detail_mistakes có dữ liệu và poster là SystemBot. getGrade dùng điều kiện score != null nên không bỏ qua điểm 0. API bình luận chủ động lọc SystemBot; GradePanel được render trên PostDetailPage khi bài có exerciseId và đáp ứng điều kiện hiển thị.

**Kết quả kiểm thử:** Mở trực tiếp trang chi tiết bài nộp E2E xác nhận hiển thị Điểm: 0, sai lệch góc trái/phải đều 0 và liên kết về bài tập mẫu. Source PostCard cung cấp đường dẫn chi tiết qua thời gian đăng bài.

**Đánh giá:** Không xác nhận lỗi chức năng chấm điểm; điểm 0 là dữ liệu Mock. Người dùng khó nhận biết đường dẫn xem chi tiết và bộ đếm bình luận có thể tính cả SystemBot trong khi danh sách bình luận loại bỏ tài khoản này.

**Hướng xử lý:** Chưa sửa source code. Trao đổi với Trọng và team về vị trí hiển thị điểm, khả năng nhận biết đường dẫn, quy ước bộ đếm bình luận. Xác nhận thao tác nhấn thời gian đăng, xem điểm phía giảng viên và kết quả sau F5 trước khi chốt E2E-07.

**Trạng thái:** PENDING (thống nhất UX và hoàn tất kiểm thử).

# Báo cáo rà soát bảo mật Backend (BE2)

Phạm vi: `backend/src/**` tại nhánh `Cong-fix-backend-realtime-stability-v2`, rà soát bằng đọc code, chạy test Jest (Prisma được mock) và một số thử nghiệm cô lập. Không có PostgreSQL, Elasticsearch, FCM hay media server thật nên mọi kết luận về hành vi trên hạ tầng thật đều ghi rõ là chưa kiểm chứng.

Không có giá trị secret/credential nào được ghi trong tài liệu này.

## 0. Tóm tắt

| Nhóm | Nội dung |
|---|---|
| Đã sửa và có test (FIXED) | SEC-01 `/users*` không xác thực và lộ `password`/`token`; SEC-02 `DELETE /delete_post/:id` không xác thực và không kiểm tra sở hữu; SEC-03 `videoId` từ URL công khai chèn được vào đường dẫn gọi media server |
| Chỉ phát hiện, chưa sửa (OPEN / NEED-CONFIRMATION) | SEC-04 đến SEC-26 |
| Cần BE Lead quyết định trước khi merge | Đổi hợp đồng `/users*` và `/delete_post` (thêm xác thực, quyền admin theo `ADMIN_PHONES`); mọi mục NEED-CONFIRMATION bên dưới |

Quy ước mức độ (dựa trên bằng chứng đã có, không cảm tính):

- P0: chiếm quyền hoặc lộ credential của người dùng bất kỳ, không cần đăng nhập.
- P1: leo thang quyền, giả mạo dữ liệu có ý nghĩa nghiệp vụ, hoặc làm sập dịch vụ mà không cần quyền; hoặc credential đã lộ.
- P2: lộ dữ liệu có giới hạn, lỗ hổng cần điều kiện, lỗi toàn vẹn dữ liệu có thể xảy ra trong vận hành.
- P3: hardening, độ tin cậy, nợ kỹ thuật.

Ghi chú về vai trò: signup nhận `role` từ client (`auth.dto.ts:25-26`, `auth.service.ts:33-37`), nên bất kỳ ai cũng tự đăng ký được role `GV` (đề môn học slide 24 cho phép tự đăng ký GV hoặc HV, theo lead đã đọc đề). Vì vậy role `GV` không phải quyền quản trị. Đây là nguyên nhân gốc của SEC-04 và là lý do hợp đồng admin dùng danh sách `ADMIN_PHONES`.

## 1. Thay đổi đã thực hiện (có test)

### 1.1. Hợp đồng sau khi sửa (cần BE Lead xác nhận trước khi merge)

| Thành phần | Trước | Sau |
|---|---|---|
| `TokenGuard` | Chỉ đọc `body.token` | Đọc `body.token` hợp lệ (string không rỗng); nếu không có thì đọc `Authorization: Bearer <token>`. Thiếu/sai token: 401 mã `9998`. Tài khoản LOCKED: 401 mã `9991`. SystemBot bị từ chối như cũ |
| `AdminGuard` (mới) | Không có | Cho phép khi `user.phonenumber` nằm trong `ADMIN_PHONES` (phân tách bằng dấu phẩy, trim, bỏ phần tử rỗng, đọc qua `ConfigService`). Thiếu hoặc rỗng: từ chối tất cả (fail-closed), mã `1009` |
| `/users` (5 route) | Không guard; `GET /users` trả cả `password` và `token` của mọi user | `@UseGuards(TokenGuard, AdminGuard)`; mọi response bỏ `password` và `token`; `findAll` không còn select hai cột này |
| `DELETE /delete_post/:id` | Không xác thực, không kiểm tra sở hữu | `TokenGuard`; cho phép chủ bài hoặc admin (cùng logic `ADMIN_PHONES`); người khác `1009`; bài không tồn tại hoặc id không phải UUID: `9992`; bài bị xóa song song: `9992` |
| `MediaService.getVideoResponse` | Nối thẳng `videoId` vào URL | Chỉ nhận `^[A-Za-z0-9_-]{1,128}$` |

Theo đề (lead đã đọc): slide 29 nói GV không xóa bài của người khác, slide 31 cấm user tự xóa tài khoản, nên `DELETE /users/:id` và xóa bài của người khác chỉ dành cho admin.

Cần vận hành: đặt `ADMIN_PHONES` (đã thêm dòng trống kèm comment vào `backend/.env.example`). Nếu để trống thì không ai quản trị được `/users` và không ai xóa được bài của người khác. Chủ bài vẫn xóa được bài của mình.

Tác động tương thích: client gọi `/users*` hoặc `/delete_post` không token sẽ nhận 401. FE cần gửi `Authorization: Bearer` (các route này không có `token` trong body hoặc DTO whitelist từ chối field thừa). Dữ liệu trả về thành công của `GET /users` và `PATCH /users/:id` giữ nguyên trừ hai field credential.

### 1.2. Bảng

| ID | Mô tả | Mức | File:dòng | Nguyên nhân | Bằng chứng | Cách xử lý | Trạng thái |
|---|---|---|---|---|---|---|---|
| SEC-01 (REVIEW-02) | `/users` POST/GET/GET:id/PATCH/DELETE không guard; `GET /users` trả `password` và `token` của mọi user; `POST /users` tạo được user role GV; `PATCH` đổi role/password/status; `DELETE` xóa user | P0 | `backend/src/users/users.controller.ts:41-88` (guard ở dòng 52), `users.service.ts:42-58`, `common/guards/admin.guard.ts` | Controller không dùng guard; service chọn cả `password` và `token`; không có cơ chế admin | `backend/test/users/users.access-control.spec.ts`: 5 route x (không token 401/9998, token sai 401/9998, SystemBot 401/9998, admin LOCKED 401/9991, HV 1009, GV không thuộc ADMIN_PHONES 1009, allowlist thiếu/rỗng 1009, admin thành công và response không chứa `password`/`token`) cộng kiểm tra `select` không có credential, `isAdminPhone`, `TokenGuard`. Kiểm tra đột biến: bỏ AdminGuard hoặc đổi logic thành `role === 'GV'` làm 32 test fail | `TokenGuard` + `AdminGuard`, strip credential ở controller, bỏ credential khỏi `select` | FIXED (cần BE Lead xác nhận hợp đồng) |
| SEC-02 (REVIEW-03 phần quyền) | `DELETE /delete_post/:id` không xác thực, ai cũng xóa được bài của người khác (IDOR); id sai định dạng hoặc bài không tồn tại ném lỗi Prisma thô | P1 | `posts.controller.ts:109-115`, `posts.service.ts:507-538` | Không guard, `deletePost(postId)` không biết người gọi | `backend/test/posts/delete-post.spec.ts`: không token, token sai, LOCKED, chủ bài, chủ bài khi allowlist rỗng, admin, GV khác không phải admin (1009), HV khác (1009), allowlist thiếu/rỗng (1009), bài không tồn tại, id không phải UUID (P2023), xóa song song (P2025), lỗi DB khác không bị nuốt | Guard + kiểm tra chủ bài hoặc admin; map P2023/P2025 sang `9992`; giữ `searchService.removePost` và message cũ | FIXED (cần BE Lead xác nhận hợp đồng) |
| SEC-03 | `GET /videos/:id/stream` và `/download` không xác thực; `:id` được Express giải mã `%2F` thành `/`, rồi nối vào `${MEDIA_BASE_URL}/v1/videos/${id}/download` kèm header API key. `..%2F..%2Fx` hoặc `%3F` đổi được đường dẫn gọi tới media server và trả nội dung về cho người gọi | P1 | `posts/media.service.ts:171-195` (kiểm tra ở dòng 172-176), `posts/media.controller.ts:10-56` | Tham số URL công khai không được kiểm tra trước khi nối chuỗi | Thử cô lập bằng Express: id `..%2F..%2Fadmin%2Fconfig` cho `req.params.id = ../../admin/config` và URL chuẩn hóa `http://media.local:8000/admin/config/download`. `backend/test/posts/media-video-id.spec.ts`: 8 id độc hại bị từ chối và không gọi `fetch`, 2 id hợp lệ vẫn gọi đúng URL | Whitelist ký tự cho `videoId` (media server trong repo dùng UUID4). Tác động thực tế phụ thuộc các endpoint GET của media server thật, chưa kiểm chứng | FIXED (id không hợp lệ hiện trả HTTP 500 kèm message, xem SEC-21) |

## 2. Bảng route HTTP (toàn bộ controller trong `backend/src`)

Ký hiệu: TG = `TokenGuard`; "svc" = service tự tra token trong body; GV-as-admin = kiểm tra `role === 'GV'` dùng như quyền admin (không an toàn, xem SEC-04).

| Route | Xác thực | Quyền hoặc sở hữu | Nhận xét |
|---|---|---|---|
| POST signup, login, get_verify_code, check_verify_code | Không (công khai) | Không | Xem SEC-05, SEC-06, SEC-07 |
| POST logout | token trong DTO, svc | Chủ token | Chỉ xóa `token` của user, không xóa device FCM (SEC-14) |
| POST change_info_after_signup | token trong DTO, svc, sau multer | Chủ token | Multer chạy trước, không giới hạn kích thước (SEC-08) |
| GET/POST/PATCH/DELETE users, users/:id | TG + AdminGuard | Admin (ADMIN_PHONES) | FIXED (SEC-01) |
| POST get_user_info, change_password, set_block, check_new_version, get_list_blocks | TG | Chủ token; `get_list_blocks` có `user_id` dành cho GV-as-admin (`block.service.ts:100`) | SEC-04 |
| POST set_user_info | token trong DTO, svc (`authenticateProfileUpdate`), sau multer | Chủ token | Xác thực hợp lệ nhưng muộn; SEC-08 |
| POST add_post | svc (`posts.service.ts:61`), sau multer | HV phải nộp bài cho bài GV, đã ghi danh, không bị chặn | SEC-08, SEC-17 |
| POST get_post | svc | `user_id` chỉ GV-as-admin (`posts.service.ts:556`) | SEC-04 |
| GET get_post/:id (legacy) | Không | Không | Luôn gọi `getPost('', id)` nên token rỗng không khớp user nào và trả `9998`. Route chết, không phải lỗ hổng (P3) |
| POST edit_post | svc | GV và chủ bài, không có HV nộp | Đúng; ghi CAS trên bản ghi |
| DELETE delete_post/:id | TG | Chủ bài hoặc admin | FIXED (SEC-02) |
| POST get_list_posts | Token tùy chọn | Công khai nếu không token; `user_id` impersonation chỉ GV-as-admin (`posts.service.ts:749`) | SEC-04; feed công khai cần BE Lead xác nhận |
| POST check_new_item | Không | Không | Chỉ trả số đếm |
| POST search | svc | Chặn block | |
| POST get_saved_search | svc | `user_id` chỉ GV-as-admin (`search-history.service.ts:27`) | SEC-04 |
| POST del_saved_search | svc | Chủ bản ghi (`search-history.service.ts`, kiểm tra `history.userId`) | Đúng |
| POST get_comment | svc | `user_id` chỉ GV-as-admin (`posts.service.ts:1225`) | SEC-04 |
| POST like_post, report_post | svc | Chặn block, chống trùng report bằng unique | Xem mục 4 |
| POST set_comment | svc | Không kiểm tra role khi gửi `score` | SEC-09 |
| POST regrade_post | svc | Không kiểm tra role hay sở hữu | SEC-10 |
| POST get_list_reports | svc | GV-as-admin (`posts.service.ts:1934`) | SEC-04 |
| POST get_list_students, get_requested_enrollment | svc | GV; `user_id` chỉ GV-as-admin (`courses.service.ts:185,249`) | SEC-04 |
| POST get_list_courses_of_student | svc | Không kiểm tra `user_id` thuộc ai | SEC-12 |
| POST set_approve_enrollment | svc | GV là giáo viên của yêu cầu | Giao dịch nguyên tử (mục 4) |
| POST set_request_course | svc | HV chỉ cho chính mình | Trùng yêu cầu trả `1001` (SEC-19) |
| POST get_list_courses | svc | | |
| POST get_grading_tasks, get_teacher_pose, set_teacher_pose, submit_grading_result, get_grading_result | svc | Đều kiểm tra role hoặc chủ bài hoặc ghi danh | Đúng; riêng race ghi file zip: SEC-18 |
| POST set_devtoken | TG | Chủ token | SEC-14 |
| POST get_notification | TG | `user_id` chỉ GV-as-admin (`notifications.service.ts:25`) | SEC-04 |
| POST set_read_notification | TG | Chủ thông báo | Đúng |
| POST get_push_settings, set_push_settings | TG | Chủ token | |
| POST get_list_conversation, get_conversation, set_read_message, set_send_message, delete_message, delete_conversation | TG | Thành viên cuộc hội thoại; xóa tin chỉ người gửi | Đúng |
| GET videos/:id/stream, videos/:id/download | Không | Không | SEC-03 đã sửa phần chèn đường dẫn; truy cập công khai theo thiết kế, SEC-11 |
| POST search/sync-all | Không | Không | SEC-13 |

## 3. Phát hiện chưa sửa

| ID | Mô tả | Mức | File:dòng | Nguyên nhân | Bằng chứng | Cách xử lý đề xuất | Trạng thái |
|---|---|---|---|---|---|---|---|
| SEC-04 | "GV" được dùng như admin ở nhiều nơi nhưng ai cũng tự đăng ký GV được. Tài khoản GV tự đăng ký đọc được thông báo, lịch sử tìm kiếm, danh sách chặn của người khác (`user_id`), đóng vai người xem khác khi gọi get_post/get_comment/get_list_posts, đọc toàn bộ báo cáo vi phạm kèm người báo cáo | P1 | `notifications.service.ts:25`, `search-history.service.ts:27`, `block.service.ts:100`, `posts.service.ts:556,749,1225,1934`, `courses.service.ts:185,249`; nguồn gốc `auth.dto.ts:25-26` | Hai khái niệm "giáo viên khóa học" và "quản trị" dùng chung role | Đọc code, chưa chạy thử trên server thật. Cùng nguyên nhân làm `/users` và `/delete_post` phải dùng `ADMIN_PHONES` | Dùng chung `isAdminPhone` (đã export từ `admin.guard.ts`) cho các tham số `user_id`; hoặc thêm cột role/admin thật qua migration. Cần BE Lead quyết định; đừng đổi `signup` khi chưa có quyết định | NEED-CONFIRMATION |
| SEC-05 | `signup` và `get_verify_code` trả `verifyCode` ngay trong response; không có kênh SMS. Hậu quả: người ngoài biết số điện thoại là lấy được mã | P0 nếu triển khai ngoài demo | `auth.service.ts:42,125` | Mã xác thực được trả về thay vì gửi qua kênh riêng | Đọc code. Xem thêm SEC-06 | Gửi mã qua SMS/OTP provider, không trả về trong response; hoặc chỉ trả khi cờ môi trường dev. Hiện chưa có kênh gửi mã nào khác nên cần thống nhất với FE trước | NEED-CONFIRMATION (lead yêu cầu chỉ ghi nhận) |
| SEC-06 | Chiếm tài khoản không cần mật khẩu: với tài khoản đang đăng xuất (`token = null`), `get_verify_code` trả mã, `check_verify_code` cấp token mới. Kèm theo mã không có thời hạn, không giới hạn số lần thử | P0 nếu triển khai ngoài demo | `auth.service.ts:96-127` (`get_verify_code`, điều kiện `user.token` ở dòng 108), `auth.service.ts:129-160` (cấp token ở dòng 156), `auth/verification.service.ts:47-50` (`validateCode` không kiểm tra thời hạn) | Cùng nguyên nhân SEC-05; `checkVerifyCode` chấp nhận mã thay cho mật khẩu | Đọc code và luồng, chưa chạy thử trên server thật | Tách luồng xác thực số điện thoại khi đăng ký khỏi luồng đăng nhập; thêm thời hạn (ví dụ 5 phút), giới hạn thử, xóa mã sau khi dùng đã có | NEED-CONFIRMATION |
| SEC-07 | Mật khẩu lưu và so sánh plaintext (login, đổi mật khẩu), trái yêu cầu phi chức năng "dữ liệu privacy cần mã hóa" (slide 33 của đề). `password` được select cùng toàn bộ bản ghi user ở nhiều nơi | P1 | `auth.service.ts:66`, `users/account.service.ts:19`, `prisma/schema.prisma:26`, `users.service.ts:26-36` | Thiết kế ban đầu | Đọc code | Băm bằng scrypt (có sẵn trong Node) hoặc bcrypt/argon2, lưu kèm tham số; nâng cấp trong suốt khi login thành công (so sánh plaintext nếu chưa băm, rồi ghi băm); giữ DTO hiện tại (6-10 ký tự chữ-số) hoặc nới lỏng. Không làm trong đợt này vì cần migration dữ liệu | OPEN (chỉ đề xuất, chưa làm) |
| SEC-08 | Upload multipart không giới hạn kích thước, giữ trong RAM, và token chỉ được kiểm tra trong service sau khi multer đã đọc toàn bộ file. Người chưa đăng nhập gửi file rất lớn tới `add_post`, `edit_post`, `set_user_info`, `change_info_after_signup` gây cạn RAM. Mỗi upload còn nhân bản buffer 2-3 lần (`Uint8Array`, `Blob`, `FormData`) | P1 | `posts.controller.ts:49,85`, `users.controller.ts:109`, `auth.controller.ts:68`, `posts/media.service.ts:86-110` | `FileFieldsInterceptor` không đặt `limits`; multer mặc định không giới hạn và dùng bộ nhớ; chỉ `grading.controller.ts:48,64` đặt giới hạn | Đọc code; chưa gửi file lớn thử | Đặt `limits.fileSize` và `files` cho từng route (giá trị cần BE Lead quyết định theo yêu cầu video); dùng `TokenGuard` với header Bearer cho route upload để từ chối trước khi multer chạy (guard chạy trước interceptor, nhưng token nằm trong multipart nên guard không đọc được `body.token`); cân nhắc ghi đĩa tạm thay vì RAM | OPEN |
| SEC-09 | `set_comment` gửi `score` cho phép bất kỳ người dùng đăng nhập nào tạo comment điểm nhân danh SystemBot trên bài bất kỳ (kể cả HV tự chấm điểm bài của mình). Đồng thời kích hoạt thông báo "bình luận" tới chủ bài | P1 | `posts.service.ts:1330-1355` (`hasScore`, `commentAuthorId`) | Đường "score legacy" không kiểm tra role hay sở hữu | Đọc code; `KNOWN_ISSUES.md` ghi giữ legacy theo quyết định A1 | Chuyển ghi điểm sang API chuyên dụng (đã có `submit_grading_result`), hoặc giới hạn `score` cho đúng actor; cần quyết định tương thích client | NEED-CONFIRMATION |
| SEC-10 | `regrade_post` chỉ kiểm tra token tồn tại: không kiểm tra role, sở hữu, tài khoản LOCKED. Bất kỳ ai xóa được toàn bộ comment điểm của SystemBot trên bài bất kỳ, đặt lại trạng thái chấm, kích hoạt chấm lại (tốn GPU ở chế độ server) | P1 | `posts.service.ts:1880-1931` | Thiếu kiểm tra quyền; `KNOWN_ISSUES.md` mục 8.3 ghi chưa kiểm thử khả năng từ chối của Backend | Đọc code: không có nhánh từ chối nào. Chưa viết test vì hành vi mong muốn (chủ bài, GV khóa học hay admin) chưa được quyết định | Cho phép chủ bài hoặc GV của khóa học hoặc admin; từ chối LOCKED (`9991`); xóa comment và đổi trạng thái trong một transaction | NEED-CONFIRMATION |
| SEC-11 | `videos/:id/stream` và `download` công khai, không token; URL video và avatar lưu trong DB có thể bị chia sẻ/đoán. Ngoài ra trả `error.message` thô trong HTTP 500 | P2 | `posts/media.controller.ts:10-100` | Thiết kế để thẻ `<video>` phát trực tiếp; không có kiểm soát quyền | `KNOWN_ISSUES.md` mục "Chính sách hiển thị" đã liệt kê | Xác nhận chính sách media công khai; nếu cần bảo vệ thì dùng URL ký có hạn hoặc token ngắn hạn; trả mã lỗi chung thay vì `error.message` | NEED-CONFIRMATION |
| SEC-12 | `get_list_courses_of_student` nhận `user_id` bất kỳ và trả danh sách giáo viên đã ghi danh của học viên đó cho mọi người đã đăng nhập | P2 | `courses.service.ts:120-170` | Không kiểm tra `requester.id === user_id` hay quyền admin | Đọc code (có test chỉ kiểm tra luồng đúng) | Chỉ cho chính học viên, giáo viên của học viên, hoặc admin | OPEN |
| SEC-13 | `POST /search/sync-all` không xác thực; mỗi lần gọi đọc toàn bộ bài viết và user rồi đánh chỉ mục lại Elasticsearch (khuếch đại tải). Startup đã tự đồng bộ ở `onModuleInit`, route này không cần công khai | P2 | `search/search.controller.ts:8-11`, `search/search.service.ts:232-244` | Thiếu guard | Đọc code | `TokenGuard` + `AdminGuard` (hai dòng, nhưng đổi hợp đồng nên chưa làm); hoặc xóa route | OPEN |
| SEC-14 (REVIEW-08) | FCM và device token: xem mục 5 | P2 | `events/events.gateway.ts:286-343`, `devices/devices.service.ts:10-37`, `auth/auth.service.ts:85-95` | Xem mục 5 | Xem mục 5 | Xem mục 5 | NEED-CONFIRMATION |
| SEC-15 (REVIEW-05) | Socket.IO không có idempotency: xem mục 6 | P2 | `events/events.gateway.ts:164-178` | Xem mục 6 | Xem mục 6 | Xem mục 6 | NEED-CONFIRMATION |
| SEC-16 (REVIEW-04) | Giao dịch và đồng thời: xem mục 4 | P2 | Nhiều file, xem mục 4 | Xem mục 4 | Xem mục 4 | Xem mục 4 | OPEN |
| SEC-17 (REVIEW-06) | Media: file tạm, rác media, timeout, handler tiến trình: xem mục 7 | P2 | `posts/media.service.ts`, `main.ts` | Xem mục 7 | Xem mục 7 | Xem mục 7 | OPEN |
| SEC-18 | `submit_grading_result` ghi file zip trước khi chiếm trạng thái bằng `updateMany`; hai request song song ghi cùng đường dẫn, request thua vẫn ghi đè file của request thắng; lỗi sau khi chiếm trạng thái để bài ở `DONE` mà không có comment điểm và không nộp lại được | P2 | `grading/grading.service.ts:278,287,300-307` | Ghi file, chiếm trạng thái, xóa và tạo comment không nằm trong cùng đơn vị nguyên tử | Đọc code | Chiếm trạng thái trước rồi ghi file ra tên tạm và đổi tên; gộp `deleteMany` + `create` comment vào `$transaction` | OPEN |
| SEC-19 | Mọi lỗi Prisma (kể cả vi phạm unique, không tìm thấy bản ghi) bị filter chuyển thành HTTP 200 mã `1001` "Can not connect to DB"; `set_request_course` trùng yêu cầu, `set_block` song song, `set_devtoken` song song đều rơi vào đây. Client không phân biệt được lỗi dữ liệu với sự cố DB | P3 | `common/filters/http-exception.filter.ts:57-66`, `courses.service.ts:348` | Một nhánh chung cho mọi `PrismaClientKnownRequestError` | Đọc code | Map `P2002` sang `ACTION_DONE_PREVIOUSLY`, `P2025` sang `NO_DATA`; phát hiện bản ghi đã tồn tại trước khi tạo | OPEN |
| SEC-20 | Đăng nhập/mã xác thực không giới hạn tần suất (dò mật khẩu 6-10 ký tự chữ-số), JSON body 20 MB cho mọi route, không có helmet/throttle | P2 | `main.ts:29-37`, `auth.service.ts:46-81` | Chưa có rate limit | Đọc code, `grep` không thấy Throttler | `@nestjs/throttler` cho `/login`, `/get_verify_code`, `/check_verify_code`; giảm giới hạn body cho route không upload | OPEN |
| SEC-21 | Token phiên: cột `users.token` không có unique/index (mỗi request quét bảng), không hết hạn, một token mỗi user (đăng nhập thiết bị mới làm hỏng phiên cũ, logout một thiết bị đăng xuất tất cả), socket nhận token qua query string (lọt vào log proxy), `error.message` thô gửi qua socket và HTTP 500 của media, `ValidationPipe` toàn cục không áp dụng cho gateway nên tin nhắn qua socket không bị kiểm tra độ dài/kiểu, CORS `*`, phân trang không chặn trên (`count` lớn) ở nhiều route | P3 | `prisma/schema.prisma:32`, `events/events.gateway.ts:24,54,176,192`, `main.ts:39`, `posts.service.ts` (`getListPosts`, `getComment`), `search-history.service.ts:33-34` | Thiết kế/chưa hardening | Đọc code | Thêm `@@unique`/index cho `token` (cần migration); hết hạn và nhiều phiên; bỏ query token ở socket; `@UsePipes` cho handler socket; giới hạn `count` (grading đã chặn 50) | OPEN |
| SEC-22 | Lịch sử Git chứa fallback Cloudinary hard-code: xem mục 8 | P1 | Lịch sử Git, không còn ở HEAD | Fallback trong `media.service.ts` ở các commit cũ | Mục 8 | Mục 8 | OPEN (cần BE Lead) |
| SEC-23 | Fallback credential Elasticsearch trong source (`elastic` / giá trị mặc định yếu) khi thiếu biến môi trường, cùng loại với C3 | P2 | `search/search.module.ts:15-16` | Giá trị mặc định cho tiện dev | Đọc code | Bỏ fallback, thất bại nhanh khi thiếu cấu hình ở production | OPEN |
| SEC-24 | `.gitignore` của backend không có `temp_media/` và thư mục kết quả chấm (`data/grading-results`); README BE2 đã ghi cần tránh đưa video lên Git | P3 | `backend/.gitignore` (thiếu mục) | Chưa khai báo | `grep temp_media` trong `.gitignore` không có kết quả | Thêm hai mục vào `.gitignore` | OPEN |
| SEC-25 | Test hiện chỉ dùng Prisma mock, không chứng minh hành vi trên PostgreSQL. `notifications.e2e-spec.ts` không khớp `testRegex` (`.spec.ts$`) nên `npm test` không chạy; cần DB thật để chạy `test:e2e`. Không có test nào gửi FCM, upload media thật hay chạy Elasticsearch thật | P3 | `backend/package.json` (khối `jest`), `backend/test/notifications/notifications.e2e-spec.ts` | Phạm vi test | Đọc cấu hình | Bổ sung test tích hợp trên PostgreSQL cho like toggle, set_comment, serializable chat | OPEN |
| SEC-26 | Route legacy `GET get_post/:id` luôn trả `9998` (token rỗng); `getConversation` nạp cả bản ghi `User` đầy đủ (kể cả `password`, `token`) qua `include` nhưng chỉ map id/username/avatar nên hiện chưa lộ | P3 | `posts.controller.ts:117-122`, `conversations.service.ts:144` | Route chết; `include` thừa | Đọc code | Bỏ route hoặc ghi rõ; đổi `include` sang `select` các field cần | OPEN |

## 4. REVIEW-04: giao dịch và đồng thời

`prisma.$transaction` chỉ dùng ở 4 nơi (`grep` trong `src`, bỏ qua spec):

| Nơi | Isolation | Retry | Ghi chú |
|---|---|---|---|
| `conversations.service.ts:394-403` (`runSerializableTransaction`, dùng cho `set_send_message` và `delete_conversation`) | Serializable | Tối đa 5 lần với `P2034`; thêm `P2002` khi tạo cuộc hội thoại (`retryUnique`) | Hợp lý. Hết lần thử thì ném lỗi Prisma và client nhận `1001` (SEC-19). Unique `(partnerAId, partnerBId)` hỗ trợ, nhưng chỉ khi luôn tạo theo thứ tự đã sắp xếp (đã làm ở dòng 307); dữ liệu cũ có thể trùng (KNOWN_ISSUES "Dữ liệu cũ") |
| `courses.service.ts:63-69` (`set_approve_enrollment`) | Mặc định (Read Committed) | Không | Tạo `Enrollment` và xóa `EnrollmentRequest` nguyên tử. Unique `(studentId, teacherId)` chống trùng; duyệt song song thì một request nhận `1001` |
| `notifications.service.ts:92-99` (`set_read_notification`) | Mặc định | Không | Đọc rồi cập nhật rồi đếm |
| `posts.service.ts:1413` (`set_comment` dạng văn bản) | Mặc định | Không | Chỉ bao create comment và đọc lại danh sách; thông báo và publish nằm ngoài |

Ghi nhiều bản ghi chưa nằm trong transaction:

| Luồng | File:dòng | Rủi ro |
|---|---|---|
| `add_post`: upload video trái, upload video phải, tạo post, đánh chỉ mục ES, tạo thông báo từng học viên | `posts.service.ts:138-290` | Upload thứ hai hoặc `post.create` lỗi để lại media mồ côi (SEC-17). Chấm điểm ở chế độ server chạy trong tiến trình (`:204`), restart là bài kẹt `GRADING` (không có job quét lại) |
| `edit_post`: upload mới trước khi cập nhật có điều kiện | `posts.service.ts:410-497` | Cập nhật CAS thất bại (`P2025`) thì media vừa tải lên bị bỏ; media cũ không bao giờ xóa |
| `delete_post`: xóa DB, rồi xóa ES | `posts.service.ts:520-537` | Lỗi ES chỉ log (`search.service.ts` nuốt lỗi); media không bị xóa; bài nộp tham chiếu `exerciseId` (VarChar không có FK) trở thành tham chiếu treo |
| `regrade_post`: xóa comment điểm, cập nhật trạng thái, chấm nền | `posts.service.ts:1880-1931` | Hỏng giữa chừng: mất điểm nhưng trạng thái cũ |
| `triggerPoseGrading`: tạo comment điểm, rồi cập nhật trạng thái | `posts.service.ts:1839-1858` | Hỏng giữa chừng: có điểm nhưng trạng thái chưa `DONE` |
| `submit_grading_result` | `grading.service.ts:278-307` | SEC-18 |
| `like_post`: CAS mảng `likeIds`, publish, thông báo | `posts.service.ts:1446-1476` | Xem bên dưới |
| `set_comment` dạng điểm: tạo comment không bao transaction | `posts.service.ts:1412` | Điểm hợp đồng legacy |
| `set_devtoken`: `findUnique` rồi `create`/`update` | `devices.service.ts:10-37` | Hai request song song: một nhận `1001` (P2002); nên dùng `upsert` |
| `set_block`: `findUnique` rồi `create`/`delete` | `users/block.service.ts:57` | PK `(blockerId, blockedId)` chống trùng; song song thì `1001` |

Race cụ thể:

- `like_post` (toggle): đọc `likeIds`, ghi bằng `update` có điều kiện `likeIds: { equals: ... }`, thử lại tối đa 8 lần (`posts.service.ts:1446-1471`). Đúng về nguyên tắc (compare-and-swap) nhưng không có bảng like hay unique để DB tự bảo đảm; hơn 8 va chạm thì lỗi `P2025` thô (`1001`). Hai lần bấm nhanh của cùng người dùng là hai lần đảo trạng thái (bỏ thích), đã nằm trong "Upload trùng / retry" của KNOWN_ISSUES. Hành vi của `equals` trên mảng `uuid[]` chưa kiểm chứng trên PostgreSQL thật.
- `set_comment` văn bản: không có khóa idempotency nên gửi lại sau khi mất kết nối tạo comment trùng; không thể dùng unique vì comment trùng nội dung là hợp lệ.
- `report_post`: `findUnique` rồi `create`, bắt `P2002` (`posts.service.ts:1552`); unique `(postId, userId)` có trong `schema.prisma:216`. Đúng.
- Ghi danh: `Enrollment` và `EnrollmentRequest` đều có unique `(studentId, teacherId)` (`schema.prisma:229,242`). `set_request_course` không kiểm tra đã ghi danh hay đã có yêu cầu trước khi `create` (`courses.service.ts:348`), nên trùng thì `1001` (SEC-19); HV đã ghi danh vẫn tạo được yêu cầu, duyệt xong thì `enrollment.create` vi phạm unique và yêu cầu nằm lại đến khi GV từ chối.
- `online` của user: `handleDisconnect` kiểm tra rồi `await update`, trong khi kết nối mới có thể cập nhật `online: true` xen vào (`events.gateway.ts:103-124`); thứ tự hai ghi không được bảo đảm, có thể kết thúc ở `online=false` khi vẫn đang kết nối (P3).

Lưu ý quan trọng: toàn bộ test hiện mock Prisma, nên không chứng minh được isolation Serializable, hành vi `equals` trên mảng, lỗi `P2002`/`P2034` hay rollback trên PostgreSQL thật.

## 5. REVIEW-08: FCM và device token

| Điểm | Bằng chứng | Mức |
|---|---|---|
| Gửi bằng endpoint FCM legacy `https://fcm.googleapis.com/fcm/send` với server key (`Authorization: key=`) | `events.gateway.ts:307-312`. Google đã chuyển FCM sang HTTP v1 (OAuth2 service account); chưa xác minh được ngày ngừng chính xác của endpoint này trong phiên rà soát và không có test gửi thật | P2, chưa kiểm chứng |
| Chỉ đọc `response.ok`, bỏ qua `results[].error` (`NotRegistered`, `InvalidRegistration`) nên token chết không bao giờ bị xóa; không có chỗ nào xóa `Device` (`grep device.delete`/`deleteMany` trong `src` không thấy) | `events.gateway.ts:334-336`; `devices.service.ts` | P2 |
| Đăng ký: `set_devtoken` cần token hợp lệ, `findUnique` rồi `create`/`update` theo `(userId, devToken)`. Một người dùng có nhiều thiết bị là hợp lệ. `devtoken` trong `LoginDto` bị `login` bỏ qua | `devices.service.ts:10-37`, `auth.service.ts:54-81` | P3 |
| Logout chỉ đặt `token = null`; `Device` không bị xóa. FCM gửi theo `userId` mà không kiểm tra user còn phiên, còn ACTIVE hay không (khác với `sendToUser` của socket) nên người đã đăng xuất hoặc bị khóa vẫn nhận push | `auth.service.ts:85-95`, `events.gateway.ts:289-303` | P2 |
| Token thuộc hai người dùng: unique là `(userId, devToken)` nên cùng `devToken` nằm được ở nhiều user. Đổi tài khoản trên cùng thiết bị: bản ghi của tài khoản cũ vẫn còn, thông báo của tài khoản cũ hiện trên thiết bị đang dùng bởi người mới (lộ tiêu đề thông báo) | `schema.prisma:112`, `devices.service.ts` | P2 |
| Không timeout cho `fetch` tới FCM; mỗi thông báo tạo một request (và `sendToUser` tra DB một lần mỗi người nhận); GV đăng bài tạo N request đồng thời | `events.gateway.ts:226,307` | P3 |

Đề xuất: xóa device khi logout (theo `devToken` gửi lên); khi `set_devtoken` thì gỡ cùng `devToken` khỏi các user khác trong một transaction; parse `results[]` và xóa token chết; chuyển sang HTTP v1; kiểm tra phiên/ACTIVE trước khi gửi. Mọi thay đổi này đổi hợp đồng nên cần BE Lead xác nhận.

## 6. REVIEW-05: idempotency Socket.IO

Event client gửi lên server (`events.gateway.ts`):

| Event | Dòng | Ghi dữ liệu | Idempotency |
|---|---|---|---|
| `send` | 164 | Có: `conversationsService.setSendMessage` tạo `Message` (và cuộc hội thoại nếu chưa có), tạo `Notification`, đẩy realtime và FCM | Không có khóa idempotency, không có `clientMessageId`; handler không trả ack nên client không nhận `messageId` đã tạo |
| `deletemessage` | 180 | Có: đánh dấu `isDeleted` và xóa nội dung | Lặp lại vô hại về dữ liệu nhưng phát lại sự kiện `deletemessage` |
| `joinchat` | 137 | Không (join room) | Idempotent |
| `reconnecting`, `available`, `disconnect` | 196, 127, 132 | Không | |

Kịch bản: client gửi `send`, server đã commit transaction Serializable rồi mất kết nối trước khi client biết kết quả; client gửi lại và sinh tin nhắn thứ hai. `handleSend` bỏ kết quả trả về của `setSendMessage` (`events.gateway.ts:169-177`) nên không có ack nào. Cùng vấn đề với REST `set_send_message` (không có khóa idempotency, `conversations.controller.ts`). Không có outbox hay replay sự kiện bị bỏ lỡ (KNOWN_ISSUES "Event delivery").

Đề xuất: client sinh `clientMessageId`, server lưu trong `Message` với unique `(senderId, clientMessageId)` và trả ack `{messageId, createdAt}`; client chờ ack, gửi lại cùng id, server trả bản ghi cũ. Cần thay đổi schema (migration) và hợp đồng client nên chưa làm. Handler socket nhận `data: any` và không đi qua `ValidationPipe` toàn cục (SEC-21).

## 7. REVIEW-06: dọn dẹp media

| Điểm | Bằng chứng | Mức |
|---|---|---|
| Thumbnail: tạo thư mục tạm bằng `mkdtemp` trong `process.cwd()/temp_media`, xóa trong `finally` (`rm` đệ quy), lỗi được log đã làm sạch, ffmpeg có `timeout` 30 giây | `media.service.ts:258-306`. Thư mục `backend/temp_media` hiện rỗng (0 mục) | Tốt |
| Tiến trình bị kill, OOM hoặc restart khi đang xử lý: `finally` không chạy; không có quét lại thư mục `temp_media` khi khởi động và không có TTL | `media.service.ts:258-306` | P3 |
| `fetch` tới media server (upload, tải video) không có timeout hay `AbortSignal`; media server treo giữ request và buffer vô thời hạn | `media.service.ts:97,145,185` | P2 |
| Không có API xóa media: `delete_post` và `edit_post` thay video không xóa file trên media server; `add_post` lỗi giữa chừng để lại file mồ côi | `MediaService` không có hàm xóa; `posts.service.ts:137-174` | P2 (chính sách "Media lifecycle" đang chờ BE Lead) |
| Không kiểm tra loại file: ảnh avatar được bọc thành `video/mp4` giả; `uploadFile` truyền `mimetype` do client khai báo; chưa xác minh media server có giữ `Content-Type` này khi phát lại hay không (nguy cơ XSS ở origin API chỉ khi có) | `media.service.ts:86-110,129-160` | P3, chưa kiểm chứng |
| `main.ts` chỉ có `process.on('uncaughtExceptionMonitor')` (chỉ ghi log, không ngăn thoát); không có `unhandledRejection` handler tường minh (Node 15 trở lên mặc định ném); không gọi `app.enableShutdownHooks()` nên SIGTERM không chạy `onModuleDestroy` (ngắt Prisma) hay chờ request đang xử lý | `main.ts:10-22,28-45` | P3 |

## 8. REVIEW-01: credential trong lịch sử Git

Hiện trạng (kiểm tra bằng đếm dòng khớp mẫu, không in giá trị):

| Commit | Đường dẫn | Dòng fallback hard-code | Có trên |
|---|---|---|---|
| `7a19c54` (2026-12-17, "add be") | `be/src/posts/media.service.ts` | 2 dòng fallback của `MEDIA_API_KEY`/`MEDIA_API_SUBJECT` (không phải Cloudinary; giá trị chưa được đánh giá); 3 dòng Cloudinary đã bị thay bằng marker `***REMOVED***` | `origin/main`, `origin/Cong-fix-backend-realtime-stability-v2`, nhánh hiện tại |
| `d42b3de` (2026-12-17, "add be") | `be/src/posts/media.service.ts` | Fallback Cloudinary dạng giá trị thật (cloud name, key, secret) | **Chỉ `main` cục bộ** |
| `1d4c7df` | `backend/src/posts/media.service.ts` | Cùng loại, giá trị thật | **Chỉ `main` cục bộ** |
| `81fe2d9` | `backend/src/posts/media.service.ts` | Subagent báo 2 dòng; lead chưa tái lập bằng cùng chuỗi | chưa xác định |
| `475d033` và HEAD | `backend/src/posts/media.service.ts` | 0 | HEAD đã bỏ fallback; `.env.example` để trống |

Kết luận (lead đã tái lập bằng `git log -S` và `git branch --contains`, không in giá trị): giá trị Cloudinary thật có trong lịch sử của `main` cục bộ (lệch 32 commit so với `origin/main`) và **chưa thấy** trong các commit truy cập được từ `origin/main` hoặc nhánh `Cong-fix-backend-realtime-stability-v2` trên origin. Nếu `main` cục bộ bị push, credential sẽ lộ lên GitHub. `NOI-CODE.md` mục 9 ghi credential này từng nằm trong repo backend công khai khác (`beta`); repo đó không có trong máy này nên chưa kiểm tra được. Vì giá trị thật đã nằm trong lịch sử Git và có thể đã nằm trong repo khác, vẫn nên coi là đã lộ và rotate. Việc dọn lịch sử không thu hồi được bản sao đã clone hoặc fork. Quét tĩnh HEAD bằng mẫu credential chỉ thấy placeholder và dữ liệu mẫu trong tài liệu.

Quy trình đề xuất (do BE Lead thực hiện; tài liệu này không thực hiện bước nào):

1. Xoay (rotate) trước tiên: chủ tài khoản Cloudinary tạo lại cặp API key/secret mới, thu hồi cặp cũ, rà soát nhật ký sử dụng và dung lượng bất thường. Chỉ đưa giá trị mới vào kho bí mật của môi trường chạy hoặc `.env` cục bộ (đã được `.gitignore`).
2. Xác định phạm vi lộ: repo công khai hay riêng tư, số fork/clone, CI cache. Nếu công khai thì bước 1 là biện pháp duy nhất có hiệu lực.
3. Dọn lịch sử (tùy chọn, cần BE Lead phê duyệt): trên một bản clone `--mirror` mới, dùng `git filter-repo --replace-text` (tệp biểu thức đặt ngoài repo, không commit) hoặc BFG để thay các giá trị trong mọi commit và đường dẫn `be/` lẫn `backend/`; kiểm tra bằng quét lại; force-push toàn bộ nhánh và tag; mọi thành viên clone lại; PR đang mở phải tạo lại; yêu cầu GitHub gỡ bản cache theo SHA nếu cần. Việc này viết lại SHA nên phải phối hợp cả nhóm.
4. Quản lý biến môi trường: giữ `.env.example` toàn placeholder; không đặt giá trị mặc định cho secret trong source (cả `search.module.ts`, SEC-23); kiểm tra cấu hình bắt buộc khi khởi động (thất bại nhanh khi `USE_CLOUDINARY=true` mà thiếu biến); tách credential theo môi trường, quyền tối thiểu (upload preset giới hạn thư mục); không log giá trị.
5. Phòng ngừa tái diễn: bật GitHub secret scanning và push protection; thêm `gitleaks` ở pre-commit và CI.

## 9. Việc chưa kiểm chứng được

- Mọi hành vi phụ thuộc PostgreSQL thật (transaction, isolation, `equals` trên mảng, các mã lỗi Prisma): test dùng Prisma mock.
- Media server thật (đường dẫn GET khả dụng, `Content-Type` khi phát lại), Elasticsearch thật, FCM thật (endpoint legacy còn hoạt động hay không).
- SEC-05, SEC-06 là kết luận từ đọc code và luồng, chưa chạy end-to-end.
- Không thử tải file multipart lớn (SEC-08) để tránh OOM máy.
- Baseline: lead ghi 37 suites, 402 PASS, 2 skipped; tài liệu bàn giao ghi 38 suites/414. Lệch chưa được giải thích, ghi nhận để đối chiếu.

## 10. Quyết định cần BE Lead xác nhận

1. Hợp đồng mới: `/users*` chỉ admin theo `ADMIN_PHONES`; `/delete_post` cho chủ bài hoặc admin; `TokenGuard` nhận Bearer. Cần cập nhật FE (đã có `VITE_ADMIN_PHONES`) và vận hành đặt `ADMIN_PHONES`.
2. Cách phân biệt admin dài hạn (danh sách số điện thoại hay cột role mới) và có áp dụng cho các tham số `user_id` (SEC-04) hay không.
3. SEC-05, SEC-06: cách gửi mã xác thực và có bỏ `verifyCode` khỏi response hay không.
4. SEC-09, SEC-10: ai được ghi điểm và chấm lại.
5. SEC-07: kế hoạch băm mật khẩu (scrypt hoặc bcrypt, nâng cấp khi đăng nhập).
6. SEC-08: giới hạn dung lượng upload.
7. SEC-22: phê duyệt rotate credential và viết lại lịch sử Git.
8. Chính sách media công khai (SEC-11) và vòng đời media (SEC-17).

# BE2 – Notification & Realtime Integration Tests

## C2 – Realtime sau BE2-015, BE2-019, Reconnect, A1 và A2

| Đợt | Kết quả | Môi trường |
|---|---|---|
| BE2-015 RT-01 đến RT-12 | 12/12 PASS | Socket.IO thực tế, bổ sung mock lỗi truy vấn và disconnect trong lifecycle |
| BE2-019 | 18/18 PASS | Tích hợp browser/realtime trước A1/A2 |
| Reconnect RC-01 đến RC-12 | 12/12 PASS | Chrome, mất kết nối thực tế, thay đổi khi offline rồi kết nối lại |
| A1 | Backend 399 PASS, 2 skipped; FE 20 PASS | Unit/regression |
| A2 | Backend 414 PASS, 2 skipped; FE 68 PASS trên 9 file | Unit/regression, mock/fixture |
| E2E realtime sau A1/A2 | NOT TESTED | Chưa chạy lại trên browser và backend thật |
| FCM trên thiết bị | NOT TESTED | Chưa xác nhận |

### Lifecycle và kiểm tra kết nối

Socket client truyền token qua auth.token. Chỉ xem kết nối thành công sau event authenticated từ Backend. Frontend chuyển thành connected nội bộ; riêng transport connect chưa đủ. Công cụ verified-client.cjs phục vụ kiểm tra này; sử dụng token runtime từ môi trường và không ghi ra log. Không gửi joinchat giả để giữ kết nối. Server giữ heartbeat Socket.IO, kiểm tra account/token và quyền phòng chat, cleanup từng socket khi disconnect, bảo toàn các socket khác cùng tài khoản.

Kịch bản BE2-015 đã nghiệm thu bao gồm xác thực, kết nối qua mốc 200 giây, tin nhắn/thông báo sau mốc này, nhiều socket, reconnect, cleanup, token/phòng không hợp lệ và hai lỗi lifecycle khi Prisma đang chờ hoặc reject. Khi chạy lại, ghi socket ID, PID, thời gian, số lần disconnect/reconnect, lý do và thời điểm event. Chỉ báo duy trì liên tục khi socket không disconnect kể cả có auto-reconnect.

### Đồng bộ dữ liệu

- post_updated đồng bộ số Like/Comment, REST xác định isLiked theo tài khoản. Cache và các request đang chờ phải được kiểm tra theo phiên.
- Reconnect đã xác thực kích hoạt REST resync, phân biệt lần đầu và lần kết nối lại, gộp fetch cùng post, giữ các trang bình luận đã tải và draft, lọc SystemBot hiện có.
- Chat cập nhật hội thoại, tin nhắn cuối, tin nhắn mới/xóa ở cuộc đang mở, giữ nội dung đang nhập. Notification cập nhật danh sách và unread, giữ thiết lập ON/OFF.
- Kịch bản RC-01 đến RC-12 bao phủ Like, Unlike, bình luận, pagination/draft, gửi/xóa tin nhắn, unread, reconnect nhiều lần/nhiều tab, đổi phiên, request lúc khởi tạo và realtime sau reconnect.
- A1 bổ sung kiểm tra quyền giữa REST và socket cho các luồng đã xác nhận. A2 kiểm thử ghi thất bại và đảm bảo không phát event thành công trước khi ghi dữ liệu thành công. Notification fan-out chỉ emit cho lần ghi thành công; từng người nhận có thể thất bại riêng.

Kết quả Chrome này thuộc các đợt trước A1/A2. Các regression sau A2 là kiểm thử tự động, không phải bằng chứng E2E mới. Khi chạy lại dùng hai tài khoản demo, cô lập network ở client, giữ toàn bộ log tại local và đối chiếu REST với UI. Xem KNOWN_ISSUES.md về quyền legacy, outbox và kiểm thử PostgreSQL thật chưa hoàn thành.


## 1. Thông tin kiểm thử

- **Dự án:** AI Motion Learning – Skill Assessment
- **Người thực hiện:** Đào Trọng Công
- **Vai trò:** BE/AI Integration & Technical Support (BE2)
- **Ngày cập nhật:** 14/12/2026
- **Môi trường:** Local Development
- **Phương pháp:** Manual API Testing, Database Verification và Socket.IO Client Testing
- **Backend commit của đợt kiểm thử API ban đầu:** 760a911
- **Backend main sau tích hợp:** 97f0aa2
- **Frontend main sau tích hợp:** 7ca6a54
- **Phương pháp bổ sung:** kiểm thử giao diện, Jest, Vitest và E2E local

## 2. Mục tiêu kiểm thử

- Xác minh khả năng hoạt động của Notification API.
- Kiểm tra cơ chế đăng ký và lưu trữ Device Token.
- Kiểm tra chức năng bật/tắt thông báo.
- Xác minh khả năng kết nối Socket.IO.
- Kiểm tra khả năng nhận thông báo Realtime.
- Kiểm tra API gửi tin nhắn và lấy lịch sử cuộc hội thoại.
- Rà soát khả năng tích hợp Firebase FCM và RTDB.
- Ghi nhận các vấn đề kỹ thuật cần phối hợp xử lý.

## 3. Môi trường và công cụ kiểm thử

| Thành phần | Công nghệ |
|---|---|
| Backend | NestJS |
| Database | PostgreSQL 17 |
| ORM | Prisma |
| Realtime Server | Socket.IO 4.8.3 |
| Socket.IO Client | socket.io-client 4.8.3 |
| Runtime | Node.js |
| API Testing | PowerShell Invoke-RestMethod |
| Database Testing | PostgreSQL psql |
| Container | Docker Desktop |

### Địa chỉ dịch vụ

| Dịch vụ | Địa chỉ |
|---|---|
| Backend REST API | http://localhost:3000/it4788 |
| Socket.IO | http://localhost:3000 |
| PostgreSQL | localhost:5432 |
| Frontend | http://localhost:5173 |

## 4. Kiểm thử Notification API

### 4.1. Danh sách API

| Endpoint | Method | Chức năng |
|---|---|---|
| /get_notification | POST | Lấy danh sách thông báo |
| /set_read_notification | POST | Đánh dấu thông báo đã đọc |

Các API sử dụng token trong request body và được bảo vệ bằng TokenGuard.

### 4.2. Danh sách test case

| ID | Nội dung | Kết quả mong đợi | Kết quả thực tế | Status |
|---|---|---|---|---|
| NOTI-01 | Lấy danh sách thông báo | Trả về thông báo của học viên | Code 1000, nhận đúng thông báo | PASS |
| NOTI-02 | Kiểm tra badge | Trả về số thông báo chưa đọc | Badge bằng 1 trước khi đọc | PASS |
| NOTI-03 | Đánh dấu đã đọc | Cập nhật trạng thái và badge | Read = 1, badge = 0 | PASS |
| NOTI-04 | Đánh dấu thông báo của người khác | Từ chối yêu cầu | Code 9994, Notification not found | PASS |
| NOTI-05 | Token không hợp lệ | Từ chối xác thực | Code 9998, Token is invalid | PASS |
| NOTI-06 | Tham số phân trang không hợp lệ | Từ chối dữ liệu đầu vào | Code 1004 | PASS |

### 4.3. Kiểm tra dữ liệu PostgreSQL

Đã kiểm tra trực tiếp bảng notifications.

Các loại thông báo được ghi nhận:

- like: Thông báo thích bài viết.
- course_accept: Thông báo chấp nhận học viên vào lớp.
- requestedFriend: Thông báo yêu cầu tham gia khóa học.
- new_post: Thông báo giảng viên có bài đăng mới.

Sau khi gọi set_read_notification:

- Trường read trong API chuyển từ 0 sang 1.
- Badge giảm từ 1 xuống 0.
- Trường is_read trong PostgreSQL chuyển từ false sang true.

Khi học viên thực hiện yêu cầu đánh dấu thông báo thuộc tài khoản giảng viên, Backend từ chối và dữ liệu của giảng viên không bị thay đổi.

### 4.4. Validation

| Dữ liệu kiểm thử | Kết quả |
|---|---|
| index = -1 | Code 1004 |
| count = 0 | Code 1004 |
| index = abc | Code 1004 |

**Kết luận: Notification API đạt 6/6 test case PASS.**

## 5. Kiểm thử Device Token API

### 5.1. Endpoint

POST /it4788/set_devtoken

Các trường đầu vào:

| Field | Kiểu dữ liệu | Mô tả |
|---|---|---|
| token | string | Token xác thực |
| devtype | number | Loại thiết bị |
| devtoken | string | Device Token |

### 5.2. Danh sách test case

| ID | Nội dung | Kết quả mong đợi | Kết quả thực tế | Status |
|---|---|---|---|---|
| DEV-01 | Đăng ký Device Token | Lưu token vào database | Code 1000, tạo một bản ghi | PASS |
| DEV-02 | Đăng ký lại cùng Device Token | Không tạo dữ liệu trùng | Số bản ghi vẫn bằng 1 | PASS |
| DEV-03 | Device Token rỗng | Từ chối yêu cầu | Code 1004 | PASS |

### 5.3. Kiểm tra database

Bảng devices có các trường:

- id
- user_id
- devtype
- dev_token

Database sử dụng unique constraint trên cặp user_id và dev_token để tránh bản ghi trùng lặp.

**Kết luận: Device Token API đạt 3/3 test case PASS.**

Lưu ý: Việc đăng ký thành công Device Token giả lập không đồng nghĩa Firebase Cloud Messaging đã hoạt động. Chưa thực hiện gửi thông báo qua FCM đến thiết bị thực tế.

## 6. Kiểm thử Push Settings

### 6.1. Danh sách API

| Endpoint | Method | Chức năng |
|---|---|---|
| /get_push_settings | POST | Lấy cài đặt thông báo |
| /set_push_settings | POST | Cập nhật cài đặt thông báo |

### 6.2. Các trường cấu hình

- likeComment
- fromFriends
- requestedFriend
- suggestedFriend
- birthday
- video
- report
- soundOn
- notificationOn
- vibrantOn
- ledOn

Giá trị cấu hình hợp lệ là chuỗi 0 hoặc 1.

### 6.3. Danh sách test case

| ID | Nội dung | Kết quả thực tế | Status |
|---|---|---|---|
| PUSH-01 | Lấy cài đặt thông báo | Code 1000, trả về đầy đủ các trường | PASS |
| PUSH-02 | Tắt notificationOn | API trả giá trị 0, database cập nhật đúng | PASS |
| PUSH-03 | Bật notificationOn | API trả giá trị 1, database cập nhật đúng | PASS |
| PUSH-04 | Giá trị notificationOn = 2 | Code 1004 | PASS |
| PUSH-05 | Giữ nguyên các cấu hình khác khi cập nhật | likeComment và video không bị thay đổi | PASS |

### 6.4. Kiểm tra việc áp dụng cài đặt

Đã rà soát các vị trí sử dụng Push Settings trong:

- conversations.service.ts
- courses.service.ts
- posts.service.ts

Source code có kiểm tra notificationOn và các cấu hình tương ứng trước khi tạo một số loại thông báo.

Đã kiểm tra việc cập nhật cài đặt trong PostgreSQL và quan sát thông báo new_post được tạo trong quá trình kiểm thử.

Đợt kiểm thử E2E-10 bổ sung xác nhận luồng ON → OFF → RE-ON đối với thông báo tin nhắn: khi tắt, tin nhắn vẫn được gửi nhưng không tạo thông báo tương ứng; khi bật lại, thông báo xuất hiện trở lại. Việc lưu cài đặt sau F5 và áp dụng mọi loại thông báo vẫn cần xác nhận đầy đủ.

**Kết luận:** API đọc, cập nhật và validation Push Settings hoạt động trong các trường hợp đã kiểm thử. Việc áp dụng cài đặt cho toàn bộ loại thông báo cần được kiểm thử bổ sung.

## 7. Kiểm thử Socket.IO và Realtime

### 7.1. Kiểm tra thư viện

Backend đã sử dụng:

- @nestjs/platform-socket.io
- @nestjs/websockets
- socket.io

Phiên bản Socket.IO được kiểm tra là 4.8.3.

### 7.2. Các sự kiện đã rà soát

| Event | Mục đích |
|---|---|
| available | Xử lý trạng thái sẵn sàng |
| disconnect | Xử lý ngắt kết nối |
| joinchat | Tham gia phiên chat |
| send | Gửi tin nhắn |
| deletemessage | Xóa tin nhắn |
| reconnecting | Xử lý kết nối lại |
| push_notification | Nhận thông báo Realtime |

Việc liệt kê các event trên dựa vào quá trình rà soát source code, không đồng nghĩa tất cả event đã được kiểm thử thực tế.

### 7.3. Chương trình kiểm thử

Đã xây dựng chương trình Node.js độc lập sử dụng socket.io-client.

Chương trình được sử dụng để:

- Kiểm tra kết nối Socket.IO.
- Kiểm tra transport WebSocket.
- Theo dõi sự kiện push_notification.
- Hiển thị thời điểm và nội dung thông báo nhận được.

Chương trình kiểm thử được triển khai bên ngoài repository gốc để không làm thay đổi dependencies của Backend hoặc Frontend.

### 7.4. Danh sách test case Socket.IO độc lập (đợt đầu)

| ID | Nội dung | Kết quả thực tế | Status |
|---|---|---|---|
| RT-01 | Kiểm tra Socket.IO endpoint | Engine.IO handshake thành công | PASS |
| RT-02 | Kết nối Socket.IO Client | Nhận Socket ID | PASS |
| RT-03 | Kiểm tra WebSocket transport | Transport = websocket | PASS |
| RT-04 | Nhận thông báo Realtime | Nhận push_notification khi GV đăng bài | PASS |
| RT-05 | Kiểm tra notification payload | Nhận type, object_id, title và notificationId | PASS |

### 7.5. Kết quả thực nghiệm

Socket.IO Client ghi nhận:

    [PASS] Socket.IO connected
    Waiting for push_notification...
    [RECEIVED] push_notification

Payload thông báo nhận được có các trường:

- type
- object_id
- title
- notificationId
- created
- avatar
- group
- read

Loại thông báo được kiểm thử thành công là new_post.

**Kết luận:** Backend có khả năng gửi thông báo Realtime đến Socket.IO Client đang kết nối.

Các kết quả trên thuộc đợt kiểm thử client độc lập. Đợt tích hợp Frontend tiếp theo được trình bày tại mục 14, không thay thế các mã RT-01 đến RT-05 lịch sử.

## 8. Kiểm thử Chat REST API

### 8.1. Danh sách API đã rà soát

| Endpoint | Chức năng | Trạng thái |
|---|---|---|
| /get_list_conversation | Lấy danh sách cuộc hội thoại | Đã kiểm thử tích hợp giao diện; chưa kiểm thử độc lập đầy đủ |
| /get_conversation | Lấy nội dung cuộc hội thoại | PASS |
| /set_send_message | Gửi tin nhắn | PASS |
| /set_read_message | Đánh dấu tin nhắn đã đọc | Chưa kiểm thử |
| /delete_message | Xóa tin nhắn | Đã kiểm thử đồng bộ giao diện; chưa kiểm thử độc lập đầy đủ |
| /delete_conversation | Xóa cuộc hội thoại | Chưa kiểm thử |

### 8.2. Dữ liệu kiểm thử

- Người gửi: HocVienDemo.
- Người nhận: GiangVienDemo.
- Nội dung: BE2 TEST - Hello from HocVienDemo.

### 8.3. Danh sách test case

| ID | Nội dung | Kết quả thực tế | Status |
|---|---|---|---|
| CHAT-01 | Gửi tin nhắn qua REST API | Code 1000, trả messageId và conversationId | PASS |
| CHAT-02 | Tạo cuộc hội thoại | Số bản ghi conversations tăng từ 0 lên 1 | PASS |
| CHAT-03 | Lưu tin nhắn | Số bản ghi messages tăng từ 0 lên 1 | PASS |
| CHAT-04 | Lấy lịch sử cuộc hội thoại | API trả đúng nội dung và thông tin người gửi | PASS |

### 8.4. Giới hạn kiểm thử Chat

Đã xác minh luồng gửi và lưu tin nhắn thông qua REST API.

Đã bổ sung kiểm thử gửi/nhận tin nhắn, đồng bộ xóa tin nhắn, danh sách hội thoại và reconnect trên Frontend. Còn cần xác minh đầy đủ trạng thái đã đọc, xóa cuộc hội thoại, phân quyền Backend, chặn người dùng và đồng bộ sự kiện bị bỏ lỡ khi offline.

Các nội dung trên cần được phối hợp kiểm thử với Dương và Nhân.

## 9. Rà soát Firebase

| Thành phần | Trạng thái hiện tại |
|---|---|
| Firebase Cloud Messaging | Backend 0e696a4 bổ sung cơ chế gửi FCM; chưa xác minh gửi/nhận thực tế |
| Firebase Realtime Database | Chưa thấy tích hợp |
| firebase-admin | Không xuất hiện trong dependencies trực tiếp đã kiểm tra |
| Device Token API | Đã triển khai và kiểm thử |
| Socket.IO | Đã triển khai và kiểm thử kết nối |
| PostgreSQL | Đã lưu trữ Notification và Chat |

Hiện tại, Backend sử dụng PostgreSQL để lưu dữ liệu và Socket.IO để truyền thông báo Realtime.

Backend đã có mã gửi FCM tùy cấu hình, sử dụng endpoint legacy. Cần rà soát khả năng tương thích và thống nhất phương thức FCM HTTP v1/Admin SDK trước khi kiểm thử trên thiết bị. Chưa xác nhận gửi thông báo khi người dùng offline; không xem Socket.IO là bằng chứng FCM hoạt động.

Cần thống nhất với BE Integration Lead về yêu cầu sử dụng Firebase FCM và RTDB trước khi bổ sung thư viện, cấu hình hoặc thay đổi kiến trúc.

## 10. Các vấn đề kỹ thuật cần phối hợp

| Mã vấn đề | Nội dung | Trạng thái |
|---|---|---|
| BE2-004 | Xác thực Socket.IO | PARTIALLY VERIFIED – token đã được tích hợp; thu hồi phiên dài hạn chưa xác minh |
| BE2-005 | Firebase FCM | PARTIALLY VERIFIED – có mã gửi, chưa kiểm thử thiết bị thực tế |
| BE2-006 | Quản lý nhiều kết nối Socket.IO | PARTIALLY VERIFIED – nhiều tab đã kiểm thử, nhiều thiết bị chưa đầy đủ |
| BE2-007 | Quyền tham gia phòng chat | NEED VERIFICATION – đã rà soát kiểm tra thành viên |
| BE2-008 | Áp dụng Push Settings | PARTIALLY VERIFIED – ON/OFF tin nhắn đã kiểm thử |
| BE2-010 | Notification Payload | PARTIALLY VERIFIED – sự kiện kích hoạt tải lại REST |
| BE2-011 | Phân quyền cuộc hội thoại | NEED VERIFICATION |
| BE2-012 | Trạng thái chặn người dùng | NEED VERIFICATION |
| BE2-013 | Message Payload | PARTIALLY VERIFIED – sự kiện kích hoạt tải lại REST |
| BE2-015 | Timeout 200 giây | RESOLVED |
| BE2-016 | Chuẩn hóa lastmessage | RESOLVED |
| BE2-017 | Notification lỗi 1009 | RESOLVED |

BE2 đã phối hợp với Dương và Nhân để tích hợp Socket.IO trên Frontend và sửa lỗi trong phạm vi đã thống nhất.

Chi tiết xem tại [KNOWN_ISSUES.md](./KNOWN_ISSUES.md).

## 11. Tổng hợp kết quả kiểm thử thủ công ban đầu

| Nhóm kiểm thử | PASS | Tổng số test đã thực hiện |
|---|---:|---:|
| Notification API | 6 | 6 |
| Device Token API | 3 | 3 |
| Push Settings API | 5 | 5 |
| Socket.IO và Realtime Notification | 5 | 5 |
| Chat REST API | 4 | 4 |
| Tổng cộng | 23 | 23 |

Các test case trên được nhóm lại từ kết quả kiểm thử thủ công đã thực hiện.

Kết quả 23/23 chỉ phản ánh các trường hợp được liệt kê trong tài liệu này, không đồng nghĩa toàn bộ hệ thống Notification, Chat và Realtime đã hoàn thiện.

## 12. Công việc bàn giao

### Dương – Backend

- Xác nhận phạm vi xử lý các vấn đề kỹ thuật.
- Thống nhất cơ chế xác thực và phân quyền.
- Thống nhất API contract giữa REST và Socket.IO.
- Xác nhận yêu cầu tích hợp Firebase.

### Nhân – Frontend Chat và Notification

- Sử dụng các API Notification và Push Settings hiện có.
- Đã phối hợp kiểm thử nhận thông báo Realtime.
- Đã tích hợp và kiểm thử gửi/nhận tin nhắn trên Frontend.
- Kiểm tra đồng bộ trạng thái đã đọc và số lượng thông báo.
- Thống nhất cách xử lý thông báo khi người dùng offline.

### Công – BE2

- Bàn giao tài liệu kiểm thử.
- Chương trình Socket.IO Client độc lập vẫn là dữ liệu local; bốn file mã nguồn chưa được đưa vào commit tài liệu hiện tại.
- Hỗ trợ tích hợp và xử lý các lỗi phát sinh.
- Thực hiện các công việc Backend được thống nhất với Dương.

## 13. Kết luận

Notification API, Device Token API, Push Settings API, Socket.IO Connection, Realtime Notification và Chat REST API đã hoạt động thành công trong phạm vi kiểm thử local.

Backend đã được xác minh có khả năng lưu trữ thông báo, quản lý trạng thái đã đọc, đăng ký Device Token và truyền thông báo Realtime đến client đang kết nối.

Chat và Notification Realtime trên Frontend đã được tích hợp, kiểm thử và hợp nhất vào main. Firebase FCM/RTDB, thu hồi phiên dài hạn, phân quyền và đồng bộ dữ liệu bị bỏ lỡ vẫn cần xác minh.

BE2 đã thực hiện kiểm thử, tích hợp source code, sửa lỗi và tài liệu hóa kết quả. Chi tiết đợt kiểm thử mới xem mục 14–17.

## 14. Kiểm thử CONG-03 trên giao diện Frontend

### 14.1. Thiết kế tích hợp

- Socket.IO Client 4.8.3 kết nối bằng token của phiên đăng nhập.
- Realtime Manager quản lý kết nối theo session: đăng nhập, đăng xuất, đổi tài khoản hoặc token.
- Các sự kiện `onmessage`, `deletemessage`, `push_notification` kích hoạt cập nhật dữ liệu REST; không thay thế API REST hiện có.
- Hỗ trợ nhiều tab và reconnect khi mất kết nối mạng thông thường.
- Không bắt buộc tham gia phòng chat để duy trì nhận thông báo toàn ứng dụng.

### 14.2. Kịch bản kiểm thử

Các mã CONG-03/RT dưới đây là bộ kiểm thử giao diện mới, tách biệt với năm test Socket.IO độc lập ở mục 7.4.

| ID | Nội dung | Kết quả ghi nhận | Trạng thái |
|---|---|---|---|
| CONG-03/RT-01 | Giảng viên gửi tin nhắn | Tin nhắn hiển thị phía học viên | PASS có điều kiện |
| CONG-03/RT-02 | Học viên phản hồi | Tin nhắn hiển thị phía giảng viên | PASS có điều kiện |
| CONG-03/RT-03 | Đồng bộ xóa tin nhắn | Tin nhắn đã xóa không còn hiển thị phía đối diện | PASS có điều kiện |
| CONG-03/RT-04 | Cập nhật danh sách hội thoại | Nội dung và thời gian tin cuối hiển thị đúng sau sửa BE2-016 | PASS |
| CONG-03/RT-05 | Notification Realtime | Thông báo mới xuất hiện sau sửa BE2-017 | PASS có điều kiện |
| CONG-03/RT-06 | Nhiều tab cùng tài khoản | Hai tab nhận sự kiện; đóng một tab, tab còn lại vẫn nhận | PASS có điều kiện |
| CONG-03/RT-07 | Đăng xuất và đăng nhập lại | Log Backend xác nhận ngắt/kết nối lại; nhận sự kiện sau đăng nhập cần đối chiếu thêm | PARTIALLY VERIFIED |
| CONG-03/RT-08 | Offline và reconnect | Có log ngắt/kết nối lại và nhận thông báo mới | PASS có điều kiện |
| CONG-03/RT-09 | Duy trì kết nối trên 300 giây | Hai kết nối duy trì hơn 6 phút; nhận thông báo TEST 09 | PASS trong kịch bản |

PASS có điều kiện: ảnh giao diện và log phù hợp với kết quả mong đợi, nhưng cần xác nhận không có thao tác F5 thủ công ở các bước Realtime. Không coi việc thực hiện đủ 9 kịch bản là bằng chứng tất cả tiêu chí đã PASS độc lập.

### 14.3. Các lỗi đã khắc phục

| ID | Nguyên nhân | Thay đổi | Kết quả |
|---|---|---|---|
| BE2-015 | Gateway tự ngắt kết nối sau 200 giây nếu chưa joinchat | Xóa bộ đếm và dọn dẹp timeout liên quan; giữ xác thực và kiểm tra quyền hội thoại | Build và RT-09 thành công |
| BE2-016 | Frontend thiếu alias `lastmessage` | Bổ sung chuẩn hóa trường tin nhắn cuối | RT-04 và test chuẩn hóa thành công |
| BE2-017 | Frontend gửi userId trong yêu cầu lấy thông báo của chính mình, dẫn tới code 1009 | Bỏ userId khỏi yêu cầu mặc định, giữ token xác thực | Trang thông báo hoạt động và test hồi quy đạt |

## 15. Kiểm thử tự động và tích hợp main

| Bộ kiểm thử | Kết quả | Ghi chú |
|---|---|---|
| Backend Jest | 30/30 suites; 311 PASS, 2 skipped | `npm test -- --runInBand` |
| Frontend Vitest | 12/12 files; 84 PASS | `npm test -- --maxWorkers=1` |
| TypeScript | PASS | `npm run typecheck` |
| Backend build | PASS | `npm run build` |

Tổng cộng 395 test tự động PASS, không có test failed, 2 skipped. Đây là kết quả các lần chạy trước merge cuối cùng; không cộng với bộ kiểm thử thủ công. Một số test Backend ghi log exception đã được catch trong nhánh notification/search, do đó chưa chứng minh các nhánh đó được kiểm thử đầy đủ.

- Backend chính thức: `shirosama1111/beta`, main `97f0aa2`.
- Frontend: commit tích hợp `251bc24`, bản sửa `6df2532`, merge đồng bộ `27a36fa`, main sau PR #5 `7ca6a54`.
- PR #6 hợp nhất bản patch BE2-015 vào tài liệu repository chung; sau khi được cấp quyền, commit Backend `97f0aa2` đã được push trực tiếp vào repository beta.
- Kiểm thử Frontend sau đồng bộ main trước PR #5: 84/84 PASS.

## 16. Kiểm thử E2E liên quan Realtime sau tích hợp

| ID | Nội dung | Kết quả |
|---|---|---|
| E2E-03 | Duyệt học viên và thông báo | PASS theo xác nhận của người kiểm thử |
| E2E-09 | Tạo hội thoại mới, Chat và Notification | Cơ bản đạt; cần đối chiếu đầy đủ tiêu chí không F5 |
| E2E-10 | ON/OFF/RE-ON thông báo tin nhắn | PASS trong luồng bật/tắt; lưu cài đặt sau F5 chưa xác nhận |
| E2E-12 | Offline, reconnect, đăng xuất và đăng nhập lại | PASS theo xác nhận của người kiểm thử |

## 17. Giới hạn và công việc tiếp theo

- Xác minh FCM thực tế và thống nhất phạm vi RTDB; không đưa server key hoặc token lên repository.
- Kiểm thử thu hồi phiên kết nối dài hạn, phân quyền và trạng thái chặn người dùng trong môi trường được phép.
- Kiểm thử đồng bộ dữ liệu bị bỏ lỡ trong thời gian mất mạng; reconnect hiện không chứng minh khả năng phục hồi toàn bộ sự kiện.
- Kiểm tra nhiều thiết bị, phân trang, trạng thái đã đọc và áp dụng Push Settings cho từng loại thông báo.
- Ghi nhận giới hạn bằng chứng của các kịch bản thủ công khi bàn giao; không coi kết quả local là chứng nhận production.

Xem tổng hợp tại [TEST_REPORT.md](./TEST_REPORT.md) và [KNOWN_ISSUES.md](./KNOWN_ISSUES.md).

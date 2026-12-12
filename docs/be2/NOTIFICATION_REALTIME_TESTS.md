# BE2 – Notification & Realtime Integration Tests

## 1. Thông tin kiểm thử

- **Dự án:** AI Motion Learning – Skill Assessment
- **Người thực hiện:** Đào Trọng Công
- **Vai trò:** BE/AI Integration & Technical Support (BE2)
- **Ngày cập nhật:** 13/12/2026
- **Môi trường:** Local Development
- **Phương pháp:** Manual API Testing, Database Verification và Socket.IO Client Testing
- **Backend commit tại thời điểm kiểm thử:** 760a911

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

Tuy nhiên, chưa đủ bằng chứng để xác nhận tất cả loại thông báo đều tuân thủ đầy đủ từng cấu hình bật/tắt.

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

### 7.4. Danh sách test case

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

Chưa xác minh đầy đủ khả năng xác thực Socket.IO, quản lý nhiều tab, kết nối lại và hoạt động Realtime trên giao diện Frontend của Nhân.

## 8. Kiểm thử Chat REST API

### 8.1. Danh sách API đã rà soát

| Endpoint | Chức năng | Trạng thái |
|---|---|---|
| /get_list_conversation | Lấy danh sách cuộc hội thoại | Chưa kiểm thử độc lập |
| /get_conversation | Lấy nội dung cuộc hội thoại | PASS |
| /set_send_message | Gửi tin nhắn | PASS |
| /set_read_message | Đánh dấu tin nhắn đã đọc | Chưa kiểm thử |
| /delete_message | Xóa tin nhắn | Chưa kiểm thử |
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

Chưa xác minh toàn bộ luồng:

- Gửi và nhận tin nhắn Realtime trên Frontend.
- Trạng thái đã đọc tin nhắn.
- Xóa tin nhắn và cuộc hội thoại.
- Khôi phục kết nối.
- Phân quyền cuộc hội thoại.
- Xử lý trạng thái chặn người dùng.

Các nội dung trên cần được phối hợp kiểm thử với Dương và Nhân.

## 9. Rà soát Firebase

| Thành phần | Trạng thái hiện tại |
|---|---|
| Firebase Cloud Messaging | Chưa thấy tích hợp trong source code đã rà soát |
| Firebase Realtime Database | Chưa thấy tích hợp |
| firebase-admin | Không xuất hiện trong dependencies trực tiếp đã kiểm tra |
| Device Token API | Đã triển khai và kiểm thử |
| Socket.IO | Đã triển khai và kiểm thử kết nối |
| PostgreSQL | Đã lưu trữ Notification và Chat |

Hiện tại, Backend sử dụng PostgreSQL để lưu dữ liệu và Socket.IO để truyền thông báo Realtime.

Chưa xác nhận cơ chế gửi thông báo đến thiết bị khi người dùng offline.

Cần thống nhất với BE Integration Lead về yêu cầu sử dụng Firebase FCM và RTDB trước khi bổ sung thư viện, cấu hình hoặc thay đổi kiến trúc.

## 10. Các vấn đề kỹ thuật cần phối hợp

| Mã vấn đề | Nội dung | Trạng thái |
|---|---|---|
| BE2-004 | Xác thực Socket.IO chưa đầy đủ | Chờ xác nhận |
| BE2-005 | Chưa thấy cơ chế Firebase FCM | Chờ thống nhất |
| BE2-006 | Quản lý nhiều kết nối Socket.IO | Cần kiểm tra thêm |
| BE2-007 | Kiểm tra quyền tham gia phòng chat | Cần xác minh |
| BE2-008 | Áp dụng Push Settings cho toàn bộ thông báo | Đã kiểm tra một phần |
| BE2-010 | Notification Payload chưa đồng nhất | Cần phối hợp |
| BE2-011 | Phân quyền cuộc hội thoại | Cần xác minh |
| BE2-012 | Kiểm tra trạng thái chặn người dùng | Cần xác minh |
| BE2-013 | Message Payload chưa đồng nhất | Cần phối hợp |

Các vấn đề trên chủ yếu được phát hiện qua rà soát source code. Chưa thực hiện sửa đổi logic Backend trong giai đoạn này.

Chi tiết xem tại [KNOWN_ISSUES.md](./KNOWN_ISSUES.md).

## 11. Tổng hợp kết quả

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
- Phối hợp kiểm thử nhận thông báo Realtime.
- Phối hợp kiểm thử gửi và nhận tin nhắn trên Frontend.
- Kiểm tra đồng bộ trạng thái đã đọc và số lượng thông báo.
- Thống nhất cách xử lý thông báo khi người dùng offline.

### Công – BE2

- Bàn giao tài liệu kiểm thử.
- Bàn giao chương trình Socket.IO Client sau khi rà soát.
- Hỗ trợ tích hợp và xử lý các lỗi phát sinh.
- Thực hiện các công việc Backend được thống nhất với Dương.

## 13. Kết luận

Notification API, Device Token API, Push Settings API, Socket.IO Connection, Realtime Notification và Chat REST API đã hoạt động thành công trong phạm vi kiểm thử local.

Backend đã được xác minh có khả năng lưu trữ thông báo, quản lý trạng thái đã đọc, đăng ký Device Token và truyền thông báo Realtime đến client đang kết nối.

Các chức năng Chat Realtime hoàn chỉnh, Firebase FCM, Firebase RTDB và một số vấn đề phân quyền vẫn cần được xác minh và thống nhất trước khi triển khai tiếp.

Trong giai đoạn này, BE2 đã thực hiện kiểm thử, rà soát kỹ thuật, xác minh database và chuẩn bị tài liệu bàn giao mà không thay đổi logic source code gốc của nhóm.
# BE2 – Socket.IO Realtime Test Client

## 1. Thông tin

- **Người thực hiện:** Đào Trọng Công
- **Vai trò:** BE/AI Integration & Technical Support (BE2)
- **Dự án:** AI Motion Learning – Skill Assessment

## 2. Mục đích

Chương trình kiểm thử Socket.IO độc lập, được xây dựng để xác minh khả năng kết nối và nhận thông báo Realtime từ Backend trên môi trường local.

Chương trình không thay đổi logic hoặc dependencies của Backend và Frontend.

## 3. Công nghệ sử dụng

- Node.js
- npm
- socket.io-client 4.8.3
- WebSocket

## 4. Chức năng

- Kết nối Socket.IO Server trên localhost.
- Hiển thị trạng thái kết nối.
- Hiển thị Socket ID.
- Theo dõi sự kiện push_notification.
- Hiển thị thời điểm nhận thông báo.
- Hiển thị Notification Payload.
- Theo dõi lỗi và trạng thái ngắt kết nối.
- Ngắt kết nối bằng Ctrl+C.

## 5. Cài đặt dependencies

Mở Terminal tại thư mục realtime-test:

    npm ci

Sử dụng package-lock.json để cài đặt dependencies theo phiên bản đã được lưu.

## Client xác nhận token

`verified-client.cjs` sử dụng `auth.token` và đợi sự kiện `authenticated` từ Backend trước khi báo PASS. Trên PowerShell, có thể nhập token demo qua lời nhắc ẩn và chạy client:

    $env:BE2_SOCKET_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host 'Demo token' -AsSecureString)).Password
    node verified-client.cjs
    Remove-Item Env:BE2_SOCKET_TOKEN

Client chỉ ghi trạng thái, socket ID và tên sự kiện. Frontend chuyển event authenticated thành connected nội bộ. `index.js` là công cụ lịch sử dùng query token và báo transport connect; giữ local, không bàn giao.

## 6. Điều kiện kiểm thử

- Backend local đang hoạt động tại cổng 3000.
- PostgreSQL đang hoạt động.
- Có tài khoản và dữ liệu demo hợp lệ.
- Chỉ kiểm thử bằng tài khoản demo được phép sử dụng trên môi trường local.

## 7. Kết quả kiểm thử đã ghi nhận

| Nội dung | Kết quả |
|---|---|
| Socket.IO Connection | PASS |
| WebSocket Transport | PASS |
| Realtime Notification | PASS |
| Nhận sự kiện push_notification | PASS |
| Hiển thị Notification Payload | PASS |

Đã xác minh khả năng nhận thông báo khi giảng viên đăng bài mới.

Chi tiết kết quả xem tại [NOTIFICATION_REALTIME_TESTS.md](../NOTIFICATION_REALTIME_TESTS.md).

## 8. Giới hạn

- Chương trình chỉ phục vụ kiểm thử nội bộ trên localhost.
- Chưa kiểm thử đầy đủ Chat Realtime.
- Chưa kiểm thử đầy đủ cơ chế xác thực và phân quyền Socket.IO.
- Chưa xác minh quản lý nhiều kết nối.
- Chưa xác minh Firebase Cloud Messaging.
- Không sử dụng chương trình như một client production.
- Không sử dụng tài khoản hoặc dữ liệu của người dùng khác khi chưa được phép.

## 9. Bảo mật và quản lý source code

Không đưa mật khẩu, Access Token, API Key hoặc thông tin người dùng thực tế vào source code.

Thư mục node_modules không được commit lên GitHub.

Chương trình hiện tại là công cụ phục vụ kiểm thử tích hợp, không phải một chức năng chính thức của ứng dụng.

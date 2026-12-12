# BE2 – Known Issues & Technical Improvements

## 1. Thông tin chung

- **Dự án:** AI Motion Learning – Skill Assessment
- **Người thực hiện:** Đào Trọng Công
- **Vai trò:** BE/AI Integration & Technical Support (BE2)
- **Ngày cập nhật:** 13/12/2026
- **Môi trường:** Local Development

## 2. Mục đích

Tài liệu ghi nhận các sự cố môi trường, vấn đề kỹ thuật và những nội dung cần xác nhận trong quá trình kiểm thử tích hợp hệ thống.

Các vấn đề được phân loại dựa trên kết quả kiểm thử thực tế, rà soát source code và mức độ ảnh hưởng đến hệ thống.

Không tự ý thay đổi kiến trúc, API contract hoặc logic Backend khi chưa thống nhất với BE Integration Lead.

## 3. Quy ước trạng thái

| Trạng thái | Ý nghĩa |
|---|---|
| RESOLVED | Sự cố đã được xử lý |
| VERIFIED | Chức năng đã được kiểm thử |
| PARTIALLY VERIFIED | Đã kiểm thử một phần |
| NEED VERIFICATION | Cần kiểm thử xác nhận |
| PENDING | Chờ thống nhất yêu cầu hoặc phạm vi |
| DEFERRED | Tạm hoãn xử lý |

## 4. Danh sách vấn đề kỹ thuật

| ID | Nội dung | Ưu tiên đề xuất | Trạng thái |
|---|---|---|---|
| BE2-001 | Backend không kết nối được Media Server | High | RESOLVED |
| BE2-002 | Prisma không kết nối được PostgreSQL | High | RESOLVED |
| BE2-003 | FFmpeg báo lỗi EFTYPE | High | RESOLVED |
| BE2-004 | Xác thực Socket.IO cần rà soát | High | PENDING |
| BE2-005 | Chưa thấy cơ chế gửi thông báo qua FCM | Medium | PENDING |
| BE2-006 | Quản lý nhiều kết nối Socket.IO | Medium | NEED VERIFICATION |
| BE2-007 | Kiểm tra quyền tham gia phòng chat | High | PENDING |
| BE2-008 | Áp dụng Push Settings cho các loại thông báo | Medium | PARTIALLY VERIFIED |
| BE2-009 | Kiểm tra chức năng đăng ký Device Token | Medium | VERIFIED |
| BE2-010 | Notification Payload chưa đồng nhất | Medium | DEFERRED |
| BE2-011 | Phân quyền cuộc hội thoại cần rà soát | High | PENDING |
| BE2-012 | Kiểm tra trạng thái chặn người dùng | High | NEED VERIFICATION |
| BE2-013 | Message Payload chưa đồng nhất | Medium | DEFERRED |
| BE2-014 | Yêu cầu nộp bài với một hoặc hai video | Medium | PENDING |

## 5. Các sự cố đã xử lý

### BE2-001 – Backend không kết nối được Media Server

**Hiện tượng:**

Backend không thể thực hiện upload video do không kết nối được Media Server.

**Thông báo lỗi:**

    TypeError: fetch failed
    ECONNREFUSED 127.0.0.1:8000

**Hướng xử lý:**

- Kiểm tra địa chỉ Media Server trong cấu hình Backend.
- Khởi động Media/Grading Server.
- Kiểm tra API health.
- Kiểm thử lại chức năng upload video.

**Kết quả:**

Backend kết nối thành công với Media Server, upload video và tạo Grading Job hoạt động.

**Trạng thái:** RESOLVED.

### BE2-002 – Prisma không kết nối được PostgreSQL

**Hiện tượng:**

Backend không thể kết nối database khi PostgreSQL hoặc Docker chưa hoạt động.

**Thông báo lỗi:**

    Prisma Error P1001

**Hướng xử lý:**

- Khởi động Docker Desktop.
- Khởi động container PostgreSQL hiện có.
- Kiểm tra trạng thái container và kết nối database.
- Khởi động lại Backend.

**Kết quả:**

PostgreSQL tiếp nhận kết nối và Backend hoạt động bình thường.

**Trạng thái:** RESOLVED.

### BE2-003 – FFmpeg báo lỗi EFTYPE

**Hiện tượng:**

Quá trình xử lý video thất bại khi Backend gọi FFmpeg.

**Thông báo lỗi:**

    spawn EFTYPE

**Nguyên nhân ghi nhận:**

FFmpeg executable trong thư viện ffmpeg-static không hoạt động đúng trên môi trường local.

**Hướng xử lý đã thực hiện:**

- Kiểm tra executable của FFmpeg.
- Rebuild thư viện ffmpeg-static.
- Kiểm tra phiên bản FFmpeg.
- Thực hiện lại chức năng upload video.

**Kết quả:**

FFmpeg hoạt động bình thường và quá trình upload video thành công.

**Trạng thái:** RESOLVED.

## 6. Các vấn đề Backend và Realtime cần phối hợp

### BE2-004 – Xác thực Socket.IO

**Hiện trạng:**

Qua rà soát source code, cơ chế xác thực kết nối Socket.IO cần được kiểm tra đầy đủ hơn.

**Ảnh hưởng tiềm ẩn:**

Có thể ảnh hưởng đến tính riêng tư và độ tin cậy của các chức năng Realtime.

**Hướng xử lý đề xuất:**

- Rà soát cơ chế xác thực khi thiết lập kết nối.
- Đảm bảo kết nối được liên kết với người dùng đã xác thực.
- Thực hiện kiểm thử phân quyền trong môi trường được nhóm cho phép.

**Phối hợp:** Dương và Nhân.

**Trạng thái:** PENDING.

### BE2-005 – Firebase Cloud Messaging

**Hiện trạng:**

Backend đã có Device Token API, PostgreSQL và Socket.IO.

Tuy nhiên, chưa thấy Firebase Admin SDK hoặc cơ chế gửi FCM trong phần source code và dependencies đã rà soát.

**Ảnh hưởng:**

Chưa xác nhận khả năng gửi thông báo đến thiết bị khi người dùng offline.

**Hướng xử lý đề xuất:**

- Xác nhận yêu cầu sử dụng FCM.
- Xác nhận có bắt buộc sử dụng Firebase RTDB hay không.
- Thống nhất kiến trúc thông báo trước khi triển khai.

**Phối hợp:** Dương và Nhân.

**Trạng thái:** PENDING.

### BE2-006 – Quản lý nhiều kết nối Socket.IO

**Hiện trạng:**

Cần kiểm tra khả năng quản lý đồng thời nhiều kết nối của cùng một người dùng.

**Ảnh hưởng tiềm ẩn:**

Có thể xảy ra vấn đề đồng bộ thông báo khi người dùng mở nhiều tab hoặc sử dụng nhiều thiết bị.

**Hướng xử lý đề xuất:**

- Kiểm thử trên nhiều tab bằng tài khoản demo.
- Kiểm tra khả năng nhận thông báo đồng thời.
- Kiểm tra trạng thái kết nối và ngắt kết nối.

**Phối hợp:** Dương và Nhân.

**Trạng thái:** NEED VERIFICATION.

### BE2-007 – Quyền tham gia phòng chat

**Hiện trạng:**

Qua rà soát source code, cần xác nhận cơ chế kiểm tra quyền tham gia cuộc hội thoại và phòng chat.

**Ảnh hưởng tiềm ẩn:**

Có thể ảnh hưởng đến tính riêng tư của dữ liệu hội thoại.

**Hướng xử lý đề xuất:**

Đảm bảo Backend xác thực người dùng và kiểm tra quyền truy cập cuộc hội thoại trước khi thực hiện các thao tác Realtime.

**Phối hợp:** Dương.

**Trạng thái:** PENDING.

### BE2-008 – Áp dụng Push Settings

**Hiện trạng:**

API đọc và cập nhật Push Settings đã được kiểm thử thành công.

Source code có sử dụng các trường notificationOn, likeComment, video và các cấu hình khác khi xử lý một số loại thông báo.

**Kết quả đã xác nhận:**

- Bật và tắt notificationOn thành công.
- PostgreSQL cập nhật đúng giá trị.
- Các trường cấu hình khác được giữ nguyên.
- Giá trị không hợp lệ bị từ chối.

**Nội dung còn lại:**

Kiểm thử việc áp dụng từng cài đặt đối với toàn bộ loại thông báo.

**Phối hợp:** Dương và Nhân.

**Trạng thái:** PARTIALLY VERIFIED.

### BE2-009 – Device Token API

**Hiện trạng:**

Đã kiểm thử API set_devtoken.

**Kết quả:**

- Đăng ký Device Token thành công.
- Không tạo bản ghi trùng lặp khi đăng ký lại.
- Từ chối Device Token rỗng.
- Dữ liệu được lưu đúng trong PostgreSQL.

**Kết quả kiểm thử:** 3/3 PASS.

**Lưu ý:**

Việc sử dụng Device Token giả lập chỉ xác nhận khả năng tiếp nhận và lưu trữ token, chưa xác nhận khả năng gửi FCM.

**Trạng thái:** VERIFIED.

### BE2-010 – Notification Payload

**Hiện trạng:**

Cấu trúc dữ liệu thông báo giữa REST API và Socket.IO có một số khác biệt.

**Ảnh hưởng tiềm ẩn:**

Frontend có thể cần xử lý hoặc chuyển đổi dữ liệu trước khi hiển thị.

**Hướng xử lý đề xuất:**

- Thống nhất API contract.
- Xác nhận cách Frontend xử lý các trường dữ liệu.
- Chỉ thay đổi payload khi có sự thống nhất giữa Backend và Frontend.

**Phối hợp:** Dương và Nhân.

**Trạng thái:** DEFERRED.

### BE2-011 – Phân quyền cuộc hội thoại

**Hiện trạng:**

Qua rà soát source code, cần kiểm tra tính nhất quán của cơ chế phân quyền giữa các thao tác liên quan đến cuộc hội thoại.

**Ảnh hưởng tiềm ẩn:**

Có thể ảnh hưởng đến quyền riêng tư và tính toàn vẹn của dữ liệu tin nhắn.

**Hướng xử lý đề xuất:**

Đảm bảo mọi thao tác đọc, gửi, cập nhật hoặc xóa dữ liệu hội thoại đều kiểm tra người dùng đã xác thực và quyền truy cập tương ứng.

Chỉ thực hiện kiểm thử bổ sung trên môi trường local được nhóm cho phép.

**Phối hợp:** Dương.

**Trạng thái:** PENDING.

### BE2-012 – Kiểm tra trạng thái chặn người dùng

**Hiện trạng:**

Source code đã có xử lý trạng thái chặn, nhưng cần xác nhận việc áp dụng nhất quán trong các luồng nhắn tin.

**Hướng xử lý đề xuất:**

- Thống nhất nghiệp vụ chặn người dùng.
- Kiểm thử hành vi nhắn tin trước và sau khi chặn.
- Kiểm tra kết quả trên REST API và Frontend.

**Phối hợp:** Dương và Nhân.

**Trạng thái:** NEED VERIFICATION.

### BE2-013 – Message Payload

**Hiện trạng:**

Cấu trúc dữ liệu tin nhắn giữa REST API và Socket.IO cần được đối chiếu và thống nhất.

**Ảnh hưởng tiềm ẩn:**

Frontend có thể cần xử lý riêng dữ liệu lịch sử tin nhắn và dữ liệu Realtime.

**Hướng xử lý đề xuất:**

- Đối chiếu API contract.
- Thống nhất các trường dữ liệu cần thiết.
- Tránh thay đổi cấu trúc API khi Frontend đang tích hợp.

**Phối hợp:** Dương và Nhân.

**Trạng thái:** DEFERRED.

## 7. Vấn đề liên quan đến AI Integration

### BE2-014 – Nộp bài với một video

**Hiện trạng:**

Frontend hiện yêu cầu học viên chọn đầy đủ video góc trái và góc phải.

**Kết quả kiểm thử:**

Khi chỉ chọn một video, Frontend hiển thị:

    Cần đủ video góc trái và góc phải.

Request add_post không được gửi đến Backend.

**Đánh giá:**

Chưa đủ căn cứ kết luận đây là lỗi vì cần xác nhận yêu cầu nghiệp vụ đối với bài nộp của học viên.

Việc một trường video được khai báo optional trong API tạo bài viết không nhất thiết đồng nghĩa học viên được phép nộp một video.

**Hướng xử lý đề xuất:**

- Xác nhận yêu cầu của đề tài.
- Thống nhất số lượng video cần thiết cho từng loại bài tập.
- Phối hợp cập nhật validation và API nếu cần.

**Phối hợp:** Dương và Trọng.

**Trạng thái:** PENDING.

## 8. Các nội dung chưa thể xác minh

### 8.1. AI Server thực tế

Media/Grading Server hiện tại đang sử dụng Mock Grading.

Chưa có căn cứ để đánh giá:

- Độ chính xác của kết quả AI thực tế.
- Thời gian xử lý của mô hình thực tế.
- Tính ổn định khi tích hợp AI Server thực tế.

### 8.2. Kết quả HTML/ZIP

Chưa thấy API contract hoặc chức năng Frontend hỗ trợ đầy đủ kết quả HTML/ZIP trong phạm vi source code đã rà soát.

Cần xác nhận yêu cầu và khả năng hỗ trợ trước khi triển khai.

### 8.3. Phân quyền API regrade_post

Đã xác minh:

- Học viên không nhìn thấy nút Chấm lại.
- Giảng viên nhìn thấy nút Chấm lại.
- Giảng viên thực hiện chấm lại thành công.

Chưa kiểm thử độc lập khả năng Backend từ chối yêu cầu chấm lại từ tài khoản không có quyền.

### 8.4. Thông báo lỗi Media Server

Frontend hiện hiển thị thông báo Lỗi hệ thống khi Media Server không hoạt động.

Hệ thống đã xử lý lỗi và cho phép người dùng gửi lại bài sau khi dịch vụ được khôi phục.

Có thể cải thiện nội dung thông báo để người dùng hiểu rõ nguyên nhân và cách xử lý.

Đây là đề xuất cải thiện trải nghiệm, không phải lỗi làm gián đoạn hệ thống đã được xác nhận.

## 9. Tổng hợp trạng thái

| Trạng thái | Số lượng |
|---|---:|
| RESOLVED | 3 |
| VERIFIED | 1 |
| PARTIALLY VERIFIED | 1 |
| NEED VERIFICATION | 2 |
| PENDING | 5 |
| DEFERRED | 2 |
| Tổng cộng | 14 |

## 10. Nguyên tắc xử lý tiếp theo

- Ưu tiên các yêu cầu bắt buộc của đề tài.
- Thống nhất phạm vi công việc với BE Integration Lead.
- Không tự ý thay đổi API contract.
- Không làm trùng phần việc của các thành viên khác.
- Kiểm thử trên môi trường local được phép.
- Sử dụng nhánh Git riêng khi thực hiện thay đổi.
- Thực hiện Pull Request để nhóm xem xét trước khi merge.
- Không công khai token, thông tin xác thực hoặc dữ liệu cá nhân.

## 11. Kết luận

Trong quá trình thiết lập môi trường và kiểm thử tích hợp, BE2 đã ghi nhận 14 hạng mục kỹ thuật cần theo dõi.

Ba sự cố môi trường đã được xử lý thành công. Chức năng Device Token đã được kiểm thử và xác minh. Các vấn đề còn lại cần được kiểm thử bổ sung hoặc thống nhất với các thành viên phụ trách.

Danh sách này là tài liệu theo dõi kỹ thuật, không phải danh sách 14 lỗi phần mềm đã được xác nhận.

Việc chỉnh sửa Backend sẽ được thực hiện sau khi thống nhất phạm vi và mức độ ưu tiên với Dương.
# BE2 – Integration Testing Report

## 1. Thông tin chung

- **Dự án:** AI Motion Learning – Skill Assessment
- **Người thực hiện:** Đào Trọng Công
- **Vai trò:** BE/AI Integration & Technical Support (BE2)
- **Ngày cập nhật:** 13/12/2026
- **Môi trường kiểm thử:** Local Development

## 2. Mục tiêu thực hiện

- Thiết lập môi trường phát triển và kiểm thử hệ thống.
- Đảm bảo khả năng kết nối giữa Frontend, Backend và Media/Grading Server.
- Kiểm tra các API phục vụ chức năng thông báo, nhắn tin và chấm điểm.
- Phát hiện và ghi nhận các vấn đề kỹ thuật.
- Hỗ trợ các thành viên tích hợp chức năng và xử lý lỗi.

## 3. Môi trường kiểm thử

| Thành phần | Công nghệ | Cổng | Trạng thái |
|---|---|---|---|
| Frontend | React, Vite | 5173 | Running |
| Backend | NestJS | 3000 | Running |
| Database | PostgreSQL 17 | 5432 | Running |
| Search Engine | Elasticsearch 9.4.2 | 9200 | Running |
| Media/Grading Server | Python, FastAPI, Uvicorn | 8000 | Running |

### Phiên bản source code đã kiểm thử

| Repository | Commit |
|---|---|
| Frontend – ai-motion-learning | c417428 |
| Backend – beta | 352635d |

## 4. Các công việc đã hoàn thành

### 4.1. Thiết lập môi trường

- Clone và cấu hình repository Frontend.
- Clone và cấu hình repository Backend.
- Thiết lập Docker Desktop và WSL2.
- Khởi tạo PostgreSQL và Elasticsearch.
- Triển khai thành công 16 Prisma Migration.
- Thiết lập Python Virtual Environment cho Media Server.
- Cấu hình kết nối giữa Backend và Media Server.
- Kiểm tra khả năng hoạt động của toàn bộ năm dịch vụ.
- Đồng bộ source code mới nhất tại thời điểm kiểm thử.

### 4.2. Xử lý các sự cố môi trường

| Mã vấn đề | Nội dung | Hướng xử lý | Kết quả |
|---|---|---|---|
| BE2-001 | Backend không kết nối được Media Server | Kiểm tra cấu hình và khởi động Media Server | Resolved |
| BE2-002 | Prisma không kết nối được PostgreSQL | Khởi động Docker và PostgreSQL | Resolved |
| BE2-003 | FFmpeg báo lỗi EFTYPE | Rebuild ffmpeg-static và kiểm tra executable | Resolved |

### 4.3. Chuẩn bị dữ liệu kiểm thử

- Tạo tài khoản giảng viên GiangVienDemo.
- Tạo tài khoản học viên HocVienDemo.
- Tạo bài tập mẫu với hai video.
- Kiểm thử yêu cầu tham gia khóa học.
- Kiểm thử giảng viên duyệt học viên.
- Chuẩn bị dữ liệu phục vụ kiểm thử Notification, Chat và Grading.

Thông tin xác thực và video cá nhân không được đưa lên repository.

### 4.4. Kiểm thử Notification và Realtime

| Chức năng | Kết quả |
|---|---|
| Notification API | 6/6 PASS |
| Device Token API | 3/3 PASS |
| Push Settings API | PASS trong phạm vi kiểm thử |
| Cập nhật trạng thái thông báo đã đọc | PASS |
| Kiểm tra token không hợp lệ | PASS |
| Kiểm tra tham số không hợp lệ | PASS |
| Kết nối Socket.IO | PASS |
| Nhận sự kiện push_notification | PASS |
| Gửi tin nhắn qua REST API | PASS |
| Lưu lịch sử tin nhắn | PASS |
| Lấy nội dung cuộc hội thoại | PASS |

Đã xây dựng chương trình kiểm thử Socket.IO độc lập bằng Node.js và socket.io-client.

Chưa xác nhận đầy đủ Chat Realtime trên giao diện Frontend và Firebase Cloud Messaging.

### 4.5. Kiểm thử tích hợp FE – BE – AI

Sau khi cập nhật source code Frontend, đã thực hiện kiểm thử luồng nộp bài và chấm điểm trên Mock Grading Server.

| Chức năng | Kết quả |
|---|---|
| Hiển thị nút và giao diện nộp bài | PASS |
| Chọn và xem trước video | PASS |
| Nộp bài với hai video | PASS |
| Kiểm tra thời lượng video tối thiểu 10 giây | PASS |
| Đổi góc quay trái và phải | PASS |
| Upload video tới Media Server | PASS |
| Tạo và theo dõi Grading Job | PASS |
| Tổng hợp điểm của hai góc quay | PASS |
| Lưu kết quả thông qua SystemBot | PASS |
| Hiển thị trạng thái đang chấm | PASS |
| Hiển thị điểm và biểu đồ sai lệch | PASS |
| Hiển thị chi tiết kết quả | PASS |
| Liên kết về bài tập mẫu | PASS |

### 4.6. Kiểm thử xử lý lỗi và phục hồi

| Kịch bản | Kết quả thực tế | Đánh giá |
|---|---|---|
| Media Server ngừng hoạt động | Backend trả HTTP 500, Frontend hiển thị lỗi | PASS |
| Media Server hoạt động trở lại | Có thể gửi lại bài nộp | PASS |
| Grading Job thất bại | Backend lưu bình luận lỗi SystemBot | PASS |
| Học viên xem kết quả lỗi | Không hiển thị nút Chấm lại | PASS |
| Giảng viên xem kết quả lỗi | Hiển thị nút Chấm lại | PASS |
| Giảng viên thực hiện chấm lại | Hai Grading Job mới thành công | PASS |
| Frontend nhận kết quả mới | Hiển thị điểm thay cho thông báo lỗi | PASS |

Quá trình kiểm thử lỗi Grading Job được thực hiện bằng cách tạm thời đặt biến môi trường MOCK_GRADING=false trong PowerShell.

Sau khi kiểm thử, đã khôi phục MOCK_GRADING=true và xác minh chức năng chấm lại hoạt động thành công.

Không chỉnh sửa source code hoặc file cấu hình .env gốc để thực hiện các kịch bản này.

## 5. Tổng hợp kết quả kiểm thử AI Integration

| Trạng thái | Số lượng | Tỷ lệ |
|---|---:|---:|
| PASS | 22 | 88% |
| FAIL đã xác nhận | 0 | 0% |
| Chưa xác minh hoặc chờ thống nhất | 3 | 12% |
| Tổng cộng | 25 | 100% |

Ba test case chưa hoàn thành:

1. AI-14: Nộp bài với một video.
2. AI-18: Hỗ trợ kết quả HTML/ZIP.
3. AI-19: Tích hợp AI Server thực tế.

Tỷ lệ trên chỉ phản ánh bộ 25 test case tích hợp đã xây dựng, không phải tỷ lệ hoàn thành toàn bộ dự án.

Chi tiết xem tại [AI_INTEGRATION_TESTS.md](./AI_INTEGRATION_TESTS.md).

## 6. Các vấn đề kỹ thuật cần phối hợp

Trong quá trình rà soát và kiểm thử Backend, đã ghi nhận các vấn đề sau:

- Xác thực kết nối Socket.IO.
- Kiểm tra quyền tham gia phòng chat.
- Phân quyền truy cập cuộc hội thoại.
- Kiểm tra trạng thái chặn người dùng.
- Quản lý nhiều kết nối Socket.IO của một người dùng.
- Tính nhất quán của payload REST API và Socket.IO.
- Phạm vi tích hợp Firebase FCM và RTDB.
- Yêu cầu nộp bài với một hoặc hai video.

Các vấn đề phát hiện thông qua rà soát source code cần được kiểm thử xác nhận và thống nhất phạm vi xử lý với BE Integration Lead.

Chi tiết xem tại [KNOWN_ISSUES.md](./KNOWN_ISSUES.md).

## 7. Công việc phối hợp với các thành viên

### Dương – BE Integration Lead

- Xác nhận phạm vi xử lý các vấn đề Backend.
- Thống nhất nghiệp vụ nộp một hoặc hai video.
- Xác nhận API contract của Grading Server thực tế.
- Thống nhất phạm vi sử dụng Firebase.

### Trọng – Frontend

- Bàn giao kết quả kiểm thử tích hợp FE – BE – AI.
- Xác nhận yêu cầu nộp bài với một video.
- Phối hợp khi có dữ liệu kết quả từ AI Server thực tế.

### Nhân – Chat và Notification

- Bàn giao kết quả kiểm thử Notification API.
- Bàn giao kết quả kiểm thử Socket.IO.
- Phối hợp kiểm thử Chat Realtime trên Frontend.
- Thống nhất cơ chế thông báo khi người dùng offline.

### Dũng – Account và Course

- Bàn giao kết quả kiểm thử đăng nhập.
- Bàn giao kết quả kiểm thử yêu cầu và duyệt tham gia khóa học.
- Phối hợp sử dụng tài khoản và dữ liệu demo.

## 8. Công việc còn lại

- Xác nhận yêu cầu nộp bài với một video.
- Kiểm tra phân quyền API regrade_post phía Backend.
- Kiểm thử Chat Realtime đầy đủ trên Frontend.
- Thống nhất phạm vi Firebase FCM và RTDB.
- Xác nhận khả năng hỗ trợ HTML/ZIP.
- Xử lý các vấn đề Backend sau khi thống nhất phạm vi.
- Kiểm thử tích hợp AI Server thực tế trong phạm vi được phê duyệt.

## 9. Giới hạn của kết quả kiểm thử

- Các kiểm thử hiện tại được thực hiện trên môi trường local.
- Điểm số và raw distance bằng 0 là dữ liệu giả lập từ Mock Grading Server.
- Chưa đánh giá độ chính xác của mô hình AI thực tế.
- Chưa thực hiện kiểm thử tải và hiệu năng toàn diện.
- Chưa thực hiện kiểm thử bảo mật toàn diện.
- Chưa xác minh đầy đủ phân quyền Backend đối với tất cả API.
- Chưa xác nhận hỗ trợ HTML/ZIP trong API contract hiện tại.

## 10. Kết luận

Đã thiết lập thành công môi trường phát triển local và xác minh khả năng tích hợp giữa Frontend, Backend và Mock Grading Server.

Các chức năng nộp bài với hai video, xử lý chấm điểm nền, hiển thị kết quả, xử lý lỗi và chấm lại đã hoạt động trong các kịch bản kiểm thử thực tế.

Notification API, Device Token API và kết nối Socket.IO cũng đã được kiểm thử thành công trong phạm vi xác định.

Kết quả kiểm thử tạo cơ sở cho việc tiếp tục tích hợp AI Server thực tế và phối hợp hoàn thiện các chức năng còn lại.

Trong giai đoạn này, đóng góp chính của BE2 là thiết lập môi trường, kiểm thử tích hợp, xử lý sự cố local, rà soát kỹ thuật và tài liệu hóa kết quả. Chưa thực hiện thay đổi logic source code gốc của nhóm.
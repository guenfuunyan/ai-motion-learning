# BE2 – Integration Testing & Technical Support

## 1. Thông tin thành viên

- **Họ và tên:** Đào Trọng Công
- **Vai trò:** BE/AI Integration & Technical Support (BE2)
- **Dự án:** AI Motion Learning – Skill Assessment
- **Ngày cập nhật:** 13/12/2026

## 2. Phạm vi công việc

- Thiết lập và kiểm tra môi trường phát triển local.
- Kiểm thử tích hợp Frontend, Backend và Media/Grading Server.
- Kiểm thử API nộp bài và hiển thị kết quả chấm điểm.
- Kiểm thử Notification, Device Token và Push Settings.
- Kiểm tra kết nối Socket.IO và thông báo Realtime.
- Chuẩn bị dữ liệu và tài khoản demo.
- Phát hiện, ghi nhận và phối hợp xử lý các vấn đề kỹ thuật.

## 3. Kết quả đã đạt được

| Nội dung | Kết quả |
|---|---|
| Khởi động các dịch vụ local | 5/5 hoạt động |
| Notification API | 6/6 PASS |
| Device Token API | 3/3 PASS |
| Push Settings | PASS trong phạm vi kiểm thử |
| Socket.IO Connection | PASS |
| Realtime Notification | PASS |
| Chat REST API | PASS |
| AI Integration Testing | 22/25 PASS |
| Grading Error Handling | PASS |
| Regrade Function | PASS |

## 4. Danh mục tài liệu

| Tài liệu | Nội dung |
|---|---|
| [TEST_REPORT.md](./TEST_REPORT.md) | Báo cáo tổng kết công việc BE2 |
| [AI_INTEGRATION_TESTS.md](./AI_INTEGRATION_TESTS.md) | Kết quả kiểm thử tích hợp AI |
| [NOTIFICATION_REALTIME_TESTS.md](./NOTIFICATION_REALTIME_TESTS.md) | Kết quả kiểm thử Notification, Chat và Socket.IO |
| [KNOWN_ISSUES.md](./KNOWN_ISSUES.md) | Danh sách vấn đề kỹ thuật cần xử lý |
| [LOCAL_SETUP.md](./LOCAL_SETUP.md) | Hướng dẫn khởi động và kiểm tra hệ thống local |

## 5. Công việc còn lại

- Thống nhất phạm vi xử lý các vấn đề Backend với BE Integration Lead.
- Xác nhận yêu cầu nộp bài với một video.
- Kiểm tra khả năng hỗ trợ kết quả HTML/ZIP.
- Kiểm thử phân quyền API chấm lại phía Backend.
- Phối hợp kiểm thử Chat Realtime trên Frontend.
- Thống nhất phạm vi tích hợp Firebase FCM và RTDB.
- Kiểm thử tích hợp AI Server thực tế.

## 6. Lưu ý

Các kết quả chấm điểm hiện tại được thực hiện trên Mock Grading Server, chỉ phục vụ kiểm thử tích hợp hệ thống và không phản ánh kết quả đánh giá AI thực tế.

Các vấn đề phát hiện qua rà soát source code cần được xác minh và thống nhất trước khi chỉnh sửa.

Trong giai đoạn kiểm thử này, chưa thực hiện thay đổi logic source code gốc của Frontend và Backend.
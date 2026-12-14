# BE2 – Integration Testing & Technical Support

## 1. Thông tin thành viên

- **Họ và tên:** Đào Trọng Công
- **Vai trò:** BE/AI Integration & Technical Support (BE2)
- **Dự án:** AI Motion Learning – Skill Assessment
- **Ngày cập nhật:** 14/12/2026
- **Môi trường kiểm thử:** Local Development

## 2. Phạm vi công việc

- Thiết lập và kiểm tra môi trường phát triển local.
- Kiểm thử tích hợp Frontend, Backend và Media/Grading Server.
- Kiểm thử API nộp bài và hiển thị kết quả chấm điểm.
- Kiểm thử Notification, Device Token và Push Settings.
- Tích hợp Socket.IO trên Frontend, quản lý phiên kết nối và xử lý sự kiện Realtime.
- Chuẩn bị dữ liệu và tài khoản demo.
- Phát hiện, ghi nhận và phối hợp xử lý các vấn đề kỹ thuật với các thành viên phụ trách.
- Kiểm thử hồi quy, kiểm thử End-to-End và tài liệu hóa kết quả bàn giao.

## 3. Kết quả đã đạt được

| Nội dung | Kết quả |
|---|---|
| Khởi động các dịch vụ local | 5/5 hoạt động tại thời điểm kiểm tra |
| Prisma Migration | 16 migration đã áp dụng |
| Notification API | 6/6 PASS |
| Device Token API | 3/3 PASS |
| Push Settings API | 5/5 PASS |
| Socket.IO Client độc lập | 5/5 PASS |
| Chat REST API | 4/4 PASS |
| AI Integration Testing ban đầu | 22/25 PASS (Mock) |
| Grading Error Handling | PASS trong phạm vi Mock |
| Regrade Function | PASS với tài khoản giảng viên trong phạm vi Mock |
| Backend Jest | 30/30 suites; 311 PASS, 2 skipped |
| Frontend Vitest | 12/12 test files; 84/84 PASS |
| Frontend Typecheck | PASS |
| Realtime trên giao diện | 9 kịch bản đã thực hiện |
| End-to-End trên main | 12 kịch bản đã thực hiện; còn tiêu chí cần xác nhận |

Bộ kiểm thử API và Socket.IO độc lập ban đầu đạt 23/23. Hai bộ test tự động ghi nhận tổng cộng 395 test PASS và 2 skipped trước lần tích hợp cuối. Các thống kê thuộc những đợt kiểm thử khác nhau, không cộng dồn thành tỷ lệ hoàn thành toàn bộ dự án. Chưa chạy lại toàn bộ test tự động trên cặp commit main cuối cùng trong đợt cập nhật tài liệu này.

### 3.1. Kiểm thử End-to-End sau tích hợp

| ID | Nội dung | Kết quả |
|---|---|---|
| E2E-01 | Đăng nhập và phân quyền | PASS luồng chính |
| E2E-02 | Đăng ký khóa học | PASS luồng chính |
| E2E-03 | Duyệt học viên | PASS theo xác nhận kiểm thử |
| E2E-04 | Đăng bài mẫu | PASS luồng chính |
| E2E-05 | Nộp bài tập | PASS luồng chính |
| E2E-06 | Chuyển yêu cầu chấm điểm | PASS (Mock) |
| E2E-07 | Hiển thị kết quả AI | Học viên xem được điểm Mock; chờ thống nhất UX và kiểm tra phía giảng viên |
| E2E-08 | Like và bình luận | Bình luận hai chiều đã xác nhận; Like/Unlike và lưu sau F5 cần xác nhận thêm |
| E2E-09 | Chat và Notification Realtime | Luồng chat đạt theo xác nhận kiểm thử; một số tiêu chí thông báo cần đối chiếu thêm |
| E2E-10 | Cài đặt thông báo | ON/OFF/RE-ON đạt; lưu cài đặt sau F5 cần xác nhận |
| E2E-11 | Quản lý tài khoản | Đổi tên và giới thiệu đạt; ảnh đại diện, lưu sau F5 và đồng bộ phía GV cần xác nhận |
| E2E-12 | Đăng xuất và reconnect | PASS theo xác nhận của người kiểm thử; chưa xác minh đồng bộ sự kiện bị bỏ lỡ |

### 3.2. Các đóng góp kỹ thuật sau tích hợp

- Tích hợp Socket.IO Client với token xác thực, quản lý phiên đăng nhập/đăng xuất và sự kiện Realtime trên Frontend.
- Phối hợp cập nhật danh sách hội thoại, nội dung tin nhắn và thông báo khi nhận sự kiện.
- **BE2-015:** Khắc phục lỗi Socket.IO bị ngắt sau 200 giây trên Backend, giữ nguyên cơ chế xác thực và kiểm tra quyền hiện có.
- **BE2-016:** Khắc phục việc đọc trường `lastmessage` để cập nhật danh sách hội thoại.
- **BE2-017:** Khắc phục lỗi 1009 khi lấy danh sách thông báo bằng cách không truyền `userId` không cần thiết; tiếp tục sử dụng token xác thực.
- **BE2-018:** Ghi nhận trải nghiệm truy cập kết quả AI chưa rõ ràng. Điểm Mock đã hiển thị tại trang chi tiết bài nộp; chưa xác định đây là lỗi chức năng chấm điểm. Chờ thống nhất với Frontend.

### 3.3. Phiên bản source code bàn giao

| Repository | Nhánh kiểm thử tích hợp | Commit |
|---|---|---|
| [Backend – beta](https://github.com/shirosama1111/beta) | main | `97f0aa2` |
| [Frontend – ai-motion-learning](https://github.com/guenfuunyan/ai-motion-learning) | main | `7ca6a54` |

- Backend: commit `97f0aa2` đã được đưa lên main chính thức sau khi thống nhất với BE Integration Lead.
- Frontend: PR #5 (`Cong-test-nhan`) đã merge, tích hợp Realtime và các sửa lỗi liên quan.
- PR #6 đã merge tài liệu patch Backend `docs/be2/backend-patches/BE2-015.patch` (merge commit `bc08ea2`). Patch được giữ để đối chiếu lịch sử, không cần áp dụng lại lên Backend đã có commit `97f0aa2`.
- Nhánh `Cong-final-report` dùng để cập nhật bộ tài liệu bàn giao, không thay đổi logic ứng dụng trong đợt cập nhật này.

## 4. Danh mục tài liệu

| Tài liệu | Nội dung |
|---|---|
| [TEST_REPORT.md](./TEST_REPORT.md) | Báo cáo tổng kết công việc BE2 và kết quả kiểm thử |
| [AI_INTEGRATION_TESTS.md](./AI_INTEGRATION_TESTS.md) | Kết quả kiểm thử tích hợp AI và giới hạn Mock |
| [NOTIFICATION_REALTIME_TESTS.md](./NOTIFICATION_REALTIME_TESTS.md) | Kết quả kiểm thử Notification, Chat và Socket.IO |
| [KNOWN_ISSUES.md](./KNOWN_ISSUES.md) | Danh sách 18 hạng mục kỹ thuật và trạng thái theo dõi |
| [LOCAL_SETUP.md](./LOCAL_SETUP.md) | Hướng dẫn khởi động, kiểm thử và xử lý sự cố local |
| [Realtime test README](./realtime-test/README.md) | Hướng dẫn chương trình kiểm thử Socket.IO độc lập |
| [BE2-015.patch](./backend-patches/BE2-015.patch) | Bản patch lưu lịch sử sửa lỗi timeout Backend |

## 5. Công việc còn lại

| Nội dung | Thành viên phối hợp |
|---|---|
| Xác nhận API contract và tích hợp AI Server thực tế | Dương, Công |
| Xác nhận phạm vi hỗ trợ HTML/ZIP | Dương, Trọng, Công |
| Thống nhất UX truy cập kết quả AI và quyền xem điểm phía giảng viên | Trọng, Công |
| Kiểm thử phân quyền API chấm lại và các API hội thoại phía Backend | Dương, Công |
| Xác minh validation yêu cầu đủ hai video phía Backend | Dương, Công |
| Kiểm thử FCM đến thiết bị thực tế, thống nhất phạm vi RTDB | Dương, Nhân, Công |
| Xác nhận đồng bộ sự kiện bị bỏ lỡ khi mất mạng, quản lý phiên dài hạn | Dương, Nhân, Công |
| Bổ sung các tiêu chí E2E còn thiếu bằng chứng | Các thành viên phụ trách |
| Thống nhất môi trường triển khai chung | Cả nhóm |

Yêu cầu hiện tại của luồng nộp bài là đủ video góc trái và góc phải. Không coi việc Frontend từ chối bài nộp một video là lỗi nghiệp vụ. Thống kê 22/25 được giữ nguyên để phản ánh đợt kiểm thử AI ban đầu.

## 6. Lưu ý

Các kết quả chấm điểm hiện tại được thực hiện trên Mock Grading Server, chỉ phục vụ kiểm thử tích hợp hệ thống và không phản ánh kết quả đánh giá AI thực tế. Chưa xác nhận AI thật, FCM trên thiết bị thực tế, HTML/ZIP, kiểm thử tải hoặc bảo mật toàn diện.

Kết nối Socket.IO và thông báo trong ứng dụng không đồng nghĩa với Firebase FCM đã được xác minh. Reconnect thành công cũng không bảo đảm tự động đồng bộ toàn bộ sự kiện bị bỏ lỡ trong thời gian offline.

Các vấn đề phát hiện qua rà soát source code cần được xác minh và thống nhất trước khi chỉnh sửa. Không tự ý thay đổi API contract hoặc kiến trúc ngoài phạm vi đã thống nhất.

Không đưa token, mật khẩu, file .env thực tế, video cá nhân hoặc dữ liệu người dùng lên GitHub. Bốn file chương trình realtime-test chưa được Git theo dõi cần được rà soát riêng trước khi quyết định bàn giao.

Trong giai đoạn tích hợp, BE2 đã trực tiếp tham gia phát triển và sửa lỗi Frontend/Backend theo phạm vi phối hợp với nhóm. Đợt cập nhật báo cáo này chỉ thay đổi tài liệu. Kết quả kiểm thử local tạo cơ sở cho các bước tích hợp tiếp theo, không phải xác nhận hệ thống đã hoàn thiện toàn bộ.

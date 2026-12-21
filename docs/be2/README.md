# BE2 – Integration Testing & Technical Support

## C3 – Phạm vi Draft Pull Request

Bàn giao các sửa lỗi phần mềm thông thường theo bốn nhóm commit startup/media, access controls, realtime/data integrity và tài liệu. Các thay đổi grading riêng, test regrade, video local và client kiểm thử lịch sử index.js được giữ lại ngoài commit. Phần riêng của regradePost trong posts.service.ts cũng giữ ở working tree.

**Title:** Stabilize backend, access controls, realtime and data integrity

**Review:** BE Lead xác nhận legacy API, quyền truy cập, transaction trên DB thật, credential rotation và lịch sử Git. FE review contract authenticated của Backend, connected nội bộ ở Frontend, session và cache reconnect. Không đưa dữ liệu nhạy cảm vào PR.

**Giới hạn:** Chưa chạy E2E tổng thể sau A1/A2, PostgreSQL concurrency thực, FCM thật. A0.8 vẫn tạm hoãn. Không tuyên bố production-ready. Lịch sử origin/main có credential cũ; C3 loại fallback ở source bàn giao nhưng cần phối hợp BE Lead để thu hồi/rotate và xử lý lịch sử.

## C2 – Trạng thái bàn giao sau A2 (lịch sử)

Nhánh `Cong-fix-backend-realtime-stability` đã được nghiệm thu theo từng giai đoạn. Trạng thái hiện tại là bàn giao để BE Lead và FE review. Chưa nghiệm thu production.

| Hạng mục | Kết quả |
|---|---|
| BE2-020 | Sửa lỗi FFmpeg và giới hạn lỗi thumbnail trong request |
| BE2-015 | Socket.IO lifecycle, 12/12 PASS trước A1/A2 |
| BE2-019 | Realtime Like/Unlike và Comment, 18/18 PASS trước A1/A2 |
| Reconnect | Đồng bộ lại dữ liệu REST cho bài viết, bình luận, Chat, Notification, 12/12 PASS trước A1/A2 |
| A1 | Bảo mật dữ liệu thông thường, các hợp đồng legacy còn chờ quyết định |
| A2 | Transaction, rollback, concurrency và sự kiện sau ghi thành công, đã kiểm thử với mock/fixture |
| Backend | Build PASS, 38 suites, 414 PASS, 2 skipped |
| Frontend | Regression 9 file, 68 PASS |
| Media API độc lập | 35/35 PASS, không có inference GVHMR thật |

Đọc [TEST_REPORT.md](TEST_REPORT.md) để biết phạm vi bằng chứng, [KNOWN_ISSUES.md](KNOWN_ISSUES.md) để biết các quyết định còn thiếu, [LOCAL_SETUP.md](LOCAL_SETUP.md) để chạy local và [NOTIFICATION_REALTIME_TESTS.md](NOTIFICATION_REALTIME_TESTS.md) để review realtime. Nội dung các mục cũ bên dưới phản ánh những lần bàn giao trước.

### Danh mục bàn giao Git

Dùng Git Windows làm nguồn kiểm tra chính. Baseline trước C2 là 64 file tracked thay đổi, 1481 dòng thêm và 631 dòng xóa. Các file untracked phải được review riêng, vì git diff --stat mặc định không tính chúng.

| Nhóm | File cần review để bàn giao |
|---|---|
| Backend source | package.json, .env.example (chỉ mẫu), src/main.ts, src/auth, src/common/guards, src/common/constants/system-bot.ts, src/conversations, src/courses, src/events, src/grading, src/notifications, src/posts, src/users (chỉ các file thay đổi) |
| Backend test | test/auth, test/conversations, test/courses, test/events, test/grading, test/notifications, test/posts và test/users (các file tracked thay đổi và test mới) |
| Frontend | src/App.tsx, các file thay đổi thuộc features/auth, chat, interactions, newsfeed, notifications, profile, realtime và shared/api, cache, hooks, posts, session, cùng các test thay đổi |
| Media API | backend/media-grading-server/app/grading.py (sửa lỗi cú pháp A0 đã nghiệm thu) |
| Tài liệu | Năm tài liệu BE2 chính và realtime-test/README.md |
| Công cụ kiểm thử | realtime-test/.gitignore, index.js, package.json, package-lock.json, verified-client.cjs. Review quyền sở hữu, cấu hình và credential trước khi đưa vào PR |

Các file untracked đề xuất bàn giao cùng source/test tương ứng:

- backend/src/common/constants/system-bot.ts
- backend/test/conversations/conversation-integrity.spec.ts
- backend/test/events/events.gateway.spec.ts
- backend/test/events/post-updates.gateway.spec.ts
- backend/test/posts/media-thumbnail.spec.ts
- backend/test/posts/regrade-authorization.spec.ts
- frontend/src/features/interactions/usePostUpdates.ts
- frontend/test/post-updates.test.tsx
- frontend/test/reconnect.test.tsx

Giữ lại local và loại khỏi staging các video trong backend/temp_media, log, ảnh/video benchmark, dữ liệu demo, database dump, thư mục cache/build/node_modules, Python venv, model assets và checkpoint. Không đưa .env thực, mật khẩu, token, khóa API, khóa Firebase hoặc kết nối DB có credential vào GitHub. Giữ bằng chứng kiểm thử ở nơi local riêng có quyền truy cập phù hợp. Bản mẫu .env.example chỉ được đưa lên nếu toàn bộ giá trị nhạy cảm là placeholder.

### Kết quả rà soát bí mật và dữ liệu local

Rà soát các dòng thêm trong git diff, tài liệu BE2 và file untracked dạng source/test bằng mẫu credential, URI chứa thông tin xác thực, JWT và private key. Các literal match trong test là dữ liệu fixture. Chưa phát hiện credential thật mới trong các dòng diff được rà soát. Đây là kiểm tra tĩnh theo mẫu, cần review bổ sung trước khi push.

**C3:** đã loại bỏ các fallback credential khỏi MediaService, sử dụng cấu hình môi trường. Credential đã xuất hiện trong lịch sử origin/main trước nhánh hiện tại. BE Lead cần xác nhận thu hồi/rotate và phương án xử lý lịch sử; chưa xác nhận hiệu lực. Không chép giá trị vào tài liệu, log hoặc mô tả PR.

- index.js là công cụ lịch sử, có log payload và báo transport connect. Không sử dụng thông báo đó làm bằng chứng xác thực. verified-client.cjs đọc BE2_SOCKET_TOKEN từ môi trường và đợi event authenticated từ Backend (Frontend chuyển thành connected nội bộ), chỉ log ID, event và thời điểm.
- File backend/temp_media/temp-video-1797525394230-573530937.mp4 hiện untracked, giữ local.
- Các đường dẫn ignored quan sát được gồm backend/.env, frontend/.env.local, media-grading-server/.env, backend/dist, frontend/dist, node_modules, media-grading-server/.venv, data và __pycache__. Không stage bằng force. Log/fixture/benchmark ngoài Git cần lưu riêng và rà soát thông tin cá nhân; không xóa hay di chuyển dữ liệu gốc.
- Không có file staged tại thời điểm rà soát. Công cụ test mới gồm năm file trong docs/be2/realtime-test, review riêng trước khi stage.

### Danh sách tracked thay đổi tại C2

**Backend source/cấu hình (19)**

- `backend/.env.example`
- `backend/media-grading-server/app/grading.py`
- `backend/package.json`
- `backend/src/auth/auth.controller.ts`
- `backend/src/auth/auth.service.ts`
- `backend/src/common/guards/token.guard.ts`
- `backend/src/conversations/conversations.controller.ts`
- `backend/src/conversations/conversations.dto.ts`
- `backend/src/conversations/conversations.interfaces.ts`
- `backend/src/conversations/conversations.service.ts`
- `backend/src/courses/courses.service.ts`
- `backend/src/events/events.gateway.ts`
- `backend/src/grading/grading.service.ts`
- `backend/src/main.ts`
- `backend/src/notifications/notifications.service.ts`
- `backend/src/posts/media.service.ts`
- `backend/src/posts/posts.service.ts`
- `backend/src/users/profile.service.ts`
- `backend/src/users/users.controller.ts`

**Backend test (14)**

- `backend/test/auth/auth.service.spec.ts`
- `backend/test/conversations/conversations.service.spec.ts`
- `backend/test/courses/set-request-course.service.spec.ts`
- `backend/test/grading/grading.service.spec.ts`
- `backend/test/notifications/notifications.service.spec.ts`
- `backend/test/posts/add-post.service.spec.ts`
- `backend/test/posts/edit-post.service.spec.ts`
- `backend/test/posts/get-comment.service.spec.ts`
- `backend/test/posts/like-post.service.spec.ts`
- `backend/test/posts/media.service.spec.ts`
- `backend/test/posts/report-post.service.spec.ts`
- `backend/test/posts/set-comment.service.spec.ts`
- `backend/test/users/profile.service.spec.ts`
- `backend/test/users/users.controller.spec.ts`

**Tài liệu (6)**

- `docs/be2/KNOWN_ISSUES.md`
- `docs/be2/LOCAL_SETUP.md`
- `docs/be2/NOTIFICATION_REALTIME_TESTS.md`
- `docs/be2/README.md`
- `docs/be2/TEST_REPORT.md`
- `docs/be2/realtime-test/README.md`

**Frontend source (25)**

- `frontend/src/App.tsx`
- `frontend/src/features/auth/api.ts`
- `frontend/src/features/chat/ChatPage.tsx`
- `frontend/src/features/chat/api.ts`
- `frontend/src/features/interactions/CommentSection.tsx`
- `frontend/src/features/interactions/LikeButton.tsx`
- `frontend/src/features/interactions/PostInteractions.tsx`
- `frontend/src/features/interactions/PostItem.tsx`
- `frontend/src/features/interactions/api.ts`
- `frontend/src/features/newsfeed/NewsfeedPage.tsx`
- `frontend/src/features/newsfeed/PostDetailPage.tsx`
- `frontend/src/features/notifications/NotificationsPage.tsx`
- `frontend/src/features/notifications/api.ts`
- `frontend/src/features/profile/ProfilePage.tsx`
- `frontend/src/features/realtime/events.ts`
- `frontend/src/features/realtime/index.ts`
- `frontend/src/features/realtime/socket.ts`
- `frontend/src/features/realtime/socketClient.ts`
- `frontend/src/features/realtime/useRealtimeEvent.ts`
- `frontend/src/shared/api/http.ts`
- `frontend/src/shared/cache/cache.ts`
- `frontend/src/shared/hooks/usePagedList.ts`
- `frontend/src/shared/posts/api.ts`
- `frontend/src/shared/posts/cache.ts`
- `frontend/src/shared/session/session.ts`

**Frontend test (4)**

- `frontend/test/cong-realtime-session.test.ts`
- `frontend/test/newsfeed.test.tsx`
- `frontend/test/nhan.test.tsx`
- `frontend/test/ui.test.tsx`

### Đề xuất chia commit sau khi được duyệt

1. BE2-020 – startup và FFmpeg, kèm test media.
2. BE2-015 – socket authentication lifecycle và regression test.
3. BE2-019 – post events, cache và Like/Comment, kèm test.
4. Reconnect – session, REST resync, Chat/Notification và test liên quan.
5. A0 – sửa cú pháp Media API và mẫu cấu hình đã nghiệm thu.
6. A1 – phân quyền dữ liệu, chống giả mạo SystemBot và test.
7. A2 – transaction, race handling, cleanup, event ordering và test.
8. C2 – tài liệu và công cụ test đã được review.

Một số file chứa thay đổi của nhiều giai đoạn (posts.service.ts, events.gateway.ts, conversations.service.ts và các test liên quan). Review theo hunk hoặc gộp commit có phụ thuộc để mỗi commit giữ được tính nhất quán. Không stage toàn bộ workspace một lượt.

### Nội dung Pull Request đề xuất

**Tiêu đề:** Stabilize BE2 backend, realtime synchronization and data integrity

**Tóm tắt:** Khắc phục sự cố FFmpeg làm backend dừng, lifecycle Socket.IO và đồng bộ bài viết/Chat/Notification sau reconnect. Bổ sung kiểm tra phân quyền A1 và tính nhất quán khi ghi dữ liệu A2. Giữ schema, dependencies và chế độ client hiện tại.

**Bằng chứng:** Backend build PASS, 38 suites / 414 PASS / 2 skipped, FE regression 9 files / 68 PASS. Các đợt kiểm thử thực tế trước A1/A2 gồm BE2-015 12/12, BE2-019 18/18 và reconnect 12/12. Media API độc lập 35/35 với fixture/mock. Chưa chạy global E2E sau A1/A2, transaction/concurrency trên PostgreSQL thật hoặc FCM end-to-end.

**BE Lead review:** hợp đồng API legacy, phân quyền còn thiếu, transaction/retry, idempotency, media cleanup và tính nhất quán search/realtime.

**FE review:** contract post events, session isolation, pagination/draft, Chat/Notification unread và reconnect trên nhiều tab.

**Điều kiện trước merge:** review toàn bộ source/test mới kể cả untracked, kiểm tra credential, xác nhận chính sách outstanding, lập lịch E2E và kiểm thử DB cô lập. Không tuyên bố production-ready. A0.8 tạm hoãn do thiếu quyền model assets. Không mở rộng sang A3, B2 hoặc C1 trong C2.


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

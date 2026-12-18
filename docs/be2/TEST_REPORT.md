# BE2 – Integration Testing Report

## Đo lại 18/12/2026 (tiếp nhận BE2)

Số liệu do người tiếp nhận tự chạy trên nhánh `Cong-fix-backend-realtime-stability-v2`, Windows, Node 24, `--runInBand` / `--maxWorkers=1`, `DATABASE_URL` giả, Prisma được mock. Chưa commit.

| Phạm vi | Trước khi sửa | Sau khi sửa | Ghi chú |
|---|---|---|---|
| Backend build | PASS | PASS | |
| Backend Jest | 37 suites, 402 PASS, 2 skipped | 40 suites, 507 PASS, 2 skipped, 0 FAIL | Báo cáo A2 ghi 38 suites / 414; chênh chưa giải thích |
| Frontend typecheck | FAIL (thiếu `socket.io-client`) | PASS | Sau `npm ci` |
| Frontend Vitest | 14 files, 109 PASS (sau `npm ci`) | 15 files, 121 PASS | Báo cáo A2 ghi 9 files / 68 |
| BE2-015, BE2-019, Reconnect, Media API 35/35 | | Không chạy lại | Cần Socket.IO/Chrome/Python thật |
| PostgreSQL thật, E2E, FCM | | NOT TESTED | Docker daemon không chạy |

Test mới: `users.access-control.spec.ts`, `delete-post.spec.ts`, `media-video-id.spec.ts` (Backend); `admin.test.tsx` và phần "xác thực bằng header" trong `api.test.ts` (Frontend). Chi tiết trong [`Dung-session.md`](../../Dung-session.md).

## C2 – Kết quả nghiệm thu mới nhất

Các số liệu dưới đây là kết quả đã ghi nhận và được nghiệm thu trước C2. C2 chỉ cập nhật tài liệu, không chạy lại test. Những số liệu ở mục cũ là lịch sử từng đợt, không cộng dồn vào kết quả hiện tại.

| Phạm vi | Kết quả | Loại bằng chứng |
|---|---|---|
| Backend build sau A2 | PASS | npm run build |
| Backend sau A2 | 38 suites, 414 PASS, 2 skipped | Jest unit/regression, Prisma mock |
| Frontend sau A2 | 9 test files, 68 PASS | Vitest regression |
| Backend sau A1 | 37 suites, 399 PASS, 2 skipped | Jest unit/regression |
| Frontend regression A1 | 20/20 PASS | Vitest regression |
| BE2-015 | 12/12 PASS | Socket.IO thực tế và tình huống lifecycle có mock |
| BE2-019 | 18/18 PASS | Kiểm thử integration/realtime trước A1/A2 |
| Reconnect | 12/12 PASS | Chrome trước A1/A2, mất kết nối thực tế |
| Media Server API độc lập | 35/35 PASS | FastAPI TestClient, fixture/mock và SQLite cô lập |
| PostgreSQL transaction/concurrency thật sau A2 | NOT TESTED | Chưa có kết quả thực nghiệm |
| Global E2E sau A1/A2 | NOT TESTED | Chưa chạy lại |
| FCM end-to-end | NOT TESTED | Chưa có bằng chứng nhận push trên thiết bị |

### Nội dung hồi quy được bàn giao

- BE2-020: binary ffmpeg-static PE x64 bị cắt cụt gây spawn EFTYPE. Thực thi FFmpeg bằng execFile ở phạm vi Promise, xử lý cả lỗi khởi chạy và lỗi tiến trình, cleanup tệp tạm, giữ video gốc nếu thumbnail thất bại. Monitor lỗi nghiêm trọng ghi PID và RSS, giữ hành vi thoát mặc định. Entry point dist/src/main.js. Upload local đã được kiểm thử trong đợt BE2-020, C2 không chạy lại.
- BE2-015: bỏ timeout 200 giây yêu cầu joinchat, giữ heartbeat hợp lệ. Quản lý nhiều socket, cleanup khi disconnect kể cả trong lúc truy vấn xác thực, xử lý Promise rejection. Phân biệt reconnect với kết nối liên tục.
- BE2-019: event post_updated sau khi ghi dữ liệu, số Like/Comment được đồng bộ và isLiked theo tài khoản. Kiểm tra Like/Unlike và bình luận giữa các client.
- Reconnect: lấy dữ liệu REST sau lần kết nối lại đã xác thực, tránh refresh trùng ở kết nối đầu, gộp yêu cầu theo post, giữ trang bình luận và bản nháp, đồng bộ cuộc hội thoại đang mở, tin nhắn bị xóa, thông báo và unread, không áp dụng kết quả phiên cũ khi đổi tài khoản.
- A1: chặn giả mạo SystemBot ở đăng nhập/xác thực và bình luận, kiểm tra tài khoản khóa, course/block, quyền ghi và quyền chat tại các đường đã xác nhận. Các API legacy được giữ theo quyết định nghiệm thu.
- A2: transaction cho ghi nhiều bản ghi, rollback khi lỗi, chat dùng Serializable và retry có giới hạn cho xung đột, xử lý trùng report và push setting, chỉ phát sự kiện sau ghi thành công. Mock concurrency và fault injection xác minh thứ tự ghi/phát, nhưng chưa đo trên PostgreSQL thật. Cleanup file mới khi ghi thất bại được kiểm tra với fixture media cô lập, giữ file cũ.

### Nghiên cứu AI độc lập đã thực hiện

A0.3 xác nhận CUDA và môi trường riêng. A0.4 có 35/35 kiểm tra API độc lập, gồm health, validation, job/error trên fixture. Health ghi nhận model_configured=false, không có inference GVHMR.

A0.5 benchmark YOLO chuyển động dân dụng trên RTX 4050 Laptop 6 GB, 479 frame (156 vẫy tay, 323 đi bộ), phát hiện trên 449 frame (93,74%), 13,551 giây, 35,35 FPS. Peak RSS 1394 MiB, CUDA allocated 181,3 MiB, reserved 330 MiB, GPU sampled 491 MiB. Các chỉ số là phép đo benchmark đó, không suy rộng sang pose 3D. Hạn chế gồm phản chiếu, người xa camera và cổ chân bị khuất. Không có ground truth định lượng sai số khớp. A0.6/A0.7 rà soát tương thích và giấy phép, A0.8 tạm hoãn do quyền sử dụng model assets và điều kiện phụ thuộc chưa đầy đủ. Kết quả và video gốc lưu riêng ở local, không đưa vào PR.


## 1. Thông tin chung

- **Dự án:** AI Motion Learning – Skill Assessment
- **Người thực hiện:** Đào Trọng Công
- **Vai trò:** BE/AI Integration & Technical Support (BE2)
- **Ngày cập nhật:** 14/12/2026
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
| Frontend – ai-motion-learning (giai đoạn trước) | `c417428` |
| Backend – beta (giai đoạn trước) | `352635d` |
| Frontend – ai-motion-learning, main tích hợp | `7ca6a54` |
| Backend – beta, main tích hợp | `97f0aa2` |

Kiểm thử tự động Frontend gần nhất thực hiện tại `27a36fa` (84/84 PASS); PR #5 hợp nhất code này vào main. Kiểm thử Backend thực hiện trên nội dung bản sửa được commit tại `97f0aa2`. Kiểm thử E2E thực hiện trên hai nhánh main tích hợp nêu trên.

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

Đã tích hợp Chat và Notification Realtime trên Frontend qua Socket.IO xác thực token, quản lý kết nối theo phiên đăng nhập và cập nhật dữ liệu bằng REST khi nhận sự kiện. Đã thực hiện RT-01 đến RT-09: gửi/nhận tin nhắn, xóa tin nhắn, cập nhật danh sách hội thoại, thông báo, nhiều tab, đăng xuất, reconnect và duy trì kết nối sau 300 giây. Kết quả đạt trong phạm vi kiểm tra thực tế; một số thao tác được xác nhận bởi người kiểm thử, không có log độc lập cho mọi tiêu chí. Chưa xác nhận FCM thực tế hoặc đồng bộ sự kiện bị bỏ lỡ khi offline.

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

### 4.7. Phát triển và bàn giao thay đổi tích hợp

| Mã | Thay đổi | Kết quả |
|---|---|---|
| BE2-015 | Loại bỏ timeout 200 giây sau khi kết nối Socket.IO đã xác thực; giữ nguyên kiểm tra quyền hội thoại | Đã push Backend main; RT-09 nhận thông báo sau hơn 300 giây |
| BE2-016 | Chuẩn hóa trường `lastmessage` trong API hội thoại | Đã merge Frontend; kiểm thử lại thành công |
| BE2-017 | Bỏ `userId` không cần thiết khi học viên lấy thông báo của chính mình | Đã merge Frontend; không còn lỗi 1009 trong luồng đã kiểm tra |
| BE2-018 | Khó tìm vị trí xem điểm; bộ đếm bình luận tính cả SystemBot | Điểm hiển thị đúng ở trang chi tiết; ghi nhận UX, chưa sửa code |

| Bàn giao | Commit / PR |
|---|---|
| Frontend Realtime | `251bc24`, `6df2532` |
| Đồng bộ Frontend với main | `27a36fa` |
| PR #5 Frontend | `7ca6a54` (merged) |
| PR #6 bản patch Backend | `bc08ea2` (merged) |
| Backend chính thức | `97f0aa2` (đã push main sau khi được cấp quyền) |

### 4.8. Kiểm thử tự động

| Bộ kiểm thử | Kết quả | Lệnh |
|---|---|---|
| Backend Jest | 30/30 suites; 311 PASS, 2 skipped, 0 failed | `npm test -- --runInBand` |
| Frontend Vitest | 12/12 files; 84/84 PASS, 0 failed | `npm test -- --maxWorkers=1` |
| Frontend TypeScript | PASS | `npm run typecheck` |
| Backend build | PASS | `npm run build` |
| Tổng test tự động | 395 PASS, 2 skipped, 0 failed | Không bao gồm E2E thủ công |

Jest có log lỗi được bắt trong các test liên quan đến mock thông báo và Elasticsearch fallback; các suite vẫn PASS. Không coi các log này là bằng chứng đã kiểm thử đầy đủ những nhánh xử lý đó. Vitest chạy một worker do giới hạn bộ nhớ local. Chưa chạy lại toàn bộ test tự động sau merge PR #5; số liệu lấy từ lần chạy trước merge trên nội dung đã kiểm thử.

### 4.9. Kiểm thử End-to-End trên main (14/12/2026)

Sử dụng GiangVienDemo, HocVienDemo và tài khoản thử nghiệm HocVien2 (sau đó đổi tên HocVien2 E2E). Năm dịch vụ đã lắng nghe đúng cổng, 16 migration đã áp dụng. Chỉ sử dụng dữ liệu thử nghiệm phù hợp; không đưa thông tin xác thực hay video cá nhân lên GitHub.

| Mã | Kịch bản | Kết quả ghi nhận | Giới hạn / bằng chứng |
|---|---|---|---|
| E2E-01 | Đăng nhập và phân quyền | Đạt luồng chính | Hai vai trò và danh sách liên quan hiển thị đúng; chưa kiểm thử toàn bộ quyền API |
| E2E-02 | Tìm kiếm và đăng ký khóa học | Đạt luồng chính | HocVien2 chờ duyệt, giảng viên nhận yêu cầu; chưa có bằng chứng thao tác tìm kiếm |
| E2E-03 | Giảng viên duyệt học viên | Đạt theo xác nhận | Người kiểm thử xác nhận ổn; HocVien2 có khóa học và thông báo chấp nhận |
| E2E-04 | Đăng bài mẫu hai video | Đạt luồng chính | Bài đăng mới và thông báo xuất hiện; không có bằng chứng riêng cho mọi tiêu chí phát video |
| E2E-05 | Xem và nộp bài | Đạt luồng chính | Bài nộp lúc 02:10, hai video hiển thị, liên kết bài mẫu có trên trang chi tiết |
| E2E-06 | Chuyển yêu cầu chấm điểm | PASS (Mock) | Hai job success, điểm trái/phải/trung bình đều 0, Backend lưu kết quả |
| E2E-07 | Hiển thị điểm | Đạt phía học viên; chờ chốt team | Trang chi tiết hiển thị 0 và sai lệch hai góc; kiểm tra phía giảng viên và F5 còn thiếu |
| E2E-08 | Like và bình luận | Đạt phần bình luận | Hai bên thấy hai bình luận; Like/Unlike và lưu sau F5 chưa xác nhận riêng |
| E2E-09 | Chat và Notification Realtime | Đạt luồng chính | Hội thoại mới và thông báo hiển thị; kiểm tra hai chiều/không F5 dựa trên xác nhận người kiểm thử |
| E2E-10 | Cài đặt thông báo | PASS luồng ON/OFF/RE-ON | OFF không thêm thông báo, bật lại có thông báo; lưu cài đặt sau F5 chưa xác nhận riêng |
| E2E-11 | Quản lý tài khoản | Đạt luồng chính | Tên và giới thiệu mới hiển thị, khóa học/bài nộp còn nguyên; ảnh đại diện, F5 và đồng bộ phía giảng viên chưa xác nhận |
| E2E-12 | Đăng xuất, mất mạng và reconnect | Đạt theo xác nhận | Người kiểm thử báo ổn; chưa có log riêng cho tất cả tiêu chí, chưa kiểm tra catch-up dữ liệu offline |

Đã thực hiện đủ 12 kịch bản, nhưng không kết luận 12/12 PASS toàn bộ tiêu chí. Kết quả AI chỉ ở chế độ Mock. Các tiêu chí chưa xác nhận cần được chốt với team.

## 5. Tổng hợp kết quả kiểm thử AI Integration

| Trạng thái | Số lượng | Tỷ lệ |
|---|---:|---:|
| PASS | 22 | 88% |
| FAIL đã xác nhận | 0 | 0% |
| Chưa xác minh hoặc chờ thống nhất | 3 | 12% |
| Tổng cộng | 25 | 100% |

Ba test case chưa hoàn thành ở lần tổng hợp trước:

1. AI-14: Nộp bài với một video. Dương đã xác nhận hợp đồng hiện tại yêu cầu đủ hai video; kiểm thử từ chối một video chưa được xác nhận riêng.
2. AI-18: Hỗ trợ kết quả HTML/ZIP. Chưa có hợp đồng API cho chức năng này.
3. AI-19: Tích hợp AI Server thực tế. Chưa xác nhận môi trường và kết quả thật.

Giữ nguyên thống kê lịch sử 22/25; không cộng các kịch bản E2E mới vào bộ test này.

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

Các vấn đề xác thực Socket.IO, quản lý nhiều socket và quyền hội thoại đã có cải tiến Backend tại `0e696a4`; BE2-015 đến BE2-017 đã được xử lý như mục 4.7. Các kiểm tra phân quyền, thu hồi phiên dài hạn, trạng thái chặn và phạm vi Firebase còn cần xác nhận đầy đủ với BE Integration Lead.

Chi tiết xem tại [KNOWN_ISSUES.md](./KNOWN_ISSUES.md).

## 7. Công việc phối hợp với các thành viên

### Dương – BE Integration Lead

- Xác nhận phạm vi xử lý các vấn đề Backend.
- Đã thống nhất yêu cầu đủ hai video; xác nhận kiểm thử trường hợp thiếu video.
- Xác nhận API contract của Grading Server thực tế.
- Thống nhất phạm vi sử dụng Firebase.

### Trọng – Frontend

- Bàn giao kết quả kiểm thử tích hợp FE – BE – AI.
- Đối chiếu giao diện với yêu cầu nộp đủ hai video.
- Phối hợp khi có dữ liệu kết quả từ AI Server thực tế.

### Nhân – Chat và Notification

- Bàn giao kết quả kiểm thử Notification API.
- Bàn giao kết quả kiểm thử Socket.IO.
- Đã phối hợp tích hợp và kiểm thử Chat Realtime trên Frontend; tiếp tục xác minh các trường hợp còn thiếu.
- Thống nhất cơ chế thông báo khi người dùng offline.

### Dũng – Account và Course

- Bàn giao kết quả kiểm thử đăng nhập.
- Bàn giao kết quả kiểm thử yêu cầu và duyệt tham gia khóa học.
- Phối hợp sử dụng tài khoản và dữ liệu demo.

## 8. Công việc còn lại

- Chốt với team vị trí xem kết quả điểm, kiểm tra phía giảng viên và các tiêu chí E2E còn thiếu bằng chứng.
- Kiểm tra từ chối bài nộp chỉ có một video theo hợp đồng yêu cầu hai video.
- Kiểm tra phân quyền API `regrade_post` phía Backend.
- Xác minh thu hồi phiên Socket.IO dài hạn và đồng bộ dữ liệu bỏ lỡ khi offline.
- Thống nhất phạm vi Firebase FCM và RTDB; kiểm thử FCM thực tế nếu thuộc phạm vi.
- Xác nhận khả năng hỗ trợ HTML/ZIP theo hợp đồng API.
- Kiểm thử tích hợp AI Server thực tế trong phạm vi được phê duyệt.
- Thống nhất môi trường triển khai, chạy lại test tự động trên main cuối cùng và bổ sung bằng chứng E2E.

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

Trong giai đoạn trước, BE2 tập trung thiết lập môi trường, kiểm thử, xử lý sự cố và tài liệu hóa. Giai đoạn tiếp theo đã trực tiếp tích hợp Socket.IO trên Frontend, sửa BE2-015/016/017, bổ sung test hồi quy và phối hợp hợp nhất code lên hai repository chính thức. Hệ thống local đã vận hành qua các luồng chính; chưa đủ căn cứ kết luận sẵn sàng triển khai production hoặc AI/FCM thật hoạt động đầy đủ.

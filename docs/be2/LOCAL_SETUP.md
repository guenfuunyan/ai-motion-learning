# BE2 – Local Environment Setup & Troubleshooting

## 1. Thông tin chung

- **Dự án:** AI Motion Learning – Skill Assessment
- **Người thực hiện:** Đào Trọng Công
- **Vai trò:** BE/AI Integration & Technical Support (BE2)
- **Ngày cập nhật:** 13/12/2026
- **Hệ điều hành kiểm thử:** Windows
- **Terminal:** PowerShell

## 2. Mục đích

Tài liệu hướng dẫn khởi động, kiểm tra và xử lý các sự cố thường gặp trong môi trường phát triển local.

Hướng dẫn này được tổng hợp từ quá trình thiết lập và kiểm thử thực tế của BE2, dành cho các thành viên đã cài đặt những thành phần cần thiết.

Nếu thiết lập môi trường lần đầu, tham khảo thêm:

- Backend Setup: `docs/local-backend.md`
- Media/Grading Server Setup: `docs/media-grading-server-local.md`
- Grading API: `docs/grading-api.md`
- Frontend API Examples: `docs/FRONTEND_API_EXAMPLES.md`

Các tài liệu trên thuộc repository Backend:
https://github.com/shirosama1111/beta

## 3. Công nghệ và công cụ

| Thành phần | Phiên bản hoặc công nghệ |
|---|---|
| Node.js | 24.11.0 |
| npm | 11.6.1 |
| Python | 3.12.10 |
| Frontend | React, Vite |
| Backend | NestJS |
| ORM | Prisma |
| Database | PostgreSQL 17 |
| Search Engine | Elasticsearch 9.4.2 |
| Media Server | FastAPI, Uvicorn |
| Realtime | Socket.IO 4.8.3 |
| Container | Docker Desktop, WSL2 |
| IDE | Visual Studio Code |
| Version Control | Git, GitHub |

Các phiên bản trên là môi trường đã được sử dụng trong quá trình kiểm thử, không nhất thiết là phiên bản bắt buộc duy nhất.

## 4. Repository

### Backend

Repository:

https://github.com/shirosama1111/beta

Commit đã kiểm thử: 352635d.

Thư mục local tham khảo:

    C:\Users\ADMIN\Projects\beta

### Frontend và Media Server

Repository:

https://github.com/guenfuunyan/ai-motion-learning

Commit đã kiểm thử: c417428.

Cấu trúc thư mục:

    ai-motion-learning/
    ├── frontend/
    ├── media-grading-server/
    └── NOI-CODE.md

Thư mục thực tế có thể thay đổi tùy theo máy của từng thành viên.

## 5. Kiến trúc môi trường local

| Dịch vụ | Địa chỉ | Chức năng |
|---|---|---|
| Frontend | localhost:5173 | Giao diện người dùng |
| Backend | localhost:3000/it4788 | REST API |
| Socket.IO | localhost:3000 | Realtime |
| PostgreSQL | localhost:5432 | Lưu trữ dữ liệu |
| Elasticsearch | localhost:9200 | Tìm kiếm và lập chỉ mục |
| Media Server | 127.0.0.1:8000 | Lưu trữ video và Grading Job |

Luồng hoạt động:

    Frontend
        |
        v
    Backend (NestJS)
        |
        +-- PostgreSQL
        +-- Elasticsearch
        +-- Socket.IO
        |
        v
    Media/Grading Server
        |
        v
    Mock Grading Adapter

## 6. Kiểm tra source code trước khi khởi động

### 6.1. Backend

    cd "$env:USERPROFILE\Projects\beta"

    git status
    git fetch origin
    git log -3 --oneline

### 6.2. Frontend

    cd ([Environment]::GetFolderPath("Desktop"))
    cd ai-motion-learning

    git status
    git fetch origin
    git log -3 --oneline

Nếu cần cập nhật nhánh main, kiểm tra các thay đổi local trước khi thực hiện:

    git switch main
    git pull --ff-only origin main

Không tự ý ghi đè các thay đổi chưa commit.

Nếu package.json hoặc package-lock.json có thay đổi, cần xem xét cập nhật dependencies bằng npm ci.

## 7. Khởi động Docker Desktop

Mở Docker Desktop và kiểm tra trạng thái Docker Engine.

    docker info

Nếu Docker Engine hoạt động, tiếp tục kiểm tra các container:

    docker ps -a

Các container đã sử dụng trong môi trường kiểm thử:

| Container | Image | Port |
|---|---|---:|
| aimotion-postgres | postgres:17-alpine | 5432 |
| aimotion-elasticsearch | elasticsearch:9.4.2 | 9200 |

Khởi động các container hiện có:

    docker start aimotion-postgres aimotion-elasticsearch

Kiểm tra:

    docker ps

Hai container cần có trạng thái Up.

Lưu ý: Không cần tạo lại container hoặc xóa volume nếu môi trường đã được thiết lập trước đó.

## 8. Kiểm tra PostgreSQL và Elasticsearch

### 8.1. PostgreSQL

    docker exec aimotion-postgres pg_isready -U postgres -d danentang

Kết quả mong đợi:

    /run/postgresql:5432 - accepting connections

Kiểm tra Prisma Migration tại thư mục Backend:

    npx prisma migrate status

Môi trường BE2 đã triển khai thành công 16 migration tại thời điểm thiết lập.

Nếu có migration mới, cần đối chiếu hướng dẫn Backend trước khi cập nhật database.

Không sử dụng prisma migrate reset đối với database đang chứa dữ liệu cần giữ lại.

### 8.2. Elasticsearch

    curl.exe http://localhost:9200

Kết quả mong đợi là response JSON chứa thông tin cluster và phiên bản Elasticsearch.

Có thể kiểm tra thêm:

    curl.exe http://localhost:9200/_cluster/health

Trạng thái yellow có thể xuất hiện khi Elasticsearch chạy trên một node và replica shard chưa được phân bổ. Cần kiểm tra log nếu chức năng tìm kiếm không hoạt động.

## 9. Khởi động Backend

Mở cửa sổ PowerShell riêng:

    cd "$env:USERPROFILE\Projects\beta"

    npm run start:dev

Kết quả mong đợi:

    Nest application successfully started

Backend REST API:

    http://localhost:3000/it4788

Socket.IO:

    http://localhost:3000

Các thông số cấu hình liên quan đến Media Server cần được thiết lập theo tài liệu của Backend.

Ví dụ địa chỉ Media Server local:

    MEDIA_BASE_URL=http://127.0.0.1:8000

Không đưa API Key, mật khẩu database hoặc nội dung file .env thực tế lên GitHub.

## 10. Khởi động Media/Grading Server

Mở cửa sổ PowerShell riêng:

    cd ([Environment]::GetFolderPath("Desktop"))
    cd ai-motion-learning\media-grading-server

Nếu chưa có Python Virtual Environment, thực hiện thiết lập theo README của Media Server.

Đối với môi trường đã được thiết lập, chạy:

    $env:MOCK_GRADING = "true"

    .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

Kết quả mong đợi:

    Application startup complete.
    Uvicorn running on http://127.0.0.1:8000

Kiểm tra API:

    curl.exe http://127.0.0.1:8000/health

Kết quả:

    {"status":"ok"}

Swagger API:

    http://127.0.0.1:8000/docs

### Chế độ Mock Grading

Khi MOCK_GRADING=true, server trả về dữ liệu giả lập:

    {
        "score": 0.0,
        "raw_distance": 0.0
    }

Các giá trị trên chỉ phục vụ kiểm thử tích hợp.

Không sử dụng điểm Mock làm kết quả đánh giá thực tế.

## 11. Khởi động Frontend

Mở cửa sổ PowerShell riêng:

    cd ([Environment]::GetFolderPath("Desktop"))
    cd ai-motion-learning\frontend

    npm run dev

Kết quả mong đợi:

    Local: http://localhost:5173/

Frontend cần được cấu hình kết nối với Backend local theo tài liệu của repository.

Địa chỉ API đã sử dụng trong môi trường kiểm thử:

    VITE_API_URL=http://localhost:3000/it4788

Truy cập website:

    http://localhost:5173

## 12. Kiểm tra toàn bộ hệ thống

Mở cửa sổ PowerShell kiểm thử riêng:

    Test-NetConnection localhost -Port 3000

    Test-NetConnection localhost -Port 5173

    Test-NetConnection localhost -Port 5432

    curl.exe http://127.0.0.1:8000/health

    curl.exe http://localhost:9200

Đối với Test-NetConnection, kết quả mong đợi:

    TcpTestSucceeded : True

### Checklist trước khi kiểm thử

- [ ] Docker Engine hoạt động.
- [ ] PostgreSQL container đang chạy.
- [ ] Elasticsearch container đang chạy.
- [ ] Backend đã khởi động thành công.
- [ ] Media Server trả về health status ok.
- [ ] Frontend truy cập được.
- [ ] Tài khoản demo có thể đăng nhập.
- [ ] MOCK_GRADING=true khi kiểm thử luồng thành công.

## 13. Tài khoản và dữ liệu demo

Các tài khoản được sử dụng trong quá trình kiểm thử:

| Username | Role |
|---|---|
| GiangVienDemo | GV |
| HocVienDemo | HV |

Các tài khoản này được tạo trong database local phục vụ kiểm thử.

Thành viên khác cần tạo tài khoản tương ứng trên môi trường của mình nếu chưa có dữ liệu demo.

Không lưu mật khẩu hoặc token trong tài liệu GitHub.

Dữ liệu kiểm thử nên sử dụng video mẫu phù hợp, được phép sử dụng và không chứa thông tin cá nhân nhạy cảm.

## 14. Kiểm thử luồng nộp bài

1. Đăng nhập bằng tài khoản giảng viên.
2. Tạo bài tập mẫu với hai video hợp lệ.
3. Đăng nhập bằng tài khoản học viên.
4. Yêu cầu tham gia khóa học.
5. Giảng viên duyệt yêu cầu.
6. Học viên mở bài tập mẫu.
7. Chọn Nộp bài.
8. Upload hai video kiểm thử.
9. Theo dõi trạng thái upload.
10. Theo dõi trạng thái đang chấm điểm.
11. Kiểm tra kết quả chấm điểm Mock.
12. Kiểm tra biểu đồ sai lệch và thông tin chi tiết.

### API cần theo dõi

| Endpoint | Chức năng |
|---|---|
| add_post | Tạo bài nộp |
| get_post | Lấy thông tin bài nộp |
| get_comment | Lấy kết quả chấm điểm |
| /v1/videos/upload | Upload video |
| /v1/pose-grade/jobs | Tạo Grading Job |
| /v1/jobs/{job_id} | Lấy trạng thái Job |

Có thể sử dụng Developer Tools của trình duyệt, tab Network, để theo dõi request và response.

Không chia sẻ ảnh chụp chứa token hoặc thông tin xác thực.

## 15. Kiểm thử xử lý lỗi và chấm lại

### 15.1. Mất kết nối Media Server

Chỉ thực hiện trên môi trường local riêng và khi không có tác vụ quan trọng đang chạy.

- Dừng Media Server.
- Thực hiện nộp bài kiểm thử.
- Xác nhận Backend báo lỗi kết nối.
- Xác nhận Frontend hiển thị thông báo lỗi.
- Khởi động lại Media Server.
- Thực hiện gửi lại bài nộp.
- Kiểm tra kết quả.

### 15.2. Grading Job thất bại

Dừng Media Server và khởi động lại với biến môi trường:

    $env:MOCK_GRADING = "false"

    .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

Do môi trường hiện tại chưa triển khai AI thật, Grading Job sẽ thất bại khi gọi adapter.

Thực hiện kiểm thử nộp bài và xác nhận:

- Upload video vẫn thành công.
- Grading Job chuyển sang failed.
- Backend lưu bình luận lỗi SystemBot.
- Frontend hiển thị Không thể chấm điểm.
- Học viên không nhìn thấy nút Chấm lại.

### 15.3. Kiểm thử chấm lại

Dừng Media Server và khởi động lại với:

    $env:MOCK_GRADING = "true"

    .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

Sau đó:

- Đăng nhập bằng tài khoản giảng viên.
- Mở bài nộp bị lỗi trước đó.
- Nhấn Chấm lại.
- Kiểm tra API regrade_post.
- Kiểm tra hai Grading Job mới.
- Xác nhận Frontend hiển thị kết quả mới.

Khôi phục MOCK_GRADING=true sau khi kết thúc kiểm thử lỗi.

Việc thiết lập biến môi trường trong PowerShell không yêu cầu chỉnh sửa file .env gốc.

## 16. Xử lý các lỗi thường gặp

### 16.1. Docker Engine không hoạt động

Thông báo thường gặp:

    failed to connect to the docker API
    dockerDesktopLinuxEngine

Hướng xử lý:

- Mở Docker Desktop.
- Kiểm tra trạng thái Engine.
- Chạy docker info.
- Khởi động lại container hiện có.

Không cần cài đặt lại Docker nếu nguyên nhân chỉ là Docker Engine chưa khởi động.

### 16.2. Prisma Error P1001

Nguyên nhân thường gặp là Backend không kết nối được PostgreSQL.

Kiểm tra:

    docker ps

    docker exec aimotion-postgres pg_isready -U postgres -d danentang

Kiểm tra lại cấu hình database của Backend nếu PostgreSQL đã hoạt động nhưng lỗi vẫn xuất hiện.

### 16.3. ECONNREFUSED tại cổng 8000

Nguyên nhân thường gặp là Media Server chưa chạy hoặc cấu hình địa chỉ chưa đúng.

Kiểm tra:

    Test-NetConnection 127.0.0.1 -Port 8000

    curl.exe http://127.0.0.1:8000/health

Khởi động Media Server và kiểm tra lại cấu hình Backend.

### 16.4. FFmpeg báo lỗi spawn EFTYPE

Sự cố đã gặp trong quá trình upload video trên Windows.

Tại thư mục Backend, kiểm tra và rebuild thư viện:

    npm rebuild ffmpeg-static --foreground-scripts

Kiểm tra executable:

    .\node_modules\ffmpeg-static\ffmpeg.exe -version

Nếu executable vẫn lỗi, cần kiểm tra quá trình tải và cài đặt ffmpeg-static trước khi thử upload lại.

### 16.5. Uvicorn không dừng khi nhấn Ctrl+C

Có thể xảy ra khi trình duyệt vẫn đang giữ kết nối tải video.

Trước tiên, đóng các trang đang phát video và thử dừng server bằng Ctrl+C.

Nếu vẫn không dừng được, kiểm tra tiến trình đang sử dụng cổng 8000:

    Get-NetTCPConnection -LocalPort 8000 -State Listen |
        Select-Object LocalAddress, LocalPort, OwningProcess

Xác nhận PID và tiến trình tương ứng trước khi buộc dừng.

Cú pháp:

    taskkill /PID <PID_DA_XAC_NHAN> /T /F

Thay PID_DA_XAC_NHAN bằng PID thực tế của tiến trình Media Server.

Không sử dụng PID từ lần khởi động trước và không dừng toàn bộ các tiến trình Python trên máy.

Kiểm tra lại:

    Test-NetConnection 127.0.0.1 -Port 8000

### 16.6. Điểm chấm AI luôn bằng 0

Đây là hành vi mong đợi khi sử dụng Mock Grading Server.

Mock Server hiện tại không triển khai mô hình AI thực tế.

### 16.7. API get_comment trả code 9994

Trong thời gian Grading Job đang xử lý, bài nộp có thể chưa có bình luận kết quả của SystemBot.

Frontend tiếp tục polling để lấy kết quả.

Không nên kết luận Grading Job thất bại chỉ dựa vào một response No data. Cần kiểm tra trạng thái Job và log Backend.

## 17. Dừng hệ thống sau khi làm việc

Thứ tự đề xuất:

1. Dừng Frontend bằng Ctrl+C.
2. Dừng Backend bằng Ctrl+C.
3. Dừng Media Server bằng Ctrl+C.
4. Dừng các container nếu không còn sử dụng.

Lệnh dừng container:

    docker stop aimotion-postgres aimotion-elasticsearch

Không xóa container, image hoặc database volume nếu muốn tiếp tục sử dụng dữ liệu trong buổi làm việc tiếp theo.

## 18. Quy định quản lý source code

Không commit các thành phần sau:

- File .env chứa thông tin xác thực.
- API Key, mật khẩu và Access Token.
- Firebase Service Account Key.
- node_modules.
- .venv.
- temp_media.
- Video cá nhân.
- Database dump chứa dữ liệu người dùng.
- Log chứa thông tin nhạy cảm.

Sử dụng nhánh Git riêng để bàn giao tài liệu và thực hiện các thay đổi đã được nhóm thống nhất.

Kiểm tra git status và nội dung staged trước khi commit.

## 19. Giới hạn của môi trường hiện tại

- Media/Grading Server đang sử dụng Mock Grading.
- Chưa xác minh AI Server thực tế.
- Chưa xác nhận khả năng hỗ trợ HTML/ZIP.
- Chưa kiểm thử toàn diện hiệu năng và tải hệ thống.
- Chưa xác nhận đầy đủ Firebase Cloud Messaging.
- Chưa hoàn thành toàn bộ kiểm thử Chat Realtime.
- Cần thống nhất phạm vi xử lý Backend với BE Integration Lead.

## 20. Tài liệu liên quan

- [README.md](./README.md)
- [TEST_REPORT.md](./TEST_REPORT.md)
- [AI_INTEGRATION_TESTS.md](./AI_INTEGRATION_TESTS.md)
- [NOTIFICATION_REALTIME_TESTS.md](./NOTIFICATION_REALTIME_TESTS.md)
- [KNOWN_ISSUES.md](./KNOWN_ISSUES.md)

## 21. Kết luận

Môi trường local đã được thiết lập và kiểm thử thành công với Frontend, Backend, PostgreSQL, Elasticsearch và Mock Media/Grading Server.

Tài liệu này giúp các thành viên tái hiện môi trường kiểm thử, kiểm tra khả năng kết nối giữa các dịch vụ và xử lý những sự cố thường gặp trong quá trình tích hợp.

Khi source code hoặc API contract thay đổi, cần cập nhật lại tài liệu để phù hợp với phiên bản mới của hệ thống.
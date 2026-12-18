# BE2 – Local Environment Setup & Troubleshooting

## C2 – Hướng dẫn local hiện hành

Dùng repository chung, nhánh Cong-fix-backend-realtime-stability. Không áp dụng lại patch lịch sử đã có trong source. Không đổi .env đang hoạt động, giữ GRADING_MODE=client. Tất cả tài khoản thử nghiệm phải là tài khoản demo riêng; nhận credential qua kênh phù hợp và không lưu vào Git.

Kiểm tra listener trước khi chạy để tránh trùng cổng. PostgreSQL và Elasticsearch sử dụng dịch vụ hiện có; không reset DB, chạy migration hoặc dừng Docker khi review tài liệu.

    Get-NetTCPConnection -State Listen -LocalPort 3000,8000,8001 -ErrorAction SilentlyContinue

Từ thư mục backend:

    npm run build
    npm run start:prod

Entry point là dist/src/main.js, REST ở localhost:3000/it4788, Socket.IO ở localhost:3000. Xem mục FFmpeg bên dưới để xác định binary lỗi. Khi theo dõi backend, phân biệt tiến trình cũ với tiến trình mới và ghi PID, cổng, RAM, thời điểm lỗi; không log credential.

C3 bỏ giá trị mặc định MEDIA_API_KEY và các credential Cloudinary khỏi source. Nếu môi trường yêu cầu xác thực, cấu hình MEDIA_API_KEY và, khi bật USE_CLOUDINARY, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET qua môi trường local. Mẫu DB_PASSWORD và DATABASE_URL để trống, nhận giá trị phù hợp từ môi trường riêng của nhóm. Không đưa credential vào Git.

Media mock hiện dùng cổng 8000 với môi trường Python riêng đã thiết lập. Root Media mock trả dữ liệu giả lập, không còn dùng MOCK_GRADING hoặc STORAGE_ONLY_MOCK để chuyển sang inference thật. Media API thử nghiệm độc lập trước đây ở môi trường pose-api, cổng 8001 nếu cần, không nối vào luồng hiện hành. C2 không thay đổi các môi trường này.

Lệnh hồi quy khi BE Lead phê duyệt chạy lại, từ thư mục tương ứng:

    # backend
    npm run build
    npm test -- --runInBand

    # frontend
    npm run typecheck
    npm test -- --maxWorkers=1
    npm run build

Chạy test theo fixture cô lập. Không dùng dữ liệu thật cho write failure hoặc concurrency. Kết quả sau A2 đã ghi trong TEST_REPORT.md; các lệnh trên là hướng dẫn, C2 không chạy lại. Kiểm thử PostgreSQL thật và global E2E chưa thực hiện sau A1/A2.

Các mục bên dưới lưu hướng dẫn lịch sử. Ưu tiên cấu hình và đường dẫn hiện hành ở mục C2; các bước thử nghiệm dựa trên biến MOCK_GRADING cũ không áp dụng cho phiên bản hiện tại.


## 1. Thông tin chung

- **Dự án:** AI Motion Learning – Skill Assessment
- **Người thực hiện:** Đào Trọng Công
- **Vai trò:** BE/AI Integration & Technical Support (BE2)
- **Ngày cập nhật:** 14/12/2026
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

Commit kiểm thử ban đầu: `352635d`. Phiên bản main tích hợp: `97f0aa2` (BE2-015).

Thư mục local tham khảo:

    C:\Users\ADMIN\Projects\beta

### Frontend và Media Server

Repository:

https://github.com/guenfuunyan/ai-motion-learning

Commit kiểm thử ban đầu: `c417428`. Phiên bản main tích hợp: `7ca6a54` (PR #5, bao gồm PR #6 tại `bc08ea2`).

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
    git log origin/main -3 --oneline

### 6.2. Frontend

    cd ([Environment]::GetFolderPath("Desktop"))
    cd ai-motion-learning

    git status
    git fetch origin
    git log -3 --oneline
    git log origin/main -3 --oneline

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

    # Từ thư mục backend của repository chung
    npm run start:dev

Để chạy bản đã build, mở PowerShell tại thư mục `backend` của repository chung:

    npm run build
    npm run start:prod

`start:prod` chạy `node dist/src/main.js`. Nếu cần theo dõi tiến trình trực tiếp từ PowerShell, chạy lệnh `node` đó từ cùng thư mục `backend`.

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

    # Từ thư mục media-grading-server ở root repository chung

Nếu chưa có Python Virtual Environment, thực hiện thiết lập theo README của Media Server.

Đối với môi trường đã được thiết lập, chạy:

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

Media mock hiện trả về dữ liệu giả lập:

    {
        "score": 0.0,
        "raw_distance": 0.0,
        "is_mock": true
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

Socket.IO sử dụng origin của Backend, không sử dụng đường dẫn REST `/it4788`. Có thể đặt biến `VITE_SOCKET_URL` thành `http://localhost:3000` nếu cần cấu hình riêng; nếu không đặt, client lấy origin từ URL API. Khởi động lại Vite sau khi đổi biến môi trường.

Client dùng token của phiên đăng nhập trong handshake auth; không ghi token vào tài liệu hoặc log chia sẻ.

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
| HocVien2 (sau đó đổi tên HocVien2 E2E) | HV |

Các tài khoản này được tạo trong database local phục vụ kiểm thử.

Thành viên khác cần tạo tài khoản tương ứng trên môi trường của mình nếu chưa có dữ liệu demo.

Không lưu mật khẩu hoặc token trong tài liệu GitHub.

Dữ liệu kiểm thử nên sử dụng video chuyển động tay đơn giản, an toàn, được phép sử dụng và không chứa thông tin cá nhân nhạy cảm.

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

Kết quả được hiển thị trên trang chi tiết bài nộp (`/posts/:postId`), có thể mở bằng liên kết thời gian trên bài viết. Điểm 0 là giá trị Mock hợp lệ. Bình luận SystemBot chứa kết quả có thể được tính vào số lượng bình luận nhưng không xuất hiện trong danh sách bình luận thông thường (BE2-018); đây là vấn đề UX cần thống nhất, không phải bằng chứng mất kết quả.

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

### 15.2. Grading Job thất bại (kịch bản lịch sử)

Kịch bản dưới đây ghi nhận cách kiểm thử ở phiên bản cũ. Hiện tại biến MOCK_GRADING không điều khiển adapter. Chỉ tham khảo kết quả lịch sử, không chạy các bước này trên hệ thống hiện hành.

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

### 15.3. Kiểm thử chấm lại (kịch bản lịch sử)

Các bước bên dưới thuộc đợt kiểm thử cũ, giữ để đối chiếu báo cáo. C2 không tái thực hiện.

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

Từ thư mục `backend`, kiểm tra đường dẫn và chạy binary đi kèm dependency:

    $ffmpegBinary = node -p "require('ffmpeg-static')"
    Get-Item -LiteralPath $ffmpegBinary | Select-Object FullName, Length
    & $ffmpegBinary -version

BE2-020 đã tái hiện với một `ffmpeg.exe` có header PE x64 hợp lệ nhưng bị cắt cụt. Nếu `-version` thất bại, giữ bản lỗi làm bằng chứng rồi tải lại binary đi kèm đúng phiên bản `ffmpeg-static` đã khóa. Installer bỏ qua tải lại khi thấy file đã tồn tại, vì vậy hãy chuyển tên file lỗi trước khi chạy `npm rebuild ffmpeg-static --foreground-scripts` và xác minh lại bằng `-version` trước khi thử upload. Có thể cấu hình `FFMPEG_BIN` trỏ đến một binary đã xác minh khi môi trường kiểm thử có sẵn binary phù hợp.

Khi bước tạo hoặc lưu thumbnail thất bại, Backend ghi cảnh báo `Thumbnail failed` với giai đoạn và mã lỗi, giữ video gốc để bài đăng vẫn truy cập được và dọn thư mục tạm do request tạo. Khi lỗi nghiêm trọng thoát ra ngoài phạm vi xử lý, Backend ghi dòng `backend_fatal` chứa PID, thời gian chạy và RSS. Lấy mã thoát qua `$LASTEXITCODE` sau khi chạy trực tiếp bằng `node`. Nếu tiến trình bị hệ điều hành dừng đột ngột, hãy đối chiếu thời điểm và mã thoát từ bên ngoài tiến trình.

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

### 16.8. Thiếu RAM khi chạy test hoặc Backend watch

Đã gặp lỗi hết bộ nhớ khi chạy nhiều worker đồng thời trên máy kiểm thử 16 GB RAM. Nếu xảy ra, đóng ứng dụng không cần thiết, kiểm tra Task Manager và chạy từng bộ test nối tiếp. Không tăng heap hoặc số worker một cách tùy tiện khi RAM đã gần đầy.

Nếu Backend không phản hồi, kiểm tra tiến trình đang lắng nghe:

    Get-NetTCPConnection -LocalPort 3000 -State Listen

Kiểm tra log và xác nhận tiến trình trước khi dừng hoặc khởi động lại Backend; tránh chạy nhiều phiên watch cùng lúc.

### 16.9. Socket.IO ngắt kết nối sau khoảng 200 giây

BE2-015 đã được xử lý trong Backend `97f0aa2`: bỏ timeout tùy chỉnh yêu cầu joinchat, giữ cơ chế xác thực và heartbeat Socket.IO. Kiểm thử trước tích hợp ghi nhận kết nối duy trì trên 6 phút và nhận được thông báo mới.

Nếu gặp lại, kiểm tra phiên bản main, log Backend và cấu hình client. Không thêm joinchat giả để giữ kết nối. Không áp dụng lại patch nếu Backend đã chứa commit sửa lỗi.

### 16.10. Danh sách hội thoại hoặc thông báo không cập nhật

Kiểm tra URL REST, Socket.IO origin, phiên đăng nhập và log kết nối; xác nhận source đã chứa BE2-016 (chuẩn hóa trường lastmessage) và BE2-017 (lấy thông báo của tài khoản hiện tại không gửi userId dư thừa). Hai thay đổi đã được merge vào main Frontend.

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
- Chat Realtime, nhiều tab và reconnect đã được kiểm thử local; chưa xác minh đầy đủ phân quyền, thu hồi phiên dài hạn và đồng bộ sự kiện bị bỏ lỡ khi offline.
- Các thay đổi Backend đã thống nhất được merge; những thay đổi tiếp theo vẫn cần phối hợp với BE Integration Lead.

## 20. Tài liệu liên quan

- [README.md](./README.md)
- [TEST_REPORT.md](./TEST_REPORT.md)
- [AI_INTEGRATION_TESTS.md](./AI_INTEGRATION_TESTS.md)
- [NOTIFICATION_REALTIME_TESTS.md](./NOTIFICATION_REALTIME_TESTS.md)
- [KNOWN_ISSUES.md](./KNOWN_ISSUES.md)

## 21. Kiểm thử tự động và Realtime sau tích hợp

### 21.1. Backend Jest

Trong PowerShell riêng, tại thư mục Backend:

    cd "$env:USERPROFILE\Projects\beta"
    npm test -- --runInBand

Kết quả ghi nhận trong đợt tích hợp: 30 test suites PASS, 311 test PASS, 2 skipped. Một số log lỗi liên quan đến mock Prisma/Elasticsearch vẫn xuất hiện; không coi kết quả Jest là bằng chứng toàn bộ dịch vụ thực tế đã được kiểm thử.

### 21.2. Frontend Vitest

    cd ([Environment]::GetFolderPath("Desktop"))
    cd ai-motion-learning\frontend
    npm test -- --maxWorkers=1
    npx tsc --noEmit

Kết quả ghi nhận: 12 test files, 84/84 test PASS; kiểm tra TypeScript thành công. Chạy các bộ test nối tiếp thay vì đồng thời để giảm áp lực RAM. Các số liệu là kết quả đã ghi nhận trong đợt tích hợp, không phải lần chạy mới khi cập nhật tài liệu.

### 21.3. Kiểm tra Realtime trên trình duyệt

- Dùng hai tài khoản demo khác nhau trong hai phiên trình duyệt độc lập.
- Kiểm tra gửi và nhận tin nhắn, cập nhật danh sách hội thoại và thông báo mới mà không F5.
- Mở thêm tab của cùng một tài khoản, kiểm tra nhận sự kiện và đóng một tab mà tab còn lại vẫn hoạt động.
- Trên một phiên thử nghiệm, chuyển Network trong DevTools sang Offline, sau đó về No throttling; kiểm tra reconnect và nhận sự kiện mới.
- Đăng xuất, kiểm tra ngắt kết nối, đăng nhập lại và kiểm tra kết nối mới.
- Kiểm tra bật/tắt thông báo với sự kiện phù hợp và khôi phục cài đặt ban đầu.

Các thao tác trên dùng dữ liệu demo local. Kết nối lại thành công không xác nhận mọi sự kiện bị bỏ lỡ được đồng bộ; thông báo trong ứng dụng không đồng nghĩa đã kiểm thử Firebase FCM trên thiết bị thật.

Chi tiết kết quả và giới hạn xem [NOTIFICATION_REALTIME_TESTS.md](./NOTIFICATION_REALTIME_TESTS.md) và [TEST_REPORT.md](./TEST_REPORT.md).

## 22. Kết luận

Môi trường local đã được thiết lập và kiểm thử thành công với Frontend, Backend, PostgreSQL, Elasticsearch và Mock Media/Grading Server.

Tài liệu này giúp các thành viên tái hiện môi trường kiểm thử, kiểm tra khả năng kết nối giữa các dịch vụ và xử lý những sự cố thường gặp trong quá trình tích hợp.

Khi source code hoặc API contract thay đổi, cần cập nhật lại tài liệu để phù hợp với phiên bản mới của hệ thống.

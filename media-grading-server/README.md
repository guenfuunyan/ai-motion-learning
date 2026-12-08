# Media/Grading Server local

Thư mục này chứa một service FastAPI chạy local, tương thích với API contract trong [`thông tin chung/media-grading-server-local.md`](../th%C3%B4ng%20tin%20chung/media-grading-server-local.md). Service nhận và lưu video, phục vụ download có hỗ trợ HTTP Range, tạo grading job nền và cung cấp trạng thái job cho backend NestJS.

> **Lưu ý:** mặc định `MOCK_GRADING=true`. Server trả `score: 0` và `raw_distance: 0` để kiểm tra tích hợp, kèm `is_mock: true`. Đây **không phải điểm AI thật**. Khi tắt mock mà chưa cài model, job sẽ chuyển sang `failed` thay vì trả điểm giả.

## Cấu trúc

```text
media-grading-server/
├── app/
│   ├── __init__.py
│   ├── grading.py       # Điểm tích hợp model AI (adapter)
│   └── main.py          # Media API, Grading API, lưu trữ SQLite
├── data/                # Tự tạo khi chạy; video và jobs.sqlite3 (không commit)
├── .env.example
├── .gitignore
└── requirements.txt
```

## Yêu cầu

- Python 3.11 trở lên.
- Dùng video mà bạn có quyền xử lý; video có thể chứa dữ liệu cá nhân/sinh trắc học.

## Cài đặt và chạy

Mở terminal tại `media-grading-server/`:

```bash
python -m venv .venv
```

Kích hoạt môi trường ảo:

```bash
# macOS/Linux
source .venv/bin/activate

# Windows PowerShell
.venv\Scripts\Activate.ps1
```

Cài dependencies và tạo file cấu hình local:

```bash
pip install -r requirements.txt
cp .env.example .env       # macOS/Linux
# Windows PowerShell: Copy-Item .env.example .env
```

Chỉnh `.env` nếu cần. Không commit `.env`; `.gitignore` đã bỏ qua file này. Khởi động service:

```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

- Kiểm tra sống: `http://127.0.0.1:8000/health`
- Tài liệu API tương tác: `http://127.0.0.1:8000/docs`
- Dừng server: `Ctrl+C`

Service chỉ bind vào loopback (`127.0.0.1`) theo mặc định. Chỉ đổi host khi thật sự cần cho máy khác trong mạng; không public service này ra Internet.

## Kết nối NestJS backend

Trong `.env` của backend, đặt cùng subject và API key với file `.env` của server media:

```dotenv
MEDIA_BASE_URL=http://localhost:8000
MEDIA_API_KEY=local-dev-key
MEDIA_API_SUBJECT=local-dev
SERVER_URL=http://localhost:3000
```

Chạy Media/Grading Server trước, sau đó chạy backend bằng lệnh hiện có của dự án, ví dụ `npm run start:dev`. Nếu backend chạy trong Docker còn service này chạy trên host, `localhost` bên trong container là container đó; hãy cấu hình địa chỉ host có thể truy cập từ container (ví dụ `host.docker.internal` trên Docker Desktop) và đảm bảo cổng được phép truy cập.

## Thử API thủ công

Các endpoint API (trừ `/health` và tài liệu FastAPI) yêu cầu cả hai header:

```text
X-WHAM-Subject: local-dev
X-WHAM-Api-Key: local-dev-key
```

Upload hai video (ID trả về sẽ dùng cho job):

```bash
curl -X POST http://127.0.0.1:8000/v1/videos/upload \
  -H 'X-WHAM-Subject: local-dev' \
  -H 'X-WHAM-Api-Key: local-dev-key' \
  -F 'file=@sample.mp4'
```

Server trả `{"video_id":"<uuid>"}`. Lặp lại với video thứ hai. Tải video hoặc kiểm tra hỗ trợ byte range:

```bash
curl -H 'X-WHAM-Subject: local-dev' \
  -H 'X-WHAM-Api-Key: local-dev-key' \
  -H 'Range: bytes=0-1023' \
  http://127.0.0.1:8000/v1/videos/<video_id>/download -o sample-part.mp4
```

Tạo job với hai ID đã upload:

```bash
curl -X POST http://127.0.0.1:8000/v1/pose-grade/jobs \
  -H 'Content-Type: application/json' \
  -H 'X-WHAM-Subject: local-dev' \
  -H 'X-WHAM-Api-Key: local-dev-key' \
  -d '{"source_video_id_a":"<video-id-a>","source_video_id_b":"<video-id-b>"}'
```

Poll endpoint trạng thái bằng `job_id` nhận được:

```bash
curl -H 'X-WHAM-Subject: local-dev' \
  -H 'X-WHAM-Api-Key: local-dev-key' \
  http://127.0.0.1:8000/v1/jobs/<job-id>
```

Trạng thái có thể là `queued`, `running`, `success` (kèm `job_output.score` và `job_output.raw_distance`) hoặc `failed` (kèm `error_summary`). Job và metadata video nằm trong SQLite; video nằm trong `data/videos/`. Nếu server khởi động lại trong khi job đang chạy, job đó được đánh dấu failed vì worker local không thể tiếp tục inference sau restart.

## Gắn model AI thật

Cài model/codec phù hợp riêng cho dự án, sau đó thay nhánh mock trong `app/grading.py` bằng pipeline thật. Hàm `grade_pair(reference_video_path, student_video_path, mock)` cần trả về ít nhất:

```json
{"score": 85, "raw_distance": 0.12}
```

Tắt mock bằng `MOCK_GRADING=false` sau khi adapter thực đã sẵn sàng. Khi đó lỗi model/codec được báo thành job `failed`; server không tự suy diễn hay tạo điểm AI. Cần xác định rõ định dạng/FPS đầu vào, model weights, đồng bộ động tác, rubric/công thức điểm, ngưỡng lỗi và quyền sử dụng dữ liệu trước khi triển khai.

## Giới hạn và lưu ý an toàn

- API key mẫu chỉ dành cho local; đổi key trước khi dùng trong môi trường khác và không đưa secret vào Git.
- Chỉ chấp nhận đuôi video trong danh sách ở `app/main.py` và giới hạn upload theo `MAX_UPLOAD_SIZE_MB`; MIME/đuôi file không thay thế cho kiểm tra nội dung video thực sự.
- Dữ liệu lưu trên đĩa không tự hết hạn. Hãy tự backup/xóa `data/` phù hợp với chính sách lưu trữ và quyền riêng tư.
- Job được xử lý nền trong một process, chưa có queue phân tán, giới hạn concurrency nâng cao hay inference GPU. Không dùng cho production.
- Backend được mô tả trong tài liệu nguồn poll job có thời hạn ngắn; nếu model thực chạy lâu, cần điều chỉnh polling/timeout ở backend.

# Media/Grading Server local

Thư mục này chứa một service FastAPI chạy local, tương thích với API contract trong [`thông tin chung/media-grading-server-local.md`](../th%C3%B4ng%20tin%20chung/media-grading-server-local.md). Service nhận và lưu video, phục vụ download có hỗ trợ HTTP Range, tạo grading job nền và cung cấp trạng thái job cho backend NestJS.

> **Chấm điểm:** mặc định server chấm điểm **thật** bằng nhận diện tư thế MediaPipe + DTW (`GRADING_ENGINE=pose2d`, xem mục *Chấm điểm* bên dưới). Đây là điểm tương đồng kỹ thuật theo góc khớp 2D/3D-lite, **không phải** pipeline GVHMR 3D của đề gốc (cần weights/SMPL có license, chưa có trong repo). Đặt `GRADING_ENGINE=mock` để quay lại kết quả giả cố định (`score: 0`, `is_mock: true`) khi chỉ test tích hợp.

## Cấu trúc

```text
media-grading-server/
├── app/
│   ├── __init__.py
│   ├── grading.py       # Điểm cắm: chọn engine chấm (pose2d / mock)
│   ├── pose2d.py        # Engine chấm thật: MediaPipe pose -> góc khớp -> DTW
│   ├── gvhmr_engine.py  # Engine tùy chọn: GVHMR 3D (WSL2 + GPU) -> cùng góc khớp/DTW
│   ├── gvhmr_runner.py  # Script chạy BÊN TRONG WSL, do gvhmr_engine.py gọi bằng wsl.exe
│   └── main.py          # Media API, Grading API, lưu trữ SQLite
├── data/                # Tự tạo khi chạy; video, jobs.sqlite3, pose-cache/ (không commit)
├── models/              # pose_landmarker_full.task (tải riêng, không commit)
├── tests/               # Unit test CPU: python -m unittest discover -s tests
├── .env.example
├── .gitignore
└── requirements.txt
```

## Yêu cầu

- Python 3.11 trở lên.
- Dùng video mà bạn có quyền xử lý; video có thể chứa dữ liệu cá nhân/sinh trắc học.

## Chấm điểm

1. Tải model tư thế chính thức của Google MediaPipe (Apache-2.0, ~9,4 MB) vào `models/`:

```bash
mkdir -p models
curl -L -o models/pose_landmarker_full.task \
  https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task
```

2. `GET /health` trả `engine_ready: true` khi thư viện và model sẵn sàng.
3. Mỗi cặp (video mẫu, video nộp) được lấy mẫu 10 khung hình/giây, trích 17 góc khớp (khuỷu, vai, hông, gối, độ nghiêng chi so với phương thẳng đứng, thân), làm mượt, cắt đoạn đứng yên ở đầu/cuối rồi so bằng DTW có dải Sakoe-Chiba. `raw_distance` là sai khác góc trung bình (độ) dọc đường DTW, **có trọng số theo mức chuyển động của từng góc** (độ lệch chuẩn theo thời gian ở video mẫu hoặc video nộp, góc nào ở cả hai video đều đứng yên chỉ còn 5% trọng số) để các khớp không động đậy không kéo điểm lên; `score = 100 * exp(-raw_distance / POSE_SCORE_SCALE)` (mặc định 15). Video giống hệt cho 100.
4. Không nhận ra người trong video (chiếm < 30% khung hình) hoặc không đọc được file → job `failed` kèm lý do tiếng Anh ngắn, **không** có điểm giả.
5. Kết quả trích xuất tư thế của từng video được cache ở `data/pose-cache/`. Khóa cache bao gồm nội dung video, model, phiên bản thư viện và thông số lấy mẫu. Cache cũ hoặc không hợp lệ sẽ được tính lại khi cần. Log `Pose cache hit` và `Pose cache miss` giúp nhận biết khi nào engine dùng lại dữ liệu.

6. **Giải thích điểm.** Khi `grade_pair` được gọi với thư mục báo cáo (job nào cũng có), kết quả có thêm `job_output.report`: đường DTW được cắt thành 4 đoạn theo thời gian của học viên, điểm trừ `100 - score` chia cho từng đoạn theo tổng chi phí bước của đoạn đó (cộng lại đúng bằng tổng điểm trừ), mỗi đoạn nêu khung hình lệch nhất, tối đa 3 góc lệch ≥ 5° (giáo viên bao nhiêu độ, học viên bao nhiêu độ) và một ảnh `seg-N.jpg`: khung giáo viên bên trái, khung học viên bên phải, bộ xương MediaPipe 2D vẽ lên, xương lệch tô đỏ. Ảnh lấy bằng `GET /v1/jobs/<job-id>/report/seg-N.jpg` (cùng header xác thực). Bộ xương trong ảnh luôn do MediaPipe vẽ để minh họa (kể cả khi điểm tính bằng GVHMR; `report.skeleton_source = "mediapipe"`); điểm vẫn tính từ các góc của engine chấm. Lỗi khi dựng báo cáo chỉ làm mất `report` (có `report_error`), **không** làm job lỗi.

Giới hạn đã biết: đây là so khớp chuyển động, không phán đoán "đúng/sai kỹ thuật"; hệ số `POSE_SCORE_SCALE` cần hiệu chỉnh bằng các ví dụ do giảng viên chấm. Trên bộ video của nhóm (66 clip), cùng một động tác bản đúng/sai lệch trung vị ~5-9° (trước khi có trọng số ~5-7°), hai động tác khác nhau ~25-32° (trước đây ~17-22°); trung vị 9/17 góc gần như đứng yên trong video mẫu. Chạy trên CPU, khoảng 3 giây/video.

### Kiểm thử chấm điểm tự động từ website

- Trong `.env` của Media Grading Server, chọn `GRADING_ENGINE=pose2d` và kiểm tra `/health` có `engine_ready=true`.
- Trong `.env` của Backend, chọn `GRADING_MODE=server`, `POSE_GRADING_POLL_INTERVAL_MS=1000`, `POSE_GRADING_MAX_WAIT_MS=4200000`. Cấu hình `MEDIA_BASE_URL`, `MEDIA_API_SUBJECT` và `MEDIA_API_KEY` khớp với Media Server của máy đang chạy.
- Khởi động Backend và Frontend. Sau khi học viên nộp bài, Backend tự chấm trong nền. Giao diện lấy kết quả qua Socket.IO `post_updated` sau khi lưu thành công và tiếp tục dùng polling khi realtime mất kết nối.
- Giáo viên có thể chấm lại bài đang chờ hoặc thất bại. Yêu cầu đồng thời cho cùng bài đang chấm được bỏ qua; điểm đã hoàn thành được giữ lại. Các yêu cầu API Media Server cho cùng cặp video đang xử lý chia sẻ một job đang chạy.
- Thành viên sử dụng phần mềm PC để chấm và gửi kết quả vẫn giữ `GRADING_MODE=client`. Các API client hiện hữu được giữ nguyên.

Model, video, SQLite, cache Pose và báo cáo được tạo riêng trên từng máy. Các file `.env` và dữ liệu runtime không đưa vào Git.

## Engine GVHMR (tùy chọn, 3D)

`GRADING_ENGINE=gvhmr` dùng GVHMR để dựng khung xương SMPL 3D từ video, rồi áp dụng đúng phần còn lại của engine `pose2d` (17 góc khớp -> DTW -> `score = 100 * exp(-raw_distance / POSE_SCORE_SCALE)`). Kết quả trả `engine: "gvhmr-3d-dtw"`, `model: "GVHMR"`, `is_mock: false`.

- **Cần**: Windows có WSL2 + GPU NVIDIA, GVHMR đã cài trong WSL (repo + venv CUDA), checkpoint GVHMR và body model SMPL/SMPL-X (tài sản có license, tự tải, không có trong repo). Đường dẫn cấu hình bằng `GVHMR_WSL_REPO`, `GVHMR_WSL_PYTHON`, `GVHMR_CHECKPOINT` (xem `.env.example`).
- **Phát lại 3D**: báo cáo có thêm `report.motion`, hai khung xương SMPL (22 khớp, cm) đã căn thời gian theo đường DTW, kèm danh sách xương lệch ≥ 15° của từng bước. Lỗi khi dựng phần này chỉ ghi `motion_error`, không làm hỏng điểm.
- **Giả định camera cố định** (`GVHMR_STATIC_CAMERA=true`): điện thoại đặt trên chân máy khi quay; camera di chuyển sẽ cho kết quả kém.
- **Chậm hơn nhiều** so với `pose2d` (chạy GPU, vài phút/video, tối đa `GVHMR_TIMEOUT_SECONDS`). Mỗi lần chỉ một job GVHMR; khớp 3D của từng video được cache ở `data/gvhmr-cache/`, nên video mẫu của GV chỉ xử lý một lần. Backend cần timeout/polling dài tương ứng.
- Thiếu `wsl.exe`, checkpoint, GPU hoặc runner thoát lỗi -> job `failed` kèm lý do (đuôi stderr). `GET /health` báo `engine_ready: true` khi `wsl.exe` có và repo/Python/checkpoint truy cập được trong WSL.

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

## Chế độ mock/storage-only

Server không chạy model inference. `app/grading.py` chỉ xác nhận hai video đã tồn tại và trả kết quả mock cố định để các API upload/job/status có thể kiểm tra tích hợp. Muốn dùng AI thật, thay adapter này bằng pipeline riêng và cập nhật luồng xử lý job; không bật/mock điểm làm kết quả thật.

## Giới hạn và lưu ý an toàn

- API key mẫu chỉ dành cho local; đổi key trước khi dùng trong môi trường khác và không đưa secret vào Git.
- Chỉ chấp nhận đuôi video trong danh sách ở `app/main.py` và giới hạn upload theo `MAX_UPLOAD_SIZE_MB`; MIME/đuôi file không thay thế cho kiểm tra nội dung video thực sự.
- Dữ liệu lưu trên đĩa không tự hết hạn. Hãy tự backup/xóa `data/` phù hợp với chính sách lưu trữ và quyền riêng tư.
- Job được xử lý nền trong một process, chưa có queue phân tán, giới hạn concurrency nâng cao hay inference GPU. Không dùng cho production.
- Backend được mô tả trong tài liệu nguồn poll job có thời hạn ngắn; nếu model thực chạy lâu, cần điều chỉnh polling/timeout ở backend.

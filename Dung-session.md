# Dung-session — việc còn lại phần web (FE, BE) trước khi nộp

Ngày: 20/12/2026. Nhánh: `dung-test-and-fix-bug`. Phần cũ (bàn giao BE2 ngày 18/12) đã bỏ khỏi file này, vẫn xem được bằng `git log -- Dung-session.md`. Mục **D (AI)** giữ nguyên, chỉ thêm ghi chú cập nhật ở đầu mục.

Quy ước: `[ ]` chưa làm · `[x]` đã xong. Bằng chứng, cách tái hiện và ảnh chụp của từng lỗi nằm trong báo cáo test `bao-cao-test-sonnet-5.5.md` (thư mục `ai-motion-test-kit` trên máy Dũng, không nằm trong repo); mã lỗi `BUG-xx` bên dưới trùng với báo cáo đó.

---

## A. Trạng thái

- **Đã có điểm thật:** media server chấm bằng MediaPipe + DTW (`GRADING_ENGINE=pose2d`, mặc định) hoặc GVHMR 3D (`GRADING_ENGINE=gvhmr`, WSL2 + GPU). Cả hai đã chạy qua backend và giao diện.
- **Đã sửa và có test:**
  - BUG-01 (giả mạo điểm), BUG-02 (`regrade_post` chỉ GV chủ bài mẫu), BUG-03 (GV bị chặn không còn trong `/feed`).
  - BUG-04: mật khẩu băm bằng scrypt có salt (`backend/src/common/password.ts`); tài khoản cũ còn mật khẩu rõ vẫn đăng nhập được và được băm lại ngay lần đăng nhập đúng đầu tiên.
  - BUG-06: gửi yêu cầu ghi danh trùng trả 1010; duyệt yêu cầu của người đã ghi danh không còn lỗi 1001.
  - BUG-16: danh sách tài khoản của Admin không còn `SYSTEM_BOT`.
  - Chấm lỗi giờ nói đúng nguyên nhân (media server tắt, quá thời gian, không nhận ra người, video hỏng…) thay cho câu chung "tạm thời không khả dụng".
  - Bài kẹt `GRADING` sau khi backend khởi động lại: bài nộp chuyển `FAILED` kèm hướng dẫn "Chấm lại", bài mẫu về `NONE` (`PostsService.onModuleInit`).
  - `get_post` của bài nộp trả thêm `grading_status` và `grading_error`.
  - Backend không còn sập khi trình duyệt hủy giữa chừng hoặc media server đóng kết nối lúc phát video (`media.controller.ts` dùng `pipeline`; trước đây là lỗi `Unhandled 'error' event` làm chết cả tiến trình).
  - `npm start` / `npm run start:dev` không còn bị chặn bởi lint: đã gỡ `prestart*` (xem mục Lint bên dưới).
  - Jest không còn phụ thuộc `GRADING_MODE` trong `.env` (`backend/test/jest-env.ts`); Vitest không còn phụ thuộc `VITE_ADMIN_PHONES` trong `.env.local` (`frontend/vite.config.ts`).
  - Đã xóa `backend/media-grading-server/` (bản cũ không dùng, lỗi cú pháp); bản thật là `media-grading-server/` ở gốc repo.
  - Giao diện đổi sang kiểu Facebook theo yêu cầu giảng viên (xem `frontend/DESIGN.md`, mục Bố cục).
- **Test đã chạy lần cuối (20/12/2026):** media server `unittest` 34 OK · backend Jest toàn bộ 44 suite, 535 test PASS (2 skipped) · frontend Vitest 15 file, 121 test PASS · `tsc --noEmit`, `vite build`, `nest build` đều qua. **Lưu ý:** trên máy Dũng, Node thỉnh thoảng tự thoát với mã `0xC0000005` khi Vitest mở nhiều worker (mỗi lần một file khác nhau, chạy riêng từng file đều qua); chạy lại là hết. Chưa tìm ra nguyên nhân (có thể do máy sau lần treo Windows).
- **Chạy thật qua giao diện (20/12/2026, engine GVHMR):** bài nộp sai ra "Điểm: 80.98" sau 71 giây; file giả báo "Video không đọc được hoặc quá ít khung hình dùng được…" sau khoảng 10 giây; video phát qua backend không làm sập tiến trình. Điểm chưa được đối chiếu với điểm giáo viên chấm tay, nên chưa kết luận được độ chính xác.
- **Chưa làm:** các mục `[ ]` bên dưới.

---

## B. Backend cần sửa (`backend/`)

### Mức Cao

- [ ] **BUG-05 — xác minh tài khoản bị vô hiệu.** `signup` trả sẵn `verifyCode`; đăng nhập được khi chưa xác minh; sau đó `check_verify_code` trả 9996. Thêm trạng thái chưa xác minh chặn `login`; chỉ trả mã khi không phải production. Cần BE Lead chốt kênh gửi mã, nên chưa tự sửa. *Kiểm lại:* signup → login ngay phải bị từ chối.

### Mức Trung bình

- [ ] **BUG-07 — không có thông báo khi chấm xong.** `/settings` hứa thông báo "có kết quả chấm điểm" nhưng không có code tạo. Khi `gradingStatus` sang `DONE` hoặc `FAILED` tạo `notification` cho chủ bài, theo `pushSetting.video`, mẫu ở `posts.service.ts` ~222–289.
- [ ] **BUG-08 — đổi mật khẩu không thu hồi token.** `change_password` phải cấp token mới, trả về cho FE, vô hiệu token cũ (xem C4).
- [ ] **BUG-09 — `get_list_posts` không cần token và `GET /videos/:id/stream` công khai.** Có thể là chủ ý; hỏi nhóm. Nếu không: bắt buộc token, khách chỉ thấy bài mẫu, stream dùng URL có chữ ký, hết hạn.

### Mức Thấp

- [ ] **BUG-10** CORS `*` → giới hạn origin theo môi trường.
- [ ] **BUG-11** Backend nhận video 4 s (FE đòi ≥ 10 s) và bình luận 5000 ký tự → kiểm ở backend.
- [ ] **BUG-12** Sửa thông điệp/mã lỗi sai ngữ cảnh: `login` thiếu mật khẩu báo "ký tự đặc biệt" (nhiều validator cùng báo, lấy nhầm câu); `set_user_info` báo "chỉ chữ cái và gạch dưới" nhưng tên có dấu cách vẫn được nhận.
- [ ] **BUG-14** Chat: sau khi xóa tin, "tin cuối" của hội thoại vẫn là tin đã xóa; xóa luôn thông báo "đã gửi tin nhắn" của tin đó.

### Lint và test

- [ ] **Lint backend: 343 lỗi** (286 là `prettier/prettier`, 31 `curly`, còn lại `unbound-method`, `require-await`, `no-floating-promises`...), phần lớn ở `conversations.service.ts`, `posts.service.ts`, `events.gateway.ts` và các spec. Đã gỡ `prestart*` khỏi `package.json` để chạy được `npm start`; `npm run lint` vẫn còn. Nên chạy `prettier --write` một lần cho cả nhóm vào lúc không ai đang sửa file (không làm trong lần này để tránh xung đột merge).
- [ ] **Test API của media server.** Bản cũ có `tests/test_api.py` (upload, tải theo Range, hợp đồng job) nhưng chưa chuyển sang `media-grading-server/tests/` vì `starlette.testclient` đòi gói `httpx2` mà `requirements-dev.txt` không khai báo. Khi thêm gói đó thì lấy lại file từ git (`git show 2cc5a24:backend/media-grading-server/tests/test_api.py`).

---

## C. Frontend cần sửa (`frontend/`)

- [x] **C1 — trạng thái chấm.** Hóa ra `GradePanel` đã hiện "Đang chấm điểm…", điểm và nút "Chấm lại" cho GV; comment của "Hệ thống" giờ mang lý do lỗi thật nên hiện luôn ở "Không thể chấm điểm". Chưa dùng `grading_status` mới của `get_post`; nếu muốn bỏ vòng hỏi comment thì đọc trường đó (hợp đồng đã có ở BE).
- [ ] **C2 — BUG-13.** Mỗi lần tìm kiếm gọi `search` và `get_saved_search` 2 lần, tạo 2 dòng trùng trong `search_histories`; tìm `#hashtag` không lưu lịch sử. Nghi do React StrictMode ở bản dev, **chưa kiểm bản build**: chạy `vite preview` rồi xem lại; chống trùng ở BE cho chắc.
- [ ] **C3 — BUG-15.** Đã đổi chữ thành "Video cần dài ít nhất 10 giây." Còn lại: sau đăng nhập luôn về `/feed`, nên quay lại trang đang xin (lưu `redirect`; cẩn thận không quay về trang cấm khi đổi tài khoản).
- [ ] **C4 — BUG-08 phía FE.** Sau `change_password`, lưu token mới và đăng nhập lại phiên hiện tại (chỉ làm khi BE xong BUG-08).
- [ ] **C5 — BUG-14 phía FE.** Cập nhật xem trước "tin cuối" trong danh sách hội thoại sau khi xóa tin.

---

## D. AI 3D: AI-REVIEW-01 đến 07 (A0.8 = BLOCKED, giữ nguyên)

> **Cập nhật 20/12/2026 (ghi thêm, bảng và đoạn bên dưới giữ nguyên như ngày 18/12):** GVHMR đã chạy thật. 5 checkpoint (GVHMR, HMR2, ViTPose, YOLOv8x, DPVO) đã tải về WSL2 `~/gvhmr-work/GVHMR`, SMPL/SMPL-X đặt từ bộ Dũng tự tải, `ffmpeg` và `unzip` đã có; media server có engine `GRADING_ENGINE=gvhmr` (`media-grading-server/app/gvhmr_engine.py`). Qua backend và giao diện, 5 bài nộp ra điểm 100, 57,76, 100, 80,95 và 15,5, gần trùng điểm MediaPipe nên 3D chưa cho thêm khả năng phân biệt trên bộ clip hiện có. Các dòng AI-04 (NOT RUN), "chưa có checkpoint" và "chưa nạp model" bên dưới đã lỗi thời. **Vẫn còn nguyên:** AI-01 (đăng ký Project Registration và điều khoản từng checkpoint do người phụ trách quyết), AI-06 (chưa có điểm giáo viên chấm tay để hiệu chỉnh `POSE_SCORE_SCALE`), AI-07, và giả định camera cố định (`-s`); `yolov8x.pt` là AGPL-3.0. Dũng nói lại ngày 20/12/2026: đã có giấy phép GVHMR và SMPL/SMPL-X (xác nhận miệng, chưa có bằng chứng văn bản trong repo).


| ID | Issue | Current status | Evidence | Permission requirement | Next action |
|---|---|---|---|---|---|
| AI-01 | Quyền sử dụng GVHMR và model assets | BLOCKED | `zju3dv/GVHMR/LICENSE`: "Project Registration License v1.0". Dùng nghiên cứu/giáo dục cá nhân không cần đăng ký; **mọi "Project Use" (kể cả dự án tổ chức, kể cả thử nghiệm) phải đăng ký trước khi bắt đầu làm việc với phần mềm**. Dự án phi thương mại dùng miễn phí. Chưa có ai đăng ký | Người phụ trách/giảng viên quyết định đồ án có phải Project Use không và ai đăng ký | Hỏi giảng viên; kiểm license đi kèm đúng checkpoint sẽ tải |
| AI-02 | SMPL / SMPL-H / SMPL-X | BLOCKED | Trang license SMPL: chỉ nghiên cứu/giáo dục phi thương mại, **cấp cho cá nhân, đơn người dùng, không chia sẻ, không phân phối lại**; cấm train model cho mục đích thương mại. Trang SMPL-X và MANO (SMPL-H) chưa đọc riêng | Mỗi thành viên dùng phải tự đăng ký tải; không commit vào repo | Xác định ai là người đứng tên; đọc điều khoản SMPL-X và MANO |
| AI-03 | HMR2 và ViTPose | PARTIALLY VERIFIED | HMR2 (`4D-Humans`): MIT cho code. ViTPose: Apache-2.0 cho code. Weights và dataset chưa kiểm | Không kết luận weights từ license code | Kiểm license từng checkpoint và dataset huấn luyện |
| AI-04 | Inference 3D | NOT RUN | Không chạy, theo điều kiện BLOCKED. `health` của media server ghi `model_configured=false` (từ báo cáo bàn giao) | Cần AI-01, 02, 07 xong | Chỉ chuẩn bị tài liệu kiến trúc, không chạy |
| AI-05 | Mô hình 3D đầy đủ | NOT EVALUATED | Benchmark A0.5 là **pose 2D** YOLOv8n-pose trên 479 frame (449 có phát hiện, 93,74%; 35,35 FPS; RAM đỉnh khoảng 1,36 GiB; VRAM khoảng 491 MiB). Lead **không tái lập** (video/kết quả lưu local ở máy khác). Các số này không chứng minh 3D, không phải precision/recall. Đề nêu YOLO26x, benchmark dùng YOLOv8n | Không áp dụng | Không dùng số 2D làm bằng chứng nghiệm thu 3D |
| AI-06 | Ground truth | MISSING | Không có dữ liệu sai số khớp | Dataset ground truth có license riêng | Đề xuất (cần duyệt): gán nhãn tay 2D keypoint trên khoảng 50 frame để đo reprojection; kiểm tra ràng buộc chiều dài xương và tính nhất quán 2 góc; so điểm DTW với đánh giá của giáo viên trên vài clip. Không dùng dataset 3D chưa xác nhận license |
| AI-07 | Phạm vi dự án | PARTIALLY VERIFIED | Đề gốc (slide 8–10): pipeline YOLO26x/ViTPose → WHAM/GVHMR → DTW, "SV được toàn quyền nâng cấp code", mục đích học tập. Slide 20: điều kiện tối thiểu để đạt điểm tối đa là **chấm điểm trên client**; A0.8 BLOCKED không chặn mốc này. Slide 19: demo cần điện thoại thật và PC có GPU | Giảng viên xác nhận: phạm vi, ai đăng ký license, tiêu chí nghiệm thu chuyển động dân dụng | Gửi 5 câu hỏi ở mục 3.7 bàn giao cho giảng viên |

### Chuẩn bị môi trường GVHMR (đã làm, 18/12/2026)

Người dùng xác nhận trực tiếp: **"đã đăng ký đủ"** (GVHMR Project Registration và tài khoản SMPL/SMPL-X). Đây là lời xác nhận miệng, chưa có bằng chứng văn bản trong repo; phạm vi cho phép chỉ là **chuẩn bị môi trường**. A0.8 vẫn BLOCKED.

| Mục | Kết quả |
|---|---|
| Vị trí | WSL2 Ubuntu, `~/gvhmr-work` (ngoài repo; 6,2 GB). Repo dự án không có file model nào |
| Máy | GPU **RTX 4070 12 GB** (handover ghi RTX 4050 6 GB: benchmark A0.5 vì thế không tái lập được trên máy này) |
| Python | 3.10.22 qua `uv` (user-space, không cần `sudo`) |
| GVHMR | code `zju3dv/GVHMR` commit `07baa88` (2026-12-13), `pip install -e .` |
| Thư viện | torch 2.3.0+cu121, pytorch3d 0.7.6, numpy 1.23.5, ultralytics 8.2.42 |
| Kiểm tra | `torch.cuda.is_available() = True`, `import hmr4d` OK. **Chưa nạp model, chưa chạy inference** |
| Sự cố | `chumpy` không build trong môi trường cô lập của pip; cài lại với `--no-build-isolation` thì qua |
| Chưa có | Không có `inputs/checkpoints`: chưa tải weights GVHMR/HMR2/ViTPose/YOLO, chưa có SMPL/SMPL-X. `ffmpeg` và `unzip` chưa cài trong WSL (`sudo` cần mật khẩu: `sudo apt install -y ffmpeg unzip`) |

Việc còn lại để inference 3D (chưa làm, cần người dùng): tải SMPL/SMPL-X bằng tài khoản của mình, tải checkpoint từ Google Drive của GVHMR (kèm đọc license từng checkpoint), có phương pháp ground truth được duyệt (AI-06), giảng viên xác nhận phạm vi (AI-07). Lưu ý `yolov8x.pt` trong danh sách checkpoint của GVHMR là weights Ultralytics (AGPL-3.0).

Rủi ro license khác: YOLOv8 (Ultralytics) dùng **AGPL-3.0**; nếu tích hợp vào media server chạy như dịch vụ mạng có thể phát sinh nghĩa vụ mở mã nguồn. Hiện chỉ là thử nghiệm local.

---

## E. Dữ liệu và môi trường local

- [ ] **Dọn dữ liệu test trong DB local** (chưa dọn, mới chỉ đọc): bài `3e15fd49-0d6b-426d-98cb-04085eaf8313` có comment điểm giả (`100`, `5`, `abc`, `-9999`) nên giao diện hiện "Điểm: -9999"; yêu cầu ghi danh "chết" của HV Demo (BUG-06); các bài có nhãn `#e2e`, `#e2e-real`, `#e2e-gvhmr`, `#e2e-gvhmr2` (5 bài `FAILED` do sự cố treo máy), `#e2e-gvhmr3`, `#e2e-quick`; tài khoản test `0911111111`. Chọn cách dọn (qua API của sản phẩm hay dựng lại DB) trước khi quay hay nộp. Hai bài từng kẹt `GRADING` đã được backend tự xử lý khi khởi động lại.
- [ ] **Sau mỗi lần khởi động lại máy:** bật Docker Desktop, `docker start aimotion-postgres aimotion-elasticsearch` (hai container đang `restart=no`; có thể cân nhắc `docker update --restart unless-stopped`), backend `npm run start:dev` (hoặc `npx nest start --watch`), frontend `npm run dev`, media server `python -m uvicorn app.main:app --host 127.0.0.1 --port 8000` (thư mục `media-grading-server`, dùng `.venv`).
- [ ] **Chạy GVHMR cần giới hạn bộ nhớ WSL.** Đã tạo `C:\Users\dumbe\.wslconfig` (`memory=10GB`, `swap=4GB`) sau khi máy treo vì `vmmemWSL` chiếm 16–19 GB trên máy có giới hạn commit 36,7 GB. Máy khác cần cấu hình tương tự và đóng bớt Chrome khi chấm hàng loạt. Engine mặc định an toàn là `pose2d`. Ổ C hiện còn khoảng 9 GB trống; hết chỗ thì file tạm và swap của WSL là thứ đầu tiên bị ảnh hưởng.

---

## F. Còn tồn từ rà soát 18/12 (chưa kiểm lại trong lần này)

| Mã | Nội dung | Ghi chú |
|---|---|---|
| REVIEW-01 | Credential Cloudinary thật nằm trong lịch sử Git của `main` cục bộ (`d42b3de`, `1d4c7df`) | Chủ Cloudinary rotate key; quyết định có dọn lịch sử hay không; không push `main` cục bộ |
| SEC-04 | Nhiều route nhận `user_id` mà chỉ kiểm `role === 'GV'`, nên GV tự đăng ký đọc được dữ liệu người khác | Cần BE Lead chốt quy tắc |
| SEC-08 | Upload multipart không giới hạn dung lượng và chạy trước kiểm token | Giới hạn dung lượng, kiểm token trước multer |
| REVIEW-04 | Ghi nhiều bản ghi ngoài transaction (`add_post`, `edit_post`, `delete_post`, `regrade_post`, `set_devtoken`) | Cần test trên PostgreSQL thật |
| REVIEW-05 | Event `send` của Socket.IO không có idempotency key | Cần chốt contract |
| REVIEW-06 | `fetch` không timeout, không có API xóa media, không quét `temp_media`, thiếu `enableShutdownHooks` | |
| REVIEW-08 | FCM: token chết không bị xóa, logout không xóa device, dùng endpoint legacy | |
| SEC-20 | Không giới hạn tần suất login/verify | |
| LINT | 306 lỗi lint có từ trước (phần lớn CRLF/prettier); `prestart` gọi lint nên `npm start` có thể bị chặn | Kiểm `endOfLine`, `.prettierrc` |

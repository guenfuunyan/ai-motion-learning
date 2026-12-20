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
  - BUG-05: cột `users.verified` (migration `20261220000000_add_user_verified`, tài khoản cũ mặc định đã xác minh); `signup` tạo tài khoản chưa xác minh, `login` trả 9995 cho đến khi nhập đúng mã. Đặt `EXPOSE_VERIFY_CODE=false` thì `signup`/`get_verify_code` không trả mã trong response (FE đã xử lý cả hai trường hợp); mặc định vẫn trả mã vì chưa có kênh SMS.
  - BUG-07: chấm xong (`DONE`/`FAILED`) tạo thông báo `post_graded` / `post_grading_failed` cho chủ bài (theo `notificationOn` và `video`).
  - BUG-08: `change_password` cấp token mới (trả trong response) và vô hiệu token cũ; FE thay token trong phiên nên người dùng không bị đăng xuất.
  - BUG-09 (một nửa): `get_list_posts` bắt buộc token (thiếu → 9998).
  - BUG-10: CORS chỉ nhận origin trong `CORS_ORIGINS` (mặc định `http://localhost:5173,http://localhost:3000`), áp cho cả Socket.IO.
  - BUG-11 (một nửa): bình luận tối đa 500 ký tự (1004).
  - BUG-12: thiếu trường → mã 1002 với câu "… không được để trống" (không còn "ký tự đặc biệt"); câu của `set_user_info` khớp quy tắc thật.
  - BUG-13: lịch sử tìm kiếm ghi một dòng cho mỗi lượt tìm, kể cả `#hashtag`; bỏ qua trang "tải thêm" và request trùng trong 10 giây; FE gộp request trùng đang bay. Đã kiểm trên bản build production: React chạy effect một lần nên không còn gọi đôi.
  - BUG-14: xóa tin nhắn xóa luôn thông báo "đã gửi tin nhắn" và phát sự kiện cho cả người xóa; FE tải lại danh sách hội thoại sau khi xóa.
  - BUG-15: đăng nhập/xác minh xong quay lại trang đang xin (`state.from`, chỉ nhận đường dẫn nội bộ); đăng xuất chủ động thì về trang chính.
- **Test đã chạy lần cuối (20/12/2026):** media server `unittest` 34 OK · backend Jest toàn bộ 46 suite, 578 test PASS (2 skipped) · frontend Vitest 15 file, 135 test PASS · `tsc --noEmit`, `vite build`, `nest build` đều qua. **Lưu ý:** trên máy Dũng, Node thỉnh thoảng tự thoát với mã `0xC0000005` khi Vitest mở nhiều worker (mỗi lần một file khác nhau, chạy riêng từng file đều qua); chạy lại là hết. Chưa tìm ra nguyên nhân (có thể do máy sau lần treo Windows).
- **Chạy thật qua giao diện (20/12/2026, engine GVHMR):** bài nộp sai ra "Điểm: 80.98" sau 71 giây; file giả báo "Video không đọc được hoặc quá ít khung hình dùng được…" sau khoảng 10 giây; video phát qua backend không làm sập tiến trình. Điểm chưa được đối chiếu với điểm giáo viên chấm tay, nên chưa kết luận được độ chính xác.
- **Kiểm tra thật sau khi sửa (20/12/2026, backend + media server GVHMR đang chạy):** `get_list_posts` không token → 9998; CORS đúng origin; signup → login bị chặn → xác minh → login được; `change_password` làm token cũ → 9998, token mới dùng được; bình luận 501 ký tự → 1004; `#hashtag` ghi đúng 1 dòng lịch sử; nộp file giả → `FAILED` kèm lý do tiếng Việt và có thông báo; nộp video thật → `DONE` sau 70 giây và có thông báo.
- **Chưa làm:** các mục `[ ]` bên dưới.

---

## B. Backend cần sửa (`backend/`)

### Còn lại

- [ ] **BUG-09 — phần còn lại:** `GET /videos/:id/stream`, ảnh đại diện và ảnh bìa vẫn tải được không cần token. Chưa ký URL có hạn vì avatar/thumbnail lưu URL thô trong DB và trả ở rất nhiều endpoint, `PostCard` dùng `key={url}` nên URL đổi mỗi lần gọi sẽ làm video tải lại; cần quyết định chung của nhóm (có thể là chủ ý). Khách chưa đăng nhập đã không xem được feed.
- [ ] **BUG-11 — thời lượng video:** backend không kiểm video ≥ 10 s (FE vẫn chặn); cần `ffprobe` hoặc hỏi media server, nên chưa làm.
- [ ] **BUG-12 — nhỏ:** hai request ghi danh gửi cùng lúc vẫn có thể ra 1001 (race ở unique); hiếm.
- [ ] **BUG-14 — nhỏ:** thông báo "đã gửi tin nhắn" được nhận diện theo thời điểm (bảng thông báo không lưu id tin), nên chỉ gần đúng.

### Lint và test

- [ ] **Lint backend: 343 lỗi** (286 là `prettier/prettier`, 31 `curly`, còn lại `unbound-method`, `require-await`, `no-floating-promises`...), phần lớn ở `conversations.service.ts`, `posts.service.ts`, `events.gateway.ts` và các spec. Đã gỡ `prestart*` khỏi `package.json` để chạy được `npm start`; `npm run lint` vẫn còn. Nên chạy `prettier --write` một lần cho cả nhóm vào lúc không ai đang sửa file (không làm trong lần này để tránh xung đột merge).
- [ ] **Test API của media server.** Bản cũ có `tests/test_api.py` (upload, tải theo Range, hợp đồng job) nhưng chưa chuyển sang `media-grading-server/tests/` vì `starlette.testclient` đòi gói `httpx2` mà `requirements-dev.txt` không khai báo. Khi thêm gói đó thì lấy lại file từ git (`git show 2cc5a24:backend/media-grading-server/tests/test_api.py`).

---

## C. Frontend cần sửa (`frontend/`)

- [x] **C1 — trạng thái chấm.** Hóa ra `GradePanel` đã hiện "Đang chấm điểm…", điểm và nút "Chấm lại" cho GV; comment của "Hệ thống" giờ mang lý do lỗi thật nên hiện luôn ở "Không thể chấm điểm". Chưa dùng `grading_status` mới của `get_post`; nếu muốn bỏ vòng hỏi comment thì đọc trường đó (hợp đồng đã có ở BE).
- [x] **C2–C5 (BUG-13, 15, 08, 14)** đã xong, xem mục A. Còn lại: sau khi đổi mật khẩu, vì token đổi nên khung trang dựng lại và trang hồ sơ tải lại một lần; ảnh đại diện của thông báo hệ thống (`app_icon`) đã hiện biểu tượng loại thông báo.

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

- [ ] **Dọn dữ liệu test trong DB local:** chưa dọn. Còn các bài có nhãn `#e2e`, `#e2e-real`, `#e2e-gvhmr`, `#e2e-gvhmr2` (có bài `FAILED` do sự cố treo máy), `#e2e-gvhmr3`, `#e2e-quick`, `#e2e-fake`, `#e2e-verify`; bài `3e15fd49-0d6b-426d-98cb-04085eaf8313` có comment điểm giả (`100`, `5`, `abc`, `-9999`) nên hiện "Điểm: -9999"; yêu cầu ghi danh "chết" của HV Demo (duyệt qua `set_approve_enrollment` giờ thành công và xóa yêu cầu); tài khoản test `0911111111` và `0922222222`. Chọn cách dọn (xóa từng bài bằng `DELETE /it4788/delete_post/:id` với token chủ bài, hay dựng lại DB) trước khi quay hay nộp.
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

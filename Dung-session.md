# Dung-session — việc còn lại trước khi nộp

Ngày: 20/12/2026. Nhánh: `dung-test-and-fix-bug`. Mục **D (AI)** giữ nguyên nội dung ngày 18/12, chỉ thêm ghi chú cập nhật ở đầu mục. Phần đã làm xong không liệt kê lại từng dòng ở đây: xem `git log` của nhánh. Mã lỗi `BUG-xx` trùng với báo cáo test `bao-cao-test-sonnet-5.5.md` (thư mục `ai-motion-test-kit` trên máy Dũng, không nằm trong repo).

Quy ước: `[ ]` chưa làm · `[x]` đã xong.

---

## A. Trạng thái

- **Điểm thật:** media server chấm bằng MediaPipe + DTW (`GRADING_ENGINE=pose2d`, mặc định) hoặc GVHMR 3D (`GRADING_ENGINE=gvhmr`, WSL2 + GPU). Cả hai đã chạy qua backend và giao diện. Điểm **chưa được đối chiếu với điểm giáo viên chấm tay**, nên chưa kết luận được độ chính xác.
- **Đã sửa trong ngày 20/12:** BUG-01 đến BUG-08, BUG-10, BUG-12 đến BUG-16; BUG-09 và BUG-11 sửa một nửa (xem B). Thêm: lý do chấm lỗi dễ hiểu, bài kẹt `GRADING` tự xử lý khi backend khởi động lại, video proxy không làm sập backend, `npm start` không còn bị chặn bởi lint, giao diện kiểu Facebook (xem `frontend/DESIGN.md`), xóa `backend/media-grading-server/` (bản cũ lỗi cú pháp; bản thật ở gốc repo).
- **Thay đổi hợp đồng cần biết:**
  - `signup` tạo tài khoản chưa xác minh; `login` trả 9995 đến khi nhập đúng mã (cột `users.verified`, migration `20261220000000_add_user_verified`; tài khoản cũ mặc định đã xác minh).
  - `change_password` trả `{ token }` mới và vô hiệu token cũ.
  - `get_list_posts` bắt buộc token (thiếu → 9998); bình luận tối đa 500 ký tự (1004); thiếu trường → 1002.
  - Chấm xong tạo thông báo `post_graded` / `post_grading_failed`; `get_post` của bài nộp trả thêm `grading_status`, `grading_error`.
- **Test lần cuối (20/12/2026):** media server `unittest` 34 OK · backend Jest 46 suite, 602 test PASS (2 skipped) · frontend Vitest 17 file, 139 test PASS · `tsc --noEmit`, `vite build`, `nest build` đều qua. Đã chạy thật backend + media server GVHMR: đăng ký → bị chặn khi chưa xác minh → xác minh → đăng nhập; đổi mật khẩu làm token cũ hết hiệu lực; nộp video thật ra điểm sau khoảng 70 giây và có thông báo; nộp file giả báo lỗi tiếng Việt và có thông báo. **Lưu ý:** trên máy Dũng, Node thỉnh thoảng tự thoát mã `0xC0000005` khi Vitest mở nhiều worker (mỗi lần một file khác, chạy lại là qua); chưa tìm ra nguyên nhân.

---

## A2. Đối chiếu với `20261_Mô tả tổng quan đề tài-BTL_I.pptx` (sửa thêm 20/12)

- **Đã sửa cho đúng đề:**
  - Tự chèn hashtag khóa học `#khoahoc_<8 ký tự đầu id GV>` và bài tập `#baitap_<8 ký tự đầu id bài mẫu>` vào đầu bài của GV và bài nộp của HV (không nhân đôi khi sửa bài). FE: bấm hashtag để tìm các bài cùng khóa/bài tập. Bài mẫu cũ trong DB local chưa có hashtag và không sửa được nữa vì đã có bài nộp.
  - Bài đăng tối đa 500 từ (`add_post`, `edit_post` → 1004). Khóa học tối đa 500 HV (`set_request_course`, `set_approve_enrollment` → 1009).
  - Chặn giữa GV và HV: HV không còn là người học khóa đó, yêu cầu chờ duyệt cũng bị bỏ.
  - Đăng nhập ở máy khác: máy cũ nhận ngay sự kiện socket `logged_in_elsewhere`, tự thoát và báo ở màn đăng nhập.
- **Sửa/xóa bài (slide 29), làm theo yêu cầu của Dũng:** GV sửa và xóa được bài của mình và bài nộp của HV trong khóa mình (`post.courseId` = id GV); HV chỉ sửa và xóa bài của chính mình. `can_edit` của `get_post` và `get_list_posts` tính theo quy tắc này, FE hiện nút Sửa/Xóa ở mọi nơi hiện bài khi `can_edit = 1`.
  - Bài mẫu đã có HV nộp: vẫn sửa được mô tả, chỉ đổi video mới bị chặn (1010) vì điểm cũ sẽ sai.
  - HV đổi video bài nộp thì điểm cũ và bình luận của bot bị xóa, bài được chấm lại (GVHMR khoảng 70 giây).
  - Admin (`ADMIN_PHONES`) vẫn xóa được mọi bài; GV của khóa khác không sửa/xóa được bài nộp của HV khóa này.
- **Đề nói nhưng bỏ qua theo yêu cầu của Dũng:** ghép hai video thành một file (slide 25), âm push có tiếng nói (slide 31), Firebase/YOLO26x/ViTPose/tối ưu phi lồi (slide 4, 8).

---

## B. Backend còn phải làm (`backend/`)

- [ ] **BUG-09 — phần còn lại.** `GET /videos/:id/stream`, ảnh đại diện và ảnh bìa vẫn tải được không cần token. Chưa ký URL có hạn vì avatar/thumbnail lưu URL thô trong DB và trả ở rất nhiều endpoint, `PostCard` dùng `key={url}` nên URL đổi mỗi lần gọi sẽ làm video tải lại và hỏng video đang xem. Cần nhóm quyết định (có thể là chủ ý). Khách chưa đăng nhập đã không xem được feed.
- [ ] **BUG-11 — thời lượng video.** Backend không kiểm video ≥ 10 s (FE vẫn chặn); cần `ffprobe` hoặc hỏi media server.
- [ ] **BUG-12 — race.** Hai request ghi danh gửi cùng lúc vẫn có thể ra 1001 (vi phạm unique); hiếm.
- [ ] **BUG-14 — gần đúng.** Thông báo "đã gửi tin nhắn" được nhận diện theo thời điểm vì bảng thông báo không lưu id tin; thêm cột id tin nhắn nếu cần chính xác.
- [ ] **Lint backend: khoảng 350 lỗi** (phần lớn `prettier/prettier` có sẵn ở `conversations.service.ts`, `posts.service.ts`, `events.gateway.ts` và các spec; còn lại `curly`, `unbound-method`, `require-await`, `no-floating-promises`). Đã gỡ `prestart*` khỏi `package.json` để `npm start` chạy được; `npm run lint` vẫn báo lỗi. Nên chạy `prettier --write` một lần cho cả nhóm lúc không ai đang sửa file (chưa làm để tránh xung đột merge).
- [ ] **Test API của media server.** Bản cũ có `tests/test_api.py` (upload, tải theo Range, hợp đồng job) nhưng chưa chuyển sang `media-grading-server/tests/` vì `starlette.testclient` đòi gói `httpx2` mà `requirements-dev.txt` không khai báo. Khi thêm gói đó thì lấy lại file bằng `git show 2cc5a24:backend/media-grading-server/tests/test_api.py`.

---

## C. Frontend còn phải làm (`frontend/`)

Không còn lỗi mở. Gợi ý nhỏ, không bắt buộc:

- [ ] Sau khi đổi mật khẩu, token đổi nên khung trang dựng lại và trang hồ sơ tải lại một lần.
- [ ] `GradePanel` vẫn hỏi comment "Hệ thống" để biết trạng thái chấm; có thể đọc `grading_status` của `get_post` (hợp đồng đã có ở BE) để bỏ vòng hỏi này.
- [ ] Frontend chưa có ESLint.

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

## E. Dữ liệu, cấu hình và môi trường local

- [x] **Dữ liệu test trong DB local đã dọn (20/12/2026)** qua `DELETE /it4788/delete_post/:id` và `set_approve_enrollment`. Còn 7 bài chấm bằng GVHMR để demo (2 bài mẫu A, B và 5 bài nộp: 100, 57,76, 100, 80,95, 15,5); tiêu đề còn hậu tố `#e2e-gvhmr3` vì bài mẫu đã có người nộp thì không sửa được. Tài khoản test `0911111111`, `0922222222` còn trong DB (không có API xóa tài khoản cho người dùng thường).
- [ ] **Biến môi trường khi triển khai (đặt trong `backend/.env`, không commit):**
  - `CORS_ORIGINS` — danh sách origin được gọi API, cách nhau bằng dấu phẩy (mặc định `http://localhost:5173,http://localhost:3000`). Chạy `vite preview` (cổng 4173) hoặc mở bằng IP máy thì phải thêm origin tương ứng.
  - `EXPOSE_VERIFY_CODE` — mặc định trả mã xác minh trong response vì chưa có kênh SMS; đặt `false` khi đã có kênh gửi mã.
  - `GRADING_MODE` (`client` hoặc `server`) và `GRADING_ENGINE` của media server (`pose2d`, `gvhmr`, `mock`).
  - Cột `users.verified` cần `npx prisma migrate deploy` (Docker `CMD` đã chạy sẵn lệnh này).
- [ ] **Sau mỗi lần khởi động lại máy:** bật Docker Desktop, `docker start aimotion-postgres aimotion-elasticsearch` (hai container đang `restart=no`; có thể cân nhắc `docker update --restart unless-stopped`), backend `npm run start:dev` (hoặc `npx nest start --watch`), frontend `npm run dev` (chỉ mở bằng `localhost`, không dùng `127.0.0.1`), media server `python -m uvicorn app.main:app --host 127.0.0.1 --port 8000` (thư mục `media-grading-server`, dùng `.venv`).
- [ ] **Chạy GVHMR cần giới hạn bộ nhớ WSL.** Đã tạo `%USERPROFILE%\.wslconfig` (`memory=10GB`, `swap=4GB`) sau khi máy treo vì `vmmemWSL` chiếm 16–19 GB trên máy có giới hạn commit 36,7 GB. Máy khác cần cấu hình tương tự và đóng bớt Chrome khi chấm hàng loạt. Engine mặc định an toàn là `pose2d`. Ổ C hiện còn khoảng 9 GB trống; hết chỗ thì file tạm và swap của WSL là thứ đầu tiên bị ảnh hưởng.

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
| LINT | Khoảng 350 lỗi lint (phần lớn CRLF/prettier có từ trước); `prestart` đã gỡ nên `npm start` không còn bị chặn | Kiểm `endOfLine`, `.prettierrc` (xem mục B) |

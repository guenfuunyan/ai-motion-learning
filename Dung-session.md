# Dung-session – tiếp nhận BE2 (Backend Realtime Stability) và A0.8 (AI 3D)

Ngày: 18/12/2026. Nhánh: `Cong-fix-backend-realtime-stability-v2` (HEAD `636a400`). Mọi thay đổi bên dưới **chưa commit, chưa push** (còn nằm trong working tree).
Cách làm: 1 phiên chính + 2 subagent (Backend trong `backend/`, Frontend trong `frontend/`). Lead tự chạy lại toàn bộ test và đọc diff bảo mật, không chỉ tin báo cáo của subagent.

Quy ước: **VERIFIED** = có lệnh/log chạy thật; **FIXED** = đã sửa và có test, chưa merge; **OPEN** = phát hiện, chưa sửa; **NEED-CONFIRMATION** = cần BE Lead/giảng viên quyết; **BLOCKED**; **NOT TESTED**.

---

## A. Tóm tắt

- **Backend:** build PASS; Jest 40 suites, 507 PASS, 2 skipped, 0 FAIL (đo lại sau khi sửa). Đã vá hai lỗ hổng nặng nhất trong working tree (xem C). Chưa thể kiểm thử trên PostgreSQL thật vì Docker daemon không chạy; mọi kết luận về transaction/concurrency chỉ là đọc code và test mock.
- **Frontend:** typecheck PASS; Vitest 15 files, 121 PASS. Đã nối token vào `/users*` và `delete_post`. Chưa chạy với backend thật.
- **AI 3D:** A0.8 **vẫn BLOCKED**. Không tải weights/SMPL, không chạy inference 3D. Đã đọc license công khai (xem D và `docs/be2/AI3D_ASSET_LICENSE_MATRIX.md`). Theo yêu cầu người dùng đã dựng môi trường GVHMR trong WSL2 (torch + CUDA chạy trên RTX 4070, import OK, chưa nạp model).
- **Rủi ro lớn nhất:**
  1. `GET /users` từng trả `password` (plaintext) và `token` của mọi người không cần đăng nhập, `POST/PATCH/DELETE /users` cũng không có xác thực (đã vá, chờ BE Lead xác nhận hợp đồng).
  2. `get_verify_code` + `check_verify_code` có thể chiếm tài khoản đang đăng xuất không cần mật khẩu (SEC-05/06, kết luận từ đọc code, chưa chạy end-to-end).
  3. Credential Cloudinary thật nằm trong lịch sử `main` cục bộ (chưa thấy trên `origin`), cần rotate.
- **Việc cần xử lý ngay (người, không phải code):** BE Lead xác nhận hợp đồng mới; đặt `ADMIN_PHONES`; quyết định về verifyCode và hash mật khẩu; chủ Cloudinary rotate key.

### Điểm không khớp giữa bàn giao và thực tế

| Bàn giao nói | Thực tế |
|---|---|
| Branch `Cong-fix-backend-realtime-stability` | Không tồn tại. Chỉ có `...-stability-v2` (local và origin). Các commit BE2 (`475d033`, `e459b2d`, `5040cfb`, `636a400`) có đủ ở v2 |
| Backend 414 PASS | Đo được 37 suites / 402 PASS / 2 skipped trước khi sửa (38 suites trong báo cáo A2). Chưa giải thích được chênh 1 suite / 12 test |
| Frontend 68/68 PASS (A2); 84/84 (tài liệu cũ) | Sau `npm ci`: 14 files / 109 PASS trước khi sửa. Ban đầu cả 14 file **không chạy được** vì `socket.io-client` chưa cài |
| BE2-014 "VERIFIED, phải nộp đủ 2 video" | Đề gốc (slide 6) yêu cầu cho phép nộp **1 video**. Hai nguồn mâu thuẫn, chuyển thành NEED-CONFIRMATION |
| Sửa/xóa comment "chưa xác nhận endpoint" | Đề (slide 27) quy định chủ comment không sửa được, chủ bài không xóa được comment: không cần endpoint |
| `main` local | Lệch với `origin/main` (ahead 32, behind 32). Không động tới |

---

## B. Repository

- Remote: `origin` GitHub. Working tree sạch trước khi bắt đầu (chỉ `Dung-session.md` trống chưa track).
- Backend NestJS + Prisma/PostgreSQL (`backend/`), Frontend React/TS/Vite (`frontend/`), Media server FastAPI (có **hai bản khác nhau**: `media-grading-server/` ở gốc và `backend/media-grading-server/`; chưa xác định bản chuẩn).
- Không có checkpoint/weights/SMPL nào được track (`git ls-files`). `backend/media-grading-server/app/gvhmr_runner.py` chỉ là script gọi GVHMR bên ngoài.
- Môi trường cài thêm (bị `.gitignore`): `npm ci` cho `backend/` và `frontend/`; `prisma generate` với `DATABASE_URL` giả `localhost/audit_placeholder` (không kết nối DB).
- Tài liệu: `docs/be2/*` đã có. Thêm mới: `SECURITY_AUDIT.md`, `AI3D_ASSET_LICENSE_MATRIX.md`. `KNOWN_ISSUES.md` và `TEST_REPORT.md` được thêm mục cập nhật 18/12.
- `npm run lint:check`: 306 lỗi, 155 cảnh báo có từ trước (phần lớn prettier/CRLF và `unbound-method` trong test). Vì `prestart` gọi lint nên `npm start` có thể bị chặn; chưa phân loại lỗi do môi trường hay do code.

---

## C. Backend: BE2-REVIEW-01 đến 08

Chi tiết từng dòng và file:dòng: `docs/be2/SECURITY_AUDIT.md`.

| ID | Issue | Severity | Root cause | Evidence | Proposed fix | Status |
|---|---|---|---|---|---|---|
| REVIEW-01 | Credential Cloudinary trong lịch sử Git | P1 | `media.service.ts` từng có `\|\| '<giá trị thật>'` cho cloud name/key/secret | Lead tái lập: có ở `d42b3de`, `1d4c7df` (chỉ trên `main` cục bộ); `7a19c54` trên origin đã bị thay bằng marker `***REMOVED***`; HEAD sạch, `.env.example` trống. `NOI-CODE.md` nói giá trị từng ở repo `beta` (không có trên máy này) | Rotate key/secret (chủ Cloudinary), rà log dùng, quản lý env, bật secret scanning; dọn lịch sử bằng `git filter-repo` nếu BE Lead duyệt. **Chưa làm bước nào, không in giá trị** | OPEN |
| REVIEW-02 | `/users*` và `/delete_post` không xác thực / IDOR | **P0** (`/users`), P1 (`delete_post`) | Controller không có guard; `findAll` select cả `password`, `token`; `deletePost(id)` không biết người gọi | `users.controller.ts`, `posts.controller.ts`; test mới `users.access-control.spec.ts`, `delete-post.spec.ts`; kiểm tra đột biến (bỏ guard) làm 32 test fail | `TokenGuard` nhận thêm `Authorization: Bearer`; `AdminGuard`; bỏ credential khỏi response; chủ bài hoặc admin mới xóa | FIXED, **NEED-CONFIRMATION** (đổi hợp đồng: client cũ gọi không token nhận 401) |
| REVIEW-03 | Quyền Admin | P1 | Không có role admin; signup cho client tự chọn `GV` (đề cho phép), nhưng nhiều route dùng `role==='GV'` như quyền admin | SEC-04: `user_id` của notification, saved search, block list, get_post, get_comment, get_list_posts, get_list_students, get_requested_enrollment, get_list_reports mở cho mọi GV tự đăng ký | Admin = `phonenumber` thuộc `ADMIN_PHONES` (fail-closed khi trống), áp cho `/users*` và `delete_post`. Các route SEC-04 **chưa đổi** | `/users*`, `delete_post` FIXED; SEC-04 NEED-CONFIRMATION |
| REVIEW-04 | Transaction và concurrency | P2 | `$transaction` chỉ ở 4 nơi (chat Serializable, approve enrollment, set_read_notification, set_comment văn bản). `add_post`, `edit_post`, `delete_post`, `regrade_post`, `set_devtoken` ghi nhiều bản ghi ngoài transaction. `like_post` dùng so sánh-và-thử-lại trên mảng `likeIds` (tối đa 8 lần) | SEC-16. Test hiện chỉ mock Prisma | Bọc ghi nhiều bước bằng transaction; test trên PostgreSQL thật khi Docker chạy | OPEN, NOT TESTED trên DB thật |
| REVIEW-05 | Idempotency Socket.IO | P2 | Event `send` ghi `Message` nhưng không có idempotency key hay ack trả `messageId` | SEC-15. `deletemessage` lặp lại vô hại | Client sinh `clientMsgId`, unique `(sender, clientMsgId)`, server trả ack; cần quyết định contract | OPEN / NEED-CONFIRMATION |
| REVIEW-06 | Media cleanup và xử lý lỗi | P2 | Thumbnail dọn tạm trong `finally` (tốt) nhưng không quét lại sau crash; `fetch` không timeout; không có API xóa media; upload multipart không giới hạn dung lượng, chạy trước kiểm token (SEC-08); `main.ts` không có `unhandledRejection` hay `enableShutdownHooks` | SEC-17, SEC-08. Thêm SEC-03: `videoId` công khai chèn được đường dẫn gọi media server kèm API key (đã thử cô lập) | SEC-03 FIXED (whitelist `^[A-Za-z0-9_-]{1,128}$`, 10 test); còn lại OPEN |
| REVIEW-07 | E2E Backend–Frontend | P2 | Chưa có môi trường cô lập | Docker daemon không chạy; không chạy browser E2E | Dựng Docker + dữ liệu demo rồi chạy lại 12 kịch bản E2E | NOT TESTED |
| REVIEW-08 | FCM token và thiết bị | P2 | Dùng endpoint FCM legacy, không đọc lỗi từng token nên token chết không bị xóa; không có chỗ nào xóa `Device`; logout không xóa device; cùng `devToken` có thể còn ở 2 user; FE chưa gọi `set_devtoken` (chỉ gửi UUID thiết bị lúc login) | SEC-14, đọc code FE `shared/session/device.ts` | Xóa/gán lại token khi logout và đổi tài khoản; xóa token khi FCM trả lỗi; chuyển sang FCM HTTP v1 | NEED-CONFIRMATION |

### Phát hiện bổ sung (ngoài 8 mục, cùng nguồn `SECURITY_AUDIT.md`)

| ID | Nội dung | Mức | Trạng thái |
|---|---|---|---|
| SEC-05/06 | `signup` và `get_verify_code` trả `verifyCode` trong response; mã không hết hạn, không giới hạn thử. Tài khoản đang đăng xuất có thể bị chiếm không cần mật khẩu | P0 nếu ngoài demo | NEED-CONFIRMATION (đọc code, chưa chạy) |
| SEC-07 | Mật khẩu lưu và so sánh plaintext, trái yêu cầu "dữ liệu privacy cần mã hóa" (đề slide 33). Đề xuất scrypt/bcrypt, nâng cấp trong suốt khi login thành công | P1 | OPEN |
| SEC-09/10 | `set_comment` nhận `score` từ client và đăng nhân danh SystemBot; `regrade_post` không kiểm role/sở hữu/LOCKED | P1 | NEED-CONFIRMATION |
| SEC-20 | Không giới hạn tần suất login/verify | P2 | OPEN |

---

## D. AI 3D: AI-REVIEW-01 đến 07 (A0.8 = BLOCKED, giữ nguyên)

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

## E. Kết quả test

| Test suite | Previous | Current | Status | Evidence |
|---|---|---|---|---|
| Backend build (`npm run build`) | PASS (A2) | PASS trước và sau khi sửa | VERIFIED | chạy 2 lần |
| Backend Jest `--runInBand` | 38 suites, 414 PASS, 2 skipped | Trước sửa 37 / 402 / 2 skipped; **sau sửa 40 / 507 / 2 skipped, 0 FAIL** | VERIFIED (lệch với báo cáo cũ chưa giải thích) | `npx jest --runInBand --silent`, lead chạy lại sau subagent |
| Backend lint | không báo cáo | 306 lỗi / 155 cảnh báo (có từ trước); file src sửa mới 0 lỗi, `posts.service.ts` giữ nguyên 40 lỗi cũ | VERIFIED số liệu | `npm run lint:check`; số lỗi trước/sau từng file theo subagent |
| Frontend typecheck | không báo cáo | FAIL ban đầu (thiếu `socket.io-client`) → PASS sau `npm ci` và sau sửa | VERIFIED | `npm run typecheck` |
| Frontend Vitest `--maxWorkers=1` | 68 PASS / 9 files (A2); 84/84 (cũ) | Baseline 14 files / 109 PASS; **sau sửa 15 files / 121 PASS** | VERIFIED | lead chạy lại |
| Test kiểm đột biến (bỏ guard, đổi `deletePost` về `auth:false`) | không có | Test mới FAIL đúng chỗ (32 test BE, 4 test FE), đã hoàn nguyên | VERIFIED theo subagent, lead không lặp | báo cáo subagent |
| BE2-015 12/12, BE2-019 18/18, Reconnect 12/12 | PASS | **Không chạy lại** (cần Socket.IO thực/Chrome) | UNVERIFIED hiện tại | Jest `events.gateway.spec`, `post-updates.gateway.spec` PASS chỉ là test mock |
| Media server API 35/35 | PASS | **Không chạy lại** (cần Python env) | UNVERIFIED hiện tại | |
| PostgreSQL transaction/concurrency | NOT TESTED | NOT TESTED | NOT TESTED | Docker daemon không chạy |
| E2E, FCM thật | NOT TESTED | NOT TESTED | NOT TESTED | |

---

## F. Nhật ký thay đổi

Đã đọc: `docs/be2/KNOWN_ISSUES.md`, `TEST_REPORT.md`, `NOI-CODE.md`, đề gốc pptx (47 slide), `backend/src/{auth,users,posts,events,devices,common,main.ts}`, `prisma/schema.prisma`, `frontend/src/{shared,features/admin}`, license công khai của GVHMR, SMPL, 4D-Humans, ViTPose, Ultralytics.

**Backend (subagent BE, lead đã đọc diff):**
- `common/guards/token.guard.ts`: nhận token ở `body.token` hoặc `Authorization: Bearer`.
- `common/guards/admin.guard.ts` (mới): admin = số điện thoại trong `ADMIN_PHONES`; trống thì từ chối tất cả.
- `users/users.controller.ts`, `users.service.ts`: `/users*` yêu cầu `TokenGuard` + `AdminGuard`, bỏ `password`/`token` khỏi mọi response.
- `posts/posts.controller.ts`, `posts.service.ts`, `posts.interfaces.ts`: `delete_post` yêu cầu token; chủ bài hoặc admin; bài không tồn tại, id sai định dạng hoặc xóa song song trả `9992`.
- `posts/media.service.ts`: whitelist `videoId`.
- `.env.example`: thêm `ADMIN_PHONES=`.
- Test: `users.access-control.spec.ts`, `delete-post.spec.ts`, `media-video-id.spec.ts` (mới); `users.controller.spec.ts` (đổi guard override có chủ đích).
- Tài liệu: `docs/be2/SECURITY_AUDIT.md` (mới; lead sửa mục 8 theo kết quả tái lập credential).

**Frontend (subagent FE):**
- `shared/api/http.ts`: `auth: 'header'` gửi `Authorization: Bearer`, không đặt token vào body.
- `features/admin/api.ts`, `shared/posts/api.ts`: `listAccounts`, `setAccountStatus`, `deletePost` dùng `auth: 'header'`.
- Test: `api.test.ts` (+9, hai test cũ đổi có chủ đích), `admin.test.tsx` (mới, 3 test), `setup.ts` ghi thêm `headers`.
- `NOI-CODE.md`: cập nhật bảng ô cắm và mục 9; lead sửa lại cho khớp `ADMIN_PHONES`.

**Lead:** `docs/be2/AI3D_ASSET_LICENSE_MATRIX.md`, `SECURITY_AUDIT.md` mục 8, `KNOWN_ISSUES.md`, `TEST_REPORT.md`, file này.

**Không thực hiện:** không rotate credential, không viết lại lịch sử Git, không migration, không đổi `signup`, không tải model, không chạy inference 3D, không commit, không push.

**Chưa kiểm chứng được:** Nest khởi động thật với `AdminGuard` (DI qua `ConfigModule` có trong `UsersModule` nhưng chỉ test bằng override); hành vi PostgreSQL; media server, Elasticsearch, FCM thật.

---

## G. Việc còn lại

| Priority | Task ID | Task | Dependencies | Effort | Status |
|---|---|---|---|---|---|
| P0 | SEC-05/06 | Bỏ `verifyCode` khỏi response, thêm hết hạn và giới hạn thử, quyết định kênh gửi mã | BE Lead | 0,5–1 ngày | NEED-CONFIRMATION |
| P0 | REVIEW-02 | BE Lead xác nhận hợp đồng mới, đặt `ADMIN_PHONES`, chạy FE với backend mới | BE Lead | 0,5 ngày | chờ |
| P1 | REVIEW-01 | Rotate Cloudinary key/secret; quyết định dọn lịch sử; không push `main` cục bộ | Chủ Cloudinary, BE Lead | 0,5 ngày | OPEN |
| P1 | SEC-07 | Hash mật khẩu, nâng cấp trong suốt khi login | BE Lead | 1 ngày | OPEN |
| P1 | SEC-04/09/10 | Thay "GV như admin" ở các route `user_id`, quyền `set_comment score` và `regrade_post` | BE Lead (quyết định nghiệp vụ) | 1–2 ngày | NEED-CONFIRMATION |
| P1 | SEC-08 | Giới hạn dung lượng upload, kiểm token trước multer | | 0,5 ngày | OPEN |
| P2 | REVIEW-04 | Transaction cho `add_post`/`edit_post`/`delete_post`/`regrade_post`/`set_devtoken`; test trên PostgreSQL thật | Docker chạy | 2 ngày | OPEN |
| P2 | REVIEW-05 | Idempotency key cho event `send` | contract với Nhân | 1 ngày | NEED-CONFIRMATION |
| P2 | REVIEW-08 | Vòng đời FCM token, FE gọi `set_devtoken`, chuyển FCM HTTP v1 | Nhân, Công | 1–2 ngày | NEED-CONFIRMATION |
| P2 | REVIEW-06 | Timeout cho `fetch`, API xóa media, quét `temp_media`, `enableShutdownHooks` | chính sách media | 1 ngày | OPEN |
| P2 | REVIEW-07 | E2E 12 kịch bản, chạy lại BE2-015/019, Reconnect, Media 35/35 | Docker, môi trường | 1–2 ngày | NOT TESTED |
| P3 | LINT | 306 lỗi lint cũ (kiểm tra CRLF/`.prettierrc`/`endOfLine`) | | 0,5 ngày | OPEN |
| — | BE2-014 | Chốt: 1 video hay bắt buộc 2 video (đề slide 6 vs Dương) | Dương, giảng viên | 0 | NEED-CONFIRMATION |
| — | A0.8 | Chỉ mở lại khi 5 điều kiện ở H được đáp ứng | giảng viên | — | **BLOCKED** |

---

## H. Kế hoạch tiếp theo

**Làm ngay được (không cần phê duyệt):**
1. Sửa các lỗi lint nền (kiểm tra cấu hình xuống dòng) để `npm start` không bị chặn.
2. Dựng PostgreSQL bằng Docker (cần bật Docker Desktop) và chạy test transaction thật (REVIEW-04).
3. Thêm giới hạn dung lượng upload và `enableShutdownHooks` (SEC-08, SEC-17) nếu BE Lead đồng ý, vì không đổi contract.

**Cần BE Lead/giảng viên xác nhận:**
- Hợp đồng `/users*`, `delete_post`, `ADMIN_PHONES` (commit này **chưa** nên merge khi chưa xác nhận).
- verifyCode, hash mật khẩu, quyền admin ở các route `user_id`, `score`, `regrade_post`.
- Rotate credential và có viết lại lịch sử Git hay không.
- BE2-014 (1 hay 2 video).

**Bị BLOCKED:** A0.8 và mọi inference 3D. Điều kiện gỡ: (1) giảng viên xác nhận phạm vi và tiêu chí nghiệm thu; (2) quyết định ai đăng ký GVHMR Project Registration; (3) ai tải SMPL/SMPL-X đứng tên cá nhân; (4) kiểm license từng checkpoint và dataset; (5) duyệt phương pháp ground truth.

**Tiêu chí hoàn thành:** mỗi việc ở G chỉ chuyển sang FIXED khi có test chạy thật và lead chạy lại; chuyển sang VERIFIED khi chạy trên hạ tầng thật (PostgreSQL, browser, thiết bị). Backend chưa đủ điều kiện "hoàn thành" theo mục 9.1: còn P0 (SEC-05/06), chưa có kiểm thử PostgreSQL và E2E.

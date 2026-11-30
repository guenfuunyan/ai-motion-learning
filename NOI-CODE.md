# Hướng dẫn nối code (phần của Dũng ↔ Trọng, Nhân, Công)

Phần của Dũng nằm trong `frontend/` (React + TypeScript + Vite). Mọi đường dẫn bên dưới tính từ `frontend/`.

## 1. Cách tìm điểm nối

Mỗi chỗ cần nối có comment dạng `[NOI:<AI>-<SỐ>]` với `<AI>` là `TRONG`, `NHAN`, `CONG`, `CHUNG` (cả nhóm) hoặc `BE` (chờ backend).

```bash
cd frontend
npm run noi             # liệt kê tất cả kèm file:dòng, báo lỗi nếu lệch với tài liệu này
npm run noi -- TRONG    # chỉ phần của Trọng (tương tự NHAN, CONG)
grep -rn "\[NOI:" src   # không cần cài gì
```

Trong VS Code: `Ctrl+Shift+F`, gõ `[NOI:TRONG`.

## 2. Nguyên tắc gộp

1. Trọng/Nhân/Công đặt code của mình vào thư mục riêng, ví dụ `src/features/newsfeed/`, `src/features/chat/`.
2. **Chỉ sửa `src/integration/registry.tsx`** để cắm component/route vào. Kiểu dữ liệu ở `src/integration/contracts.ts`.
3. Lấy đồ dùng chung từ `src/exports.ts` (API client, session, phân quyền, nút like/comment...).
4. Không tự đọc `localStorage` lấy token, không tự viết `fetch` mới: dùng `apiRequest()` / `useSession()`.
5. Nếu ai đã làm trong một project khác: chép thư mục tính năng sang đây, thay lớp gọi API và đọc token bằng hai hàm trên.

Ví dụ `registry.tsx` sau khi nối:

```tsx
import { NewsfeedPage, PostCard } from '../features/newsfeed';
import { ChatButton, ChatPage } from '../features/chat';

export const integration: Integration = {
    homePath: '/feed',
    routes: [
        { path: '/feed', element: <NewsfeedPage />, navLabel: 'Bảng tin' },
        { path: '/chat', element: <ChatPage />, navLabel: 'Tin nhắn' },
    ],
    PostCard,
    ChatButton,
};
```

## 3. Danh sách điểm nối

### Trọng — Newsfeed, bài viết, video

| ID | File | Việc cần làm |
|---|---|---|
| `TRONG-01` | `integration/registry.tsx`, `features/interactions/PostItem.tsx` | Gán `PostCard`. Props: `{ post: PostSummary, actions, extra? }`. **Phải render `actions`** (Like/Comment/Report) và `extra` (nút Nộp bài/Sửa/Xóa). `PostPreview` hiện tại là bản tạm. |
| `TRONG-02` | `integration/registry.tsx`, `features/exercises/ExerciseForm.tsx`, `features/exercises/videoCheck.ts` | Gán `ExerciseForm` nếu uploader của Trọng có preview, tiến độ, đổi trái/phải. Props: `{ exercise?, onDone, onCancel }`. Gọi `createExercise` / `updateExercise` trong `features/exercises/api.ts`. |
| `TRONG-03` | `integration/registry.tsx` | Gán `SubmitExerciseButton({ exercise, teacherId })`. Đã tự hiện khi HV đã được duyệt đang xem bài của GV. Gửi `add_post` với `course_id = teacherId`, `exercise_id = exercise.id`. |
| `TRONG-04` | `integration/registry.tsx` | Gán `EditPostButton({ post, onDone })`. Hiện ở bài của chính mình (chỉ GV vì server chỉ cho GV sửa). |
| `TRONG-05` | `integration/registry.tsx` | Thêm route Newsfeed và đổi `homePath`. |
| `TRONG-06` | `features/profile/ProfilePage.tsx` | **Trùng việc:** cả hai docx đều có trang cá nhân. Dũng đã làm header, role, khóa học, Blocked, quyền sửa. Nếu Trọng làm giao diện kiểu Facebook thì sửa trên file này, đừng tạo trang thứ hai. |
| `TRONG-07` | `shared/posts/normalize.ts`, `shared/posts/api.ts` | Dùng `toPostSummary` / `listPosts` cho Newsfeed để không có hai kiểu dữ liệu bài viết. `get_post` trả dạng khác nữa (`id`, `like`, `comment`): bổ sung vào `normalize.ts`. |
| `TRONG-08` | `features/interactions/PostInteractions.tsx` | Nếu không dùng `PostItem`, đặt `<PostInteractions post={post} />` dưới mỗi bài (kể cả màn chi tiết). |

### Nhân — chat, notification, UI, QA

| ID | File | Việc cần làm |
|---|---|---|
| `NHAN-01` | `shared/ui/index.tsx` | Bản tối thiểu của `AppButton, AppInput, Modal, Loading, ErrorBanner, Notice, EmptyState, OfflineBanner, Avatar, ListStatus, PageHeader`. Thay phần ruột, **giữ tên và props**. Toast/Skeleton/Toggle chưa có. |
| `NHAN-02` | `shared/cache/cache.ts` | Thay bằng cache chung, giữ `readCache`, `writeCache`, `clearCache`. Đăng xuất bắt buộc phải xóa cache. Key đang dùng: `profile:{userId}`, `courses:{userId}`, `courses:all:{userId}`, `reported:{userId}:{postId}`. |
| `NHAN-03` | `shared/api/errors.ts`, `features/auth/validation.ts` | Thông báo lỗi và validation thống nhất: sửa tại đây. |
| `NHAN-04` | `integration/registry.tsx` | Gán `ChatButton({ userId, userName })`. Đã tự **ẩn** khi mình chặn người đó. Chat còn phải tự xử lý trường hợp bị người kia chặn. |
| `NHAN-05` | `integration/registry.tsx` | Gán `BlockButton({ userId, isBlocked, onChanged })`. `set_block` body: `{ userId, type: "0" chặn / "1" bỏ chặn }`. Gọi `onChanged()` để trang cá nhân tải lại. **Chưa gắn thì app không có nút chặn.** |
| `NHAN-06` | `shared/hooks/usePagedList.ts` | Dùng cho notification/hội thoại. Pull-to-refresh: gọi `refresh()`. Hiện mới có nút "Làm mới" / "Tải thêm". |
| `NHAN-07` | `integration/registry.tsx` | Thêm route chat, notification, push settings. |

### Công — FE/BE, AI, realtime

| ID | File | Việc cần làm |
|---|---|---|
| `CONG-01` | `shared/api/http.ts` | Gọi `add_post`, `get_comment`, `regrade_post`, notification qua `apiRequest`. Upload file: `{ multipart: true }` (timeout 180s). Cần % tiến độ upload thì bổ sung `XMLHttpRequest` tại đây. |
| `CONG-02` | `integration/registry.tsx` | Gán `getDeviceToken()` trả token FCM. Nó được gửi làm `devtoken` khi login. Đăng ký thêm qua `set_devtoken { devtype, devtoken }` nếu cần. |
| `CONG-03` | `shared/session/session.ts` | `subscribeSession(s => s ? connect(s) : disconnect())` cho Socket.IO / Firebase. Backend nhận `userId` trong query lúc handshake. |
| `CONG-04` | `shared/permissions/permissions.ts` | Nút "Chấm lại": `<Can action="regrade">`. Comment điểm của SystemBot đã được lọc khỏi phần bình luận (`SYSTEM_BOT_ID` trong `config.ts`) nên màn chấm điểm tự hiển thị. |

### Chung và chờ backend

| ID | File | Ghi chú |
|---|---|---|
| `CHUNG-01` | `shared/theme/colors.ts` | File màu duy nhất. CSS dùng `var(--color-...)`. |
| `CHUNG-02` | `shared/session/session.ts` | Nơi duy nhất giữ token, userId, role, username, avatar. |
| `BE-01` | `features/admin/api.ts` | Khi backend có role/API Admin: đổi các lời gọi ở đây, và đổi `isAdmin()`. |
| `BE-02` | `shared/posts/api.ts` | Khi `delete_post` yêu cầu token: bỏ `auth: false`, gửi token theo cách backend quy định. |

## 4. Backend chạy khác tài liệu docx (cả nhóm cần biết)

Đối chiếu với source `shirosama1111/beta` (commit `0ce6382`). **Mới đọc code, chưa chạy thử với backend thật.**

| Điểm | Thực tế trong code backend |
|---|---|
| Base URL | Có prefix `/it4788`. |
| Field thừa | Bị từ chối (`forbidNonWhitelisted`), trả `1004`. |
| HTTP status | Lỗi có thể đi với 200, 400, 401, 500. Luôn đọc `code`. |
| Tài khoản bị khóa | Mã `9991`. (`9995` là "tài khoản không hợp lệ", docx ghi nhầm là khóa.) |
| Mật khẩu | 6–10 ký tự, chỉ chữ và số. **`Demo@123456` trong docx không dùng được** (ví dụ dùng `Demo123456`). |
| Field bắt buộc ẩn | `login` cần `devtoken`; `signup` cần `uuid`; `check_verify_code` dùng `codeVerify`. |
| Tên field | `get_user_info`, `set_block` dùng `userId`; API khóa học dùng `user_id`. |
| Khóa học | Một khóa = một giảng viên; `course_id` = id GV. `get_list_courses` trả một dòng cho mỗi bài đăng. |
| Bài tập | Không có API riêng; là bài viết của GV. |
| `add_post` | **Bắt buộc đủ 2 video** (docx cho phép 1). HV phải có `course_id` + `exercise_id`. |
| `edit_post` | Chỉ GV, và không sửa được khi đã có HV nộp (`1010`). |
| Dạng bài viết | Danh sách trả `post_id`, `video[]`, `author.username`; không phải `left_video`/`owner` như docx. |
| Phân trang | `index` là số trang; riêng `get_list_reports`, `get_list_blocks` là offset. |
| `get_list_posts` | Đừng gửi `last_id` cùng `index` > 0: bị nhảy cóc bài. |
| `get_list_posts` + `user_id` (người xem là GV) | `can_edit`, `is_liked` bị tính theo người được xem. Tự so `author.id`. Nút like có thể hiển thị sai trạng thái đầu cho tới khi bấm. |
| Danh sách rỗng | Trả `9994`, không phải mảng rỗng. |
| `like_post` | Bật/tắt: gọi lần hai là bỏ like. |
| Bình luận | `set_comment` bắt buộc `index`, `count`. Server không giới hạn 500 ký tự và không chặn người đã block: FE phải làm. |
| Số bình luận | `comment` trong danh sách bài đếm cả comment điểm của hệ thống. |
| Tìm kiếm | Nhận nhưng không lọc theo `category_id`, `duration_*`. Mỗi lần gọi (kể cả tải thêm) lưu một dòng lịch sử. |
| Đăng ký khóa trùng | Trả `1001` ("Can not connect to DB"). Yêu cầu bị từ chối thì bị xóa, không có trạng thái "Rejected" để hỏi lại. |
| Trang cá nhân người khác | Không cho biết yêu cầu đang chờ, chỉ biết đã duyệt hay chưa (`isRelated`). Bị chặn thì trả `9994`. |
| Link video/ảnh | Ghép từ biến `SERVER_URL` của backend; không đặt thì ra `localhost:3000` và máy khác không xem được. |

## 5. Cảnh báo bảo mật backend (nên báo người giữ backend sớm)

Phát hiện khi đọc source, chưa thử khai thác trên server nào:

1. `GET /it4788/users` không cần đăng nhập, trả **mật khẩu (lưu dạng chữ thường, không mã hóa) và token** của mọi tài khoản.
2. `POST /users`, `PATCH /users/:id`, `DELETE /users/:id` không cần đăng nhập.
3. `DELETE /delete_post/:id` không cần đăng nhập.
4. `set_comment` cho mọi người dùng gửi `score`; comment được ghi dưới tên "Hệ thống" → HV tự chấm điểm được.
5. `regrade_post` không kiểm tra role.
6. `src/posts/media.service.ts` ghi cứng API secret Cloudinary trong repo public → nên đổi secret.

Màn Admin đang dựa vào (1)–(3) vì không có route nào khác. FE bỏ `password`/`token` ngay khi nhận, nhưng dữ liệu vẫn đi qua mạng tới trình duyệt. **`VITE_ADMIN_PHONES` chỉ ẩn/hiện giao diện, không bảo vệ gì.**

## 6. Phần chưa làm / giới hạn

- Admin **khóa/mở bài viết**: backend chưa có route, nút đang bị disable.
- Admin duyệt enrollment chỉ được cho yêu cầu gửi tới chính tài khoản đó.
- Sửa mô tả/ảnh bìa (`set_user_info`) và đổi mật khẩu không nằm trong docx của ai.
- Pull-to-refresh bằng cử chỉ: chờ `NHAN-06`.
- Chặn/bỏ chặn, chat, notification, nộp bài, chấm điểm: thuộc người khác, mới có ô cắm.

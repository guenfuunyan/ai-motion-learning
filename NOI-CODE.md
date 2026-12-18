# NOI-CODE: nối code của bạn vào FE của Dũng

Dành cho **Trọng, Nhân, Công**. FE nằm trong `frontend/` (React + TypeScript + Vite). Mọi đường dẫn bên dưới tính từ `frontend/`.

**Mức kiểm chứng:** typecheck, test và xem giao diện với **dữ liệu giả** đúng hình dạng backend. Các ô cắm ở mục 3 có test (`test/slots.test.tsx`). **Chưa chạy với backend thật.**

| Bạn là | Đọc |
|---|---|
| Tất cả | mục 1, 2, 4, 8 |
| Trọng (newsfeed, bài viết, video) | mục 3.1 |
| Nhân (chat, thông báo, UI, QA) | mục 3.2 |
| Công (FE/BE, AI chấm điểm, realtime) | mục 3.3 |

## 1. Chạy và nối trong 4 bước

```bash
git pull
cd frontend
npm install                  # có thư viện mới: @fontsource/be-vietnam-pro, @phosphor-icons/react
cp .env.example .env.local   # sửa VITE_API_URL nếu backend không ở localhost:3000
npm run dev                  # http://localhost:5173
```

1. Đặt code của bạn vào thư mục riêng, ví dụ `src/features/newsfeed/`, `src/features/chat/`, `src/features/grading/`.
2. Lấy đồ dùng chung từ `src/exports.ts` (mục 4).
3. **Cắm vào `src/integration/registry.tsx`.** Đây là file duy nhất nhiều người cùng sửa; chỉ sửa đúng dòng của mình để khỏi xung đột.
4. Chạy `npm run typecheck`, `npm test`, `npm run noi` trước khi push.

**Ba quy tắc:** không tự đọc `localStorage` lấy token · không tự viết `fetch` mới (dùng `apiRequest`) · không đổi tên hay props của component đã có.

## 2. `registry.tsx` sau khi cả ba nối xong (ví dụ)

```tsx
import { BellIcon, ChatsIcon, NewspaperIcon } from '@phosphor-icons/react';
import type { Integration } from './contracts';
import { NewsfeedPage, PostCard, SubmitExerciseButton } from '../features/newsfeed';
import { BlockButton, ChatButton, ChatPage, NotificationsPage } from '../features/chat';
import { getFcmToken } from '../features/realtime';

export const integration: Integration = {
    homePath: '/feed',
    routes: [
        { path: '/feed', element: <NewsfeedPage />, navLabel: 'Bảng tin', navIcon: <NewspaperIcon size={20} aria-hidden /> },
        { path: '/chat', element: <ChatPage />, navLabel: 'Tin nhắn', navIcon: <ChatsIcon size={20} aria-hidden /> },
        { path: '/notifications', element: <NotificationsPage />, navLabel: 'Thông báo', navIcon: <BellIcon size={20} aria-hidden /> },
    ],
    PostCard,
    SubmitExerciseButton,
    ChatButton,
    BlockButton,
    getDeviceToken: getFcmToken,
};
```

- `navLabel` bỏ trống thì route vẫn chạy nhưng không hiện trên thanh điều hướng. `roles: ['GV']` để giới hạn vai trò.
- `navIcon` không bắt buộc. Điện thoại có thanh tab cuộn ngang, nên đặt `navLabel` ngắn (1–2 từ).
- Mọi route trong `routes` đã tự yêu cầu đăng nhập.

## 3. Việc của từng người

### 3.1. Trọng: newsfeed, bài viết, video

| Ô cắm | Props | Hiện ở đâu | Bỏ trống thì |
|---|---|---|---|
| `PostCard` | `{ post, actions, extra? }` | mọi chỗ có bài: bài tập, trang cá nhân, kết quả tìm kiếm, newsfeed dùng `PostItem` | dùng bản tạm trong `features/interactions/PostItem.tsx` |
| `ExerciseForm` | `{ exercise?, onDone, onCancel }` | `/exercises` khi tạo hoặc sửa | dùng form tạm |
| `SubmitExerciseButton` | `{ exercise, teacherId }` | trang cá nhân GV, khi HV đã được duyệt (chưa hiện ở kết quả tìm kiếm) | không có nút nộp |
| `EditPostButton` | `{ post, onDone }` | trang cá nhân của chính mình (chỉ GV, server chỉ cho GV sửa) | link sang `/exercises` |
| `routes`, `homePath` | | điều hướng | app vào `/courses` |

`PostCard` **phải render `actions`** (Thích / Bình luận / Báo cáo, đã làm xong) và `extra` (nút Nộp bài / Sửa / Xóa).

```tsx
import { PostItem, PageHeader, ListStatus, listPosts, usePagedList, useSession, type PostCardProps, type PostSummary } from '../../exports';

export function NewsfeedPage() {
    const { userId } = useSession()!;
    const list = usePagedList({
        key: userId,
        cacheKey: `posts:list:${userId}`,
        fetchPage: (page) => listPosts(page),
        getId: (p: PostSummary) => p.id,
    });
    return (
        <section>
            <PageHeader title="Bảng tin" onRefresh={list.refresh} refreshing={list.loading} />
            {list.items.map((post) => (
                <PostItem key={post.id} post={post} />   // tự dùng PostCard của bạn + gắn sẵn actions
            ))}
            <ListStatus {...list} count={list.items.length} emptyMessage="Chưa có bài viết." onRetry={list.refresh} onLoadMore={list.loadMore} />
        </section>
    );
}

export function PostCard({ post, actions, extra }: PostCardProps) {
    return (
        <article className="card">
            <strong>{post.author.name}</strong>
            <p>{post.described}</p>
            {/* video hai góc của bạn */}
            {extra}
            {actions}
        </article>
    );
}
```

Nộp bài (`add_post` bắt buộc **đủ cả hai video**):

```tsx
import { apiRequest, getDeviceId } from '../../exports';

await apiRequest('add_post', {
    multipart: true,
    body: { device_master: getDeviceId(), course_id: teacherId, exercise_id: exercise.id, left_video: leftFile, right_video: rightFile },
});
```

Đã có sẵn để dùng lại: `createExercise` / `updateExercise` (gọi `add_post` / `edit_post` cho GV), `validateVideo(file)` (tối thiểu `MIN_VIDEO_SECONDS` giây), `toPostSummary` (chuẩn hóa dữ liệu bài).

### 3.2. Nhân: chat, thông báo, chặn, UI, QA

| Ô cắm | Props | Hiện ở đâu | Lưu ý |
|---|---|---|---|
| `ChatButton` | `{ userId, userName }` | trang cá nhân người khác; mỗi dòng trong danh sách học viên / khóa của tôi (`features/courses/StudentList.tsx`) | trang cá nhân tự **ẩn** khi mình chặn người đó; **danh sách không có thông tin chặn**, chat phải tự xử lý |
| `BlockButton` | `{ userId, isBlocked, onChanged }` | trang cá nhân người khác | **chưa cắm thì app không có nút chặn** |
| `routes` | | chat, thông báo, cài đặt push | |

```tsx
import { useState } from 'react';
import { AppButton, apiRequest, errorMessage } from '../../exports';

export function BlockButton({ userId, isBlocked, onChanged }: { userId: string; isBlocked: boolean; onChanged: () => void }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function toggle() {
        setBusy(true);
        setError('');
        try {
            await apiRequest('set_block', { body: { userId, type: isBlocked ? '1' : '0' } }); // '0' chặn, '1' bỏ chặn
            onChanged();                                                                     // để trang cá nhân tải lại
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setBusy(false);
        }
    }
    return (
        <>
            <AppButton variant="danger" loading={busy} onClick={toggle}>{isBlocked ? 'Bỏ chặn' : 'Chặn'}</AppButton>
            {error && <span className="field-error">{error}</span>}
        </>
    );
}
```

`ChatButton` thường chỉ cần điều hướng, ví dụ `navigate(`/chat?partner=${userId}`)`. API chat dùng `partnerId`.

UI chung: `src/shared/ui/index.tsx` là bản **tối thiểu** (`AppButton, AppInput, Modal, Loading, ErrorBanner, Notice, EmptyState, OfflineBanner, Avatar, ListStatus, PageHeader, Brand`). Nếu bạn làm bản đầy đủ thì thay phần ruột, **giữ tên và props**. Toast, Skeleton, Toggle chưa có. Quy ước thiết kế ở `DESIGN.md`.

### 3.3. Công: FE/BE, AI chấm điểm, realtime

| Việc | Nối ở đâu |
|---|---|
| Token push (FCM) | gán `getDeviceToken` trong `registry.tsx`; giá trị được gửi làm `devtoken` khi đăng nhập |
| Đăng ký token sau đăng nhập | `apiRequest('set_devtoken', { body: { devtype: 1, devtoken } })` (`devtype` là **số**) |
| Socket / Firebase theo phiên | `subscribeSession(s => (s ? connect(s) : disconnect()))`; backend nhận `userId` trong query lúc handshake |
| Màn chấm điểm | đặt trong `PostCard` hoặc route riêng; phải **tự gọi `get_comment`** (`getComments` đã lọc mất comment của Hệ thống) |
| Nút "Chấm lại" | `<Can action="regrade">…</Can>`, gọi `apiRequest('regrade_post', { body: { id: postId } })` |
| % tiến độ upload | bổ sung `XMLHttpRequest` trong `src/shared/api/http.ts` |

```ts
import { apiRequest, orIfNoData, SYSTEM_BOT_ID } from '../../exports';

interface GradeComment { comment: string | null; score?: string | null; detail_mistakes?: string | null; poster: { id: string } }

export async function getGrade(postId: string) {
    const data = await orIfNoData(
        apiRequest<{ data: GradeComment[] }>('get_comment', { body: { id: postId, index: '0', count: '20' } }),
        { data: [] },
    );
    const bot = data.data.find((c) => c.poster?.id === SYSTEM_BOT_ID);
    if (!bot) return { status: 'processing' as const };               // hỏi lại sau 10–15 giây
    if (bot.score != null) return { status: 'success' as const, score: bot.score, detail: bot.detail_mistakes };
    return { status: 'failed' as const, message: bot.comment };
}
```

**Sau khi nối nộp bài và chấm điểm:** màn đăng nhập/đăng ký đang cố ý chưa nhắc tới hai việc này. Sửa câu chữ ở `src/features/auth/pages.tsx` và `src/features/auth/SignupForm.tsx`.

## 4. Đồ dùng chung (`import { … } from '../../exports'`)

| Tên | Dùng để |
|---|---|
| `apiRequest(path, { body, multipart?, auth?, method? })` | gọi API: tự thêm prefix, token, timeout, offline; trả về `data`; ném `ApiError` khi `code` khác `1000` |
| `orIfNoData(request, empty)` | backend trả `9994` khi danh sách rỗng: đổi thành giá trị rỗng |
| `errorMessage`, `isCode`, `Code`, `ApiError` | thông báo lỗi tiếng Việt thống nhất |
| `useSession`, `getSession`, `subscribeSession` | `{ token, userId, role, username, avatar, phonenumber }` |
| `can`, `isAdmin`, `Can`, `RoleBadge` | phân quyền HV / GV |
| `usePagedList({ key, fetchPage, getId, cacheKey? })` | tải thêm, làm mới, chống trùng, cache |
| `listPosts`, `deletePost`, `toPostSummary`, `PostItem` | bài viết |
| `PostInteractions`, `LikeButton`, `CommentSection`, `CommentInput`, `ReportModal` | tương tác (`PostInteractions` gồm cả ba) |
| `createExercise`, `updateExercise`, `validateVideo`, `MIN_VIDEO_SECONDS` | bài tập và video |
| `AppButton`, `AppInput`, `Modal`, `PageHeader`, `ListStatus`, `EmptyState`, `ErrorBanner`, `Notice`, `Loading`, `Avatar` | giao diện |
| `formatDateTime` | ngày giờ kiểu Việt Nam |
| `getDeviceId`, `API_URL`, `PAGE_SIZE`, `SYSTEM_BOT_ID` | hằng số và tiện ích |

Giao diện cho khớp: màu lấy từ biến CSS (`--accent-ink`, `--stage`, `--line`…), không viết mã hex · icon `@phosphor-icons/react`, không dùng emoji · video hai góc dùng class `.stage.stage-two` (đang coi `video[0]` là trái, `video[1]` là phải) · danh sách dùng `.sheet` + `.sheet-row`, bài viết và form dùng `.card`.

## 5. Danh sách điểm nối trong code

Mỗi chỗ cần nối có comment `[NOI:<AI>-<SỐ>]`.

```bash
npm run noi             # liệt kê kèm file:dòng, báo lỗi nếu lệch với bảng dưới
npm run noi -- TRONG    # chỉ phần của Trọng (tương tự NHAN, CONG)
```

Trong VS Code: `Ctrl+Shift+F`, gõ `[NOI:TRONG`.

| ID | File (trong `src/`) | Việc cần làm |
|---|---|---|
| `TRONG-01` | `integration/registry.tsx`, `features/interactions/PostItem.tsx` | Gán `PostCard`, render `actions` và `extra`. |
| `TRONG-02` | `integration/registry.tsx`, `features/exercises/ExerciseForm.tsx`, `features/exercises/videoCheck.ts` | Gán `ExerciseForm` nếu uploader của bạn có preview, tiến độ, đổi trái/phải. |
| `TRONG-03` | `integration/registry.tsx` | Gán `SubmitExerciseButton`. |
| `TRONG-04` | `integration/registry.tsx` | Gán `EditPostButton`. |
| `TRONG-05` | `integration/registry.tsx` | Thêm route Newsfeed, đổi `homePath`. |
| `TRONG-06` | `features/profile/ProfilePage.tsx` | **Trùng việc:** cả hai docx đều có trang cá nhân. Dũng đã làm. Muốn đổi thì sửa trên file này, đừng tạo trang thứ hai. |
| `TRONG-07` | `shared/posts/normalize.ts`, `shared/posts/api.ts` | Dùng chung kiểu bài viết. `get_post` trả dạng khác (`id`, `like`, `comment`): bổ sung vào `normalize.ts`. |
| `TRONG-08` | `features/interactions/PostInteractions.tsx` | Nếu không dùng `PostItem`, đặt `<PostInteractions post={post} />` dưới mỗi bài, kể cả màn chi tiết. |
| `NHAN-01` | `shared/ui/index.tsx` | Component chung bản tối thiểu. |
| `NHAN-02` | `shared/cache/cache.ts` | Thay bằng cache chung, giữ `readCache`, `writeCache`, `clearCache`; đăng xuất phải xóa. Key đang dùng: `profile:{userId}`, `courses:{userId}`, `courses:all:{userId}`, `reported:{userId}:{postId}`. |
| `NHAN-03` | `shared/api/errors.ts`, `features/auth/validation.ts` | Thông báo lỗi và validation thống nhất. |
| `NHAN-04` | `integration/registry.tsx` | Gán `ChatButton`. |
| `NHAN-05` | `integration/registry.tsx` | Gán `BlockButton`. |
| `NHAN-06` | `shared/hooks/usePagedList.ts` | Dùng cho thông báo / hội thoại; pull-to-refresh gọi `refresh()`. |
| `NHAN-07` | `integration/registry.tsx` | Thêm route chat, thông báo, cài đặt push. |
| `CONG-01` | `shared/api/http.ts` | Client HTTP chung; upload dùng `multipart: true` (timeout 180s). |
| `CONG-02` | `integration/registry.tsx` | Gán `getDeviceToken`. |
| `CONG-03` | `shared/session/session.ts` | `subscribeSession` để mở / đóng kết nối realtime. |
| `CONG-04` | `shared/permissions/permissions.ts` | Quyền `regrade` cho nút "Chấm lại". |
| `CHUNG-01` | `shared/theme/colors.ts` | File màu duy nhất (10 màu của nhóm). |
| `CHUNG-02` | `shared/session/session.ts` | Nơi duy nhất giữ token và thông tin người dùng. |
| `BE-01` | `features/admin/api.ts` | `/users*` gửi token qua header `Authorization: Bearer` (`auth: 'header'`). FE đã nối sẵn; cần backend bản có guard (đang chờ BE Lead xác nhận) — chưa chạy với backend thật. Khi backend có role Admin riêng: đổi lời gọi ở đây và `isAdmin()`. |
| `BE-02` | `shared/posts/api.ts` | `delete_post` gửi token qua header (`auth: 'header'`); backend chỉ cho chủ bài hoặc admin (số điện thoại trong `ADMIN_PHONES` của backend) xóa. Cùng điều kiện như BE-01: chưa chạy với backend thật. |

## 6. API Dũng đã nối

Mặc định `POST` JSON, `token` nằm **trong body** do `apiRequest` tự gắn (cột "Gửi" không ghi lại). Riêng các dòng ghi "(token qua header)" gửi `Authorization: Bearer <token>` và **không** có `token` trong body (`auth: 'header'` trong `apiRequest`).

| API | Gửi | Hàm (file trong `src/`) |
|---|---|---|
| `signup` (không token) | `phonenumber, password, role, uuid` | `signup` (`features/auth/api.ts`) |
| `get_verify_code` (không token) | `phonenumber` | `getVerifyCode` (như trên) |
| `check_verify_code` (không token) | `phonenumber, codeVerify` | `checkVerifyCode` (như trên) |
| `login` (không token) | `phonenumber, password, devtoken` | `login` (như trên) |
| `logout` | | `logout` (như trên) |
| `change_info_after_signup` (multipart) | `username, avatar?` | `changeInfoAfterSignup` (như trên) |
| `change_password` | `password, newPassword` | `changePassword` (như trên) |
| `get_user_info` | `userId?` | `getProfile` (`features/profile/api.ts`); `checkVerifyCode` cũng gọi để lấy role |
| `set_user_info` (multipart) | `description, coverImage?` | `setProfileDetails` (`features/profile/api.ts`) |
| `get_list_courses` | `index, count` | `listCourses` (`features/courses/api.ts`) |
| `get_list_courses_of_student` | `index, count, user_id` | `listCoursesOfStudent` (như trên) |
| `get_list_students` | `index, count, user_id?` | `listStudents` (như trên) |
| `get_requested_enrollment` | `index, count, user_id?` | `listEnrollmentRequests` (như trên) |
| `set_request_course` | `course_id, user_id` | `requestCourse` (như trên) |
| `set_approve_enrollment` | `user_id, is_accept` | `approveEnrollment` (như trên) |
| `get_list_posts` | `index, count, user_id?` | `listPosts` (`shared/posts/api.ts`) |
| `DELETE delete_post/:id` (token qua header) | | `deletePost` (như trên) |
| `add_post` (multipart) | `described, device_master, course_id, left_video, right_video` | `createExercise` (`features/exercises/api.ts`) |
| `edit_post` (multipart) | `id, described, left_video?, right_video?` | `updateExercise` (như trên) |
| `like_post` | `id` | `likePost` (`features/interactions/api.ts`) |
| `get_comment` | `id, index, count` | `getComments` (như trên), đã lọc comment của "Hệ thống" |
| `set_comment` | `id, comment, index, count` | `addComment` (như trên) |
| `report_post` | `id, subject, details` | `reportPost` (như trên) |
| `search` | `keyword, category_id?, duration_min?, duration_max?, user_id?, index, count` | `search` (`features/search/api.ts`) |
| `get_saved_search` | `index, count` | `getSavedSearches` (như trên) |
| `del_saved_search` | `search_id, all` | `deleteSavedSearch`, `deleteAllSavedSearches` (như trên) |
| `GET users` (token qua header) | | `listAccounts` (`features/admin/api.ts`) |
| `PATCH users/:id` (token qua header) | `status` | `setAccountStatus` (như trên) |
| `get_list_reports` | `index` (offset), `count` | `listReports` (như trên) |

**Chưa nối, thuộc người khác:** `get_post`, `check_new_item` (Trọng) · chat, notification, push settings, `set_block`, `get_list_blocks` (Nhân) · `regrade_post`, `set_devtoken`, kết quả chấm AI, `videos/:id/stream`, realtime (Công).

## 7. Dũng đã làm gì

| Việc | Đường dẫn trên web | Thư mục trong `src/` |
|---|---|---|
| Đăng ký, xác minh, đăng nhập, đăng xuất, hồ sơ + avatar | `/signup`, `/verify`, `/login`, `/complete-profile` | `features/auth/` |
| Token hết hạn / tài khoản khóa → xóa dữ liệu đăng nhập, về login | mọi màn | `shared/api/http.ts`, `App.tsx` |
| Phân quyền HV / GV | mọi màn | `shared/permissions/` |
| Khóa học, đăng ký khóa, duyệt yêu cầu, học viên | `/courses`, `/my-courses`, `/students`, `/requests` | `features/courses/` |
| Quản lý bài tập (GV) | `/exercises` | `features/exercises/` |
| Thích, bình luận, báo cáo | dưới mỗi bài | `features/interactions/` |
| Tìm kiếm và lịch sử | `/search` | `features/search/` |
| Trang cá nhân, trạng thái đã chặn, sửa giới thiệu và ảnh bìa, đổi mật khẩu | `/profile/:userId` | `features/profile/`, `features/auth/ChangePasswordForm.tsx` |
| Quản trị | `/admin` | `features/admin/` |
| Giao diện chung của phần trên | mọi màn | `../DESIGN.md`, `styles.css`, `shared/ui/` |

Sửa giới thiệu / ảnh bìa và đổi mật khẩu không có trong docx của ai; làm theo `thông tin chung/FRONTEND_API_EXAMPLES.md`.

## 8. Backend chạy khác tài liệu (cả nhóm cần biết)

Đối chiếu với source `shirosama1111/beta` (commit `0ce6382`). **Mới đọc code, chưa chạy thử với backend thật.**

### So với `FRONTEND_API_EXAMPLES.md`

| Tài liệu ghi | Thực tế trong code |
|---|---|
| Base URL `http://localhost:3000`, prefix "nếu có" | Có prefix `/it4788` (`main.ts`). |
| Helper kiểm tra `response.ok` | Lỗi có thể đi kèm HTTP 200. Phải đọc `code` (`apiRequest` đã làm). |
| `add_post`: hai video "tùy chọn" | **Bắt buộc đủ cả hai.** |
| `edit_post`: `video_indices` | Chỉ đánh dấu video bị xóa (và phải gửi file thay). Gửi file mới là đủ để thay, không cần field này. |
| `change_info_after_signup`: `height` | Server nhận nhưng **không lưu**. |
| `set_user_info`: `username: 'Tên hiển thị mới'` | `username` chỉ nhận chữ không dấu và `_`: tên tiếng Việt hoặc có khoảng trắng **bị từ chối**. Đổi tên dùng `change_info_after_signup`. |
| `set_user_info`: `link, address, city, country` | Server nhận nhưng **không lưu**; chỉ lưu `username, avatar, coverImage, description`. |
| `change_password` | Mật khẩu mới 6–10 chữ và số; bị từ chối nếu trùng từ 80% trở lên với mật khẩu cũ. |
| `set_block`: `type` "cần đối chiếu" | `'0'` là chặn, `'1'` là bỏ chặn. |

### So với các file docx

| Điểm | Thực tế trong code backend |
|---|---|
| Field thừa | Bị từ chối (`forbidNonWhitelisted`), trả `1004`. |
| HTTP status | Lỗi có thể đi với 200, 400, 401, 500. |
| Tài khoản bị khóa | Mã `9991`. (`9995` là "tài khoản không hợp lệ", docx ghi nhầm là khóa.) |
| Mật khẩu | 6–10 ký tự, chỉ chữ và số. **`Demo@123456` trong docx không dùng được** (dùng `Demo123456`). |
| Field bắt buộc ẩn | `login` cần `devtoken`; `signup` cần `uuid`; `check_verify_code` dùng `codeVerify`. |
| Tên field | `get_user_info`, `set_block` dùng `userId`; API khóa học dùng `user_id`. |
| Khóa học | Một khóa = một giảng viên; `course_id` = id GV. `get_list_courses` trả một dòng cho mỗi bài đăng. |
| Bài tập | Không có API riêng; là bài viết của GV. |
| `add_post` của HV | Phải có `course_id` + `exercise_id`. |
| `edit_post` | Chỉ GV, và không sửa được khi đã có HV nộp (`1010`). |
| Dạng bài viết | Danh sách trả `post_id`, `video[]`, `author.username`; không phải `left_video`/`owner`. |
| Thời gian | `get_list_posts`, `get_post` trả **giây**; bình luận, tìm kiếm, báo cáo, yêu cầu trả ISO. `toPostSummary` đã đổi cho bài viết. |
| Phân trang | `index` là số trang; riêng `get_list_reports`, `get_list_blocks` là offset. |
| `get_list_posts` | Đừng gửi `last_id` cùng `index` > 0: bị nhảy cóc bài. |
| `get_list_posts` + `user_id` (người xem là GV) | `can_edit`, `is_liked` bị tính theo người được xem. Tự so `author.id`. |
| Danh sách rỗng | Trả `9994`, không phải mảng rỗng. |
| `like_post` | Bật/tắt: gọi lần hai là bỏ thích. |
| Bình luận | `set_comment` bắt buộc `index`, `count`. Server không giới hạn 500 ký tự và không chặn người đã block: FE phải làm. |
| Số bình luận | `comment` trong danh sách bài đếm cả comment điểm của hệ thống. |
| Tìm kiếm | Nhận nhưng không lọc theo `category_id`, `duration_*`. Mỗi lần gọi (kể cả tải thêm) lưu một dòng lịch sử. |
| Đăng ký khóa trùng | Trả `1001`. Yêu cầu bị từ chối thì bị xóa, không có trạng thái "Rejected". |
| Trang cá nhân người khác | Không cho biết yêu cầu đang chờ, chỉ biết đã duyệt hay chưa (`isRelated`). Bị chặn thì trả `9994`. |
| Link video/ảnh | Ghép từ biến `SERVER_URL` của backend; không đặt thì ra `localhost:3000`, máy khác không xem được. |

## 9. Cảnh báo bảo mật backend (nên báo người giữ backend sớm)

Phát hiện khi đọc source (bản backend `0ce6382`), chưa thử khai thác trên server nào:

1. `GET /it4788/users` không cần đăng nhập, trả **mật khẩu (không mã hóa) và token** của mọi tài khoản.
2. `POST /users`, `PATCH /users/:id`, `DELETE /users/:id` không cần đăng nhập.
3. `DELETE /delete_post/:id` không cần đăng nhập.
4. `set_comment` cho mọi người dùng gửi `score`; comment được ghi dưới tên "Hệ thống" → HV tự chấm điểm được.
5. `regrade_post` không kiểm tra role.
6. `src/posts/media.service.ts` ghi cứng API secret Cloudinary trong repo public → nên đổi secret.

**Trạng thái phía FE (mục 1–3):** backend bản có guard sẽ bắt buộc đăng nhập cho các route này: `/users*` chỉ admin (số điện thoại nằm trong `ADMIN_PHONES` của backend; GV thường và HV nhận `1009`; thiếu/sai token `9998`; tài khoản khóa `9991`; response không còn `password`/`token`), `delete_post` chỉ chủ bài hoặc admin (người khác nhận `1009`). GV không phải admin vì đề cho tự đăng ký GV. FE đã nối sẵn: `listAccounts`, `setAccountStatus`, `deletePost` gửi `Authorization: Bearer <token>` (`auth: 'header'`), `PATCH users/:id` chỉ có body `{status}`; lỗi `1009` hiện thông báo "Bạn không có quyền…", `9998`/`9991` đưa về đăng nhập như các API khác. **Cần backend bản có guard (đang chờ BE Lead xác nhận) — chưa chạy với backend thật.** Chạy FE này với backend cũ (chưa guard) thì header bị bỏ qua và lỗ hổng (1)–(3) vẫn còn.

Màn Quản trị dùng các route `/users*` vì không có route nào khác. FE vẫn bỏ `password`/`token` ngay khi nhận (phòng backend cũ). **`VITE_ADMIN_PHONES` chỉ ẩn/hiện giao diện**: chốt chặn thật là `ADMIN_PHONES` ở backend. Hai danh sách phải giống nhau; backend để trống thì không ai vào được màn Quản trị.

## 10. Chưa làm / giới hạn

- Quản trị **khóa/mở bài viết**: backend chưa có route, nút đang bị tắt.
- Quản trị duyệt đăng ký khóa chỉ được cho yêu cầu gửi tới chính tài khoản đó.
- Pull-to-refresh bằng cử chỉ: chờ `NHAN-06`.
- Chặn/bỏ chặn, chat, thông báo, nộp bài, chấm điểm: thuộc người khác, mới có ô cắm.
- Trang cá nhân hiển thị "Đã chặn" thay cho chữ "Blocked" trong `Dũng.docx`.
- Chưa thử trên điện thoại thật, iOS Safari, Firefox hay trình đọc màn hình.

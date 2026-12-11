// =====================================================================================
// FILE DUY NHẤT CẦN SỬA KHI GỘP CODE (phần "cắm thêm").
// Import component của bạn rồi gán vào đúng ô. Ô bỏ trống -> app dùng bản tạm hoặc ẩn nút.
// Tìm mọi điểm nối:  grep -rn "\[NOI:" src      hoặc   npm run noi
// =====================================================================================
import { NewspaperIcon } from '@phosphor-icons/react';
import { ExerciseForm } from '../features/exercises/ExerciseForm';
import { SubmitExerciseButton } from '../features/exercises/SubmitExerciseButton';
import { EditPostButton } from '../features/newsfeed/ExerciseEditor';
import { NewsfeedPage } from '../features/newsfeed/NewsfeedPage';
import { PostCard } from '../features/newsfeed/PostCard';
import { PostDetailPage } from '../features/newsfeed/PostDetailPage';
import type { Integration } from './contracts';

export const integration: Integration = {
    // [NOI:TRONG-05] Bảng tin là trang chính sau đăng nhập.
    homePath: '/feed',

    routes: [
        { path: '/feed', element: <NewsfeedPage />, navLabel: 'Bảng tin', navIcon: <NewspaperIcon size={20} aria-hidden /> },
        { path: '/posts/:postId', element: <PostDetailPage /> },
        // [NOI:NHAN-07] { path: '/chat', element: <ChatPage />, navLabel: 'Tin nhắn' },
        // [NOI:NHAN-07] { path: '/notifications', element: <NotificationsPage />, navLabel: 'Thông báo' },
        // [NOI:NHAN-07] { path: '/settings', element: <PushSettingsPage />, navLabel: 'Cài đặt' },
    ],

    // [NOI:TRONG-01] Thẻ bài viết dùng chung trong bảng tin, chi tiết, hồ sơ và tìm kiếm.
    PostCard,
    // [NOI:TRONG-02] Form đăng/sửa dùng chung trình chọn video.
    ExerciseForm,
    // [NOI:TRONG-03] SubmitExerciseButton: nút "Nộp bài" (add_post có exercise_id).
    SubmitExerciseButton,
    // [NOI:TRONG-04] EditPostButton: nút "Sửa bài" ở trang cá nhân.
    EditPostButton,

    // [NOI:NHAN-04] ChatButton: nút "Nhắn tin".
    ChatButton: undefined,
    // [NOI:NHAN-05] BlockButton: nút "Chặn / Bỏ chặn" (set_block).
    BlockButton: undefined,

    // [NOI:CONG-02] getDeviceToken: token thật của Firebase.
    getDeviceToken: undefined,
};

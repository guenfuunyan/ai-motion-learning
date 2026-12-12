// =====================================================================================
// FILE DUY NHẤT CẦN SỬA KHI GỘP CODE (phần "cắm thêm").
// Import component của bạn rồi gán vào đúng ô. Ô bỏ trống -> app dùng bản tạm hoặc ẩn nút.
// Tìm mọi điểm nối:  grep -rn "\[NOI:" src      hoặc   npm run noi
// =====================================================================================
import { BellIcon, ChatsIcon, GearIcon, NewspaperIcon } from '@phosphor-icons/react';
import { BlockButton, ChatButton, ChatPage } from '../features/chat';
import { ExerciseForm } from '../features/exercises/ExerciseForm';
import { SubmitExerciseButton } from '../features/exercises/SubmitExerciseButton';
import { EditPostButton } from '../features/newsfeed/ExerciseEditor';
import { NewsfeedPage } from '../features/newsfeed/NewsfeedPage';
import { PostCard } from '../features/newsfeed/PostCard';
import { PostDetailPage } from '../features/newsfeed/PostDetailPage';
import { NotificationsPage } from '../features/notifications';
import { PushSettingsPage } from '../features/settings';
import type { Integration } from './contracts';

export const integration: Integration = {
    // [NOI:TRONG-05] Bảng tin là trang chính sau đăng nhập.
    homePath: '/feed',

    routes: [
        { path: '/feed', element: <NewsfeedPage />, navLabel: 'Bảng tin', navIcon: <NewspaperIcon size={20} aria-hidden /> },
        { path: '/posts/:postId', element: <PostDetailPage /> },
        // [NOI:NHAN-07] Tin nhắn 1-1.
        { path: '/chat', element: <ChatPage />, navLabel: 'Tin nhắn', navIcon: <ChatsIcon size={20} aria-hidden /> },
        // [NOI:NHAN-07] Danh sách thông báo.
        { path: '/notifications', element: <NotificationsPage />, navLabel: 'Thông báo', navIcon: <BellIcon size={20} aria-hidden /> },
        // [NOI:NHAN-07] Cài đặt thông báo đẩy và danh sách đã chặn.
        { path: '/settings', element: <PushSettingsPage />, navLabel: 'Cài đặt', navIcon: <GearIcon size={20} aria-hidden /> },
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
    ChatButton,
    // [NOI:NHAN-05] BlockButton: nút "Chặn / Bỏ chặn" (set_block).
    BlockButton,

    // [NOI:CONG-02] getDeviceToken: token thật của Firebase.
    getDeviceToken: undefined,
};

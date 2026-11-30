// =====================================================================================
// FILE DUY NHẤT CẦN SỬA KHI GỘP CODE (phần "cắm thêm").
// Import component của bạn rồi gán vào đúng ô. Ô bỏ trống -> app dùng bản tạm hoặc ẩn nút.
// Tìm mọi điểm nối:  grep -rn "\[NOI:" src      hoặc   npm run noi
// =====================================================================================
import type { Integration } from './contracts';

export const integration: Integration = {
    // [NOI:TRONG-05] Newsfeed: thêm route '/feed' bên dưới rồi đổi homePath thành '/feed'.
    homePath: '/courses',

    routes: [
        // [NOI:TRONG-05] { path: '/feed', element: <NewsfeedPage />, navLabel: 'Bảng tin' },
        // [NOI:NHAN-07] { path: '/chat', element: <ChatPage />, navLabel: 'Tin nhắn' },
        // [NOI:NHAN-07] { path: '/notifications', element: <NotificationsPage />, navLabel: 'Thông báo' },
        // [NOI:NHAN-07] { path: '/settings', element: <PushSettingsPage />, navLabel: 'Cài đặt' },
    ],

    // [NOI:TRONG-01] PostCard: PostCard,
    PostCard: undefined,
    // [NOI:TRONG-02] ExerciseForm: form đăng/sửa dùng uploader video của Trọng.
    ExerciseForm: undefined,
    // [NOI:TRONG-03] SubmitExerciseButton: nút "Nộp bài" (add_post có exercise_id).
    SubmitExerciseButton: undefined,
    // [NOI:TRONG-04] EditPostButton: nút "Sửa bài" ở trang cá nhân.
    EditPostButton: undefined,

    // [NOI:NHAN-04] ChatButton: nút "Nhắn tin".
    ChatButton: undefined,
    // [NOI:NHAN-05] BlockButton: nút "Chặn / Bỏ chặn" (set_block).
    BlockButton: undefined,

    // [NOI:CONG-02] getDeviceToken: token thật của Firebase.
    getDeviceToken: undefined,
};

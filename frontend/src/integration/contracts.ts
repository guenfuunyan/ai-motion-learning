// Hợp đồng giữa phần của Dũng và code của Trọng / Nhân / Công. Xem NOI-CODE.md ở gốc repo.
import type { ComponentType, ReactNode } from 'react';
import type { PostSummary, Role } from '../shared/api/types';

export interface PostCardProps {
    post: PostSummary;
    /** Thanh Like / Bình luận / Báo cáo của Dũng. PostCard phải render nó. */
    actions: ReactNode;
    /** Nút riêng theo ngữ cảnh (nộp bài, sửa, xóa...). */
    extra?: ReactNode;
    /** Menu "…" ở góc phải đầu thẻ (sửa, xóa). */
    menu?: ReactNode;
}

export interface ExerciseFormProps {
    /** Có giá trị khi đang sửa bài tập. */
    exercise?: PostSummary;
    onDone: () => void;
    onCancel: () => void;
}

export interface ExtraRoute {
    path: string;
    element: ReactNode;
    /** Có thì hiện trên thanh điều hướng. */
    navLabel?: string;
    /** Icon đi cùng navLabel, ví dụ <BellIcon size={20} aria-hidden /> từ @phosphor-icons/react. */
    navIcon?: ReactNode;
    /** Bỏ trống = mọi role đã đăng nhập. */
    roles?: Role[];
}

export interface Integration {
    homePath: string;
    routes: ExtraRoute[];
    PostCard?: ComponentType<PostCardProps>;
    ExerciseForm?: ComponentType<ExerciseFormProps>;
    SubmitExerciseButton?: ComponentType<{ exercise: PostSummary; teacherId: string }>;
    EditPostButton?: ComponentType<{ post: PostSummary; onDone: () => void }>;
    ChatButton?: ComponentType<{ userId: string; userName: string }>;
    BlockButton?: ComponentType<{ userId: string; isBlocked: boolean; onChanged: () => void }>;
    /** Trả device/push token thật (FCM...). Bỏ trống thì dùng id ngẫu nhiên của trình duyệt. */
    getDeviceToken?: () => string | undefined | Promise<string | undefined>;
}

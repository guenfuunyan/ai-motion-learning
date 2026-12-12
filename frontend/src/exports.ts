// Những thứ phần của Dũng cung cấp cho Trọng / Nhân / Công. Import từ đây cho gọn.
export { apiRequest, orIfNoData } from './shared/api/http';
export { ApiError, Code, errorMessage, isCode } from './shared/api/errors';
export type { Role, UserBrief, PostSummary, Comment, Page } from './shared/api/types';
export { getSession, useSession, subscribeSession, type Session } from './shared/session/session';
export { getDeviceId } from './shared/session/device';
export { can, isAdmin, type Action } from './shared/permissions/permissions';
export { Can, RoleBadge } from './shared/permissions/RoleBadge';
export { usePagedList } from './shared/hooks/usePagedList';
export { toPostSummary, type RawPost } from './shared/posts/normalize';
export { listPosts, deletePost } from './shared/posts/api';
export { PostInteractions, interactionBlockReason } from './features/interactions/PostInteractions';
export { LikeButton } from './features/interactions/LikeButton';
export { CommentInput, validateComment } from './features/interactions/CommentInput';
export { CommentSection } from './features/interactions/CommentSection';
export { ReportModal } from './features/interactions/ReportModal';
export { PostItem } from './features/interactions/PostItem';
export { createExercise, updateExercise, type ExerciseInput } from './features/exercises/api';
export { validateVideo, MIN_VIDEO_SECONDS } from './features/exercises/videoCheck';
export {
    AppButton,
    AppInput,
    Avatar,
    Badge,
    ConfirmDialog,
    EmptyState,
    ErrorBanner,
    ListStatus,
    Loading,
    LoadMoreFooter,
    Modal,
    Notice,
    PageHeader,
    PullToRefresh,
    Skeleton,
    Toggle,
    showToast,
    type BadgeVariant,
    type ToastVariant,
} from './shared/ui';
export { readCache, writeCache, removeCache, clearCache } from './shared/cache/cache';
export { formatDateTime } from './shared/format/date';
export { SYSTEM_BOT_ID, PAGE_SIZE, API_URL } from './config';
export type { PostCardProps, ExerciseFormProps, ExtraRoute, Integration } from './integration/contracts';

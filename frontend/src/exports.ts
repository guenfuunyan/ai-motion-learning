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
export type { PostCardProps, ExerciseFormProps, ExtraRoute, Integration } from './integration/contracts';

import { useState, type ReactNode } from 'react';
import { integration } from '../../integration/registry';
import type { PostSummary } from '../../shared/api/types';
import { ManagePost } from '../newsfeed/ManagePost';
import { PostCard } from '../newsfeed/PostCard';
import { PostInteractions } from './PostInteractions';
import { usePostUpdates } from './usePostUpdates';
import './interactions.css';

/** manage: hiện nút Sửa/Xóa khi server cho phép (canEdit). Trang tự có nút riêng thì truyền false. */
export function PostItem({ post, extra, manage = true, onDeleted }: { post: PostSummary; extra?: ReactNode; manage?: boolean; onDeleted?: () => void }) {
    const Card = integration.PostCard ?? PostCard;
    const live = usePostUpdates(post);
    const [gone, setGone] = useState(false);
    if (gone) return null;

    const shown = live.post;
    const hidden = shown.isBlocked || shown.banned;
    const owner = manage && shown.canEdit && !hidden
        ? <ManagePost post={shown} onEdited={() => void live.refresh()} onDeleted={() => { setGone(true); onDeleted?.(); }} />
        : undefined;
    return <Card post={shown} extra={hidden || (!extra && !owner) ? undefined : <>{extra}{owner}</>}
        actions={<PostInteractions post={shown} onRefresh={live.refresh} />} />;
}

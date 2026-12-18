import type { ReactNode } from 'react';
import { integration } from '../../integration/registry';
import type { PostSummary } from '../../shared/api/types';
import { PostCard } from '../newsfeed/PostCard';
import { PostInteractions } from './PostInteractions';
import { usePostUpdates } from './usePostUpdates';
import './interactions.css';

export function PostItem({ post, extra }: { post: PostSummary; extra?: ReactNode }) {
    const Card = integration.PostCard ?? PostCard;
    const live = usePostUpdates(post);
    return <Card post={live.post} extra={live.post.isBlocked || live.post.banned ? undefined : extra}
        actions={<PostInteractions post={live.post} onRefresh={live.refresh} />} />;
}

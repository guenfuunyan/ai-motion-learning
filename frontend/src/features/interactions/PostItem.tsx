import type { ReactNode } from 'react';
import { integration } from '../../integration/registry';
import type { PostSummary } from '../../shared/api/types';
import { PostCard } from '../newsfeed/PostCard';
import { PostInteractions } from './PostInteractions';
import './interactions.css';

export function PostItem({ post, extra }: { post: PostSummary; extra?: ReactNode }) {
    const Card = integration.PostCard ?? PostCard;
    return <Card post={post} extra={extra} actions={<PostInteractions post={post} />} />;
}

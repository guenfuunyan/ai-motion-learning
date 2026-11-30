// [NOI:TRONG-01] PostPreview chỉ là bản TẠM. Khi Trọng gán integration.PostCard thì app tự dùng PostCard thật.
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { integration } from '../../integration/registry';
import type { PostCardProps } from '../../integration/contracts';
import type { PostSummary } from '../../shared/api/types';
import { RoleBadge } from '../../shared/permissions/RoleBadge';
import { Avatar } from '../../shared/ui';
import { PostInteractions } from './PostInteractions';

function PostPreview({ post, actions, extra }: PostCardProps) {
    return (
        <article className="card post">
            <header className="row">
                <Avatar src={post.author.avatar} name={post.author.name} />
                <div>
                    <Link to={`/profile/${post.author.id}`}>
                        <strong>{post.author.name}</strong>
                    </Link>{' '}
                    <RoleBadge role={post.author.role} />
                    {post.created && <small>{new Date(post.created).toLocaleString('vi-VN')}</small>}
                </div>
            </header>
            {post.described && <p className="described">{post.described}</p>}
            {post.videos.length > 0 && (
                <div className={`videos ${post.videos.length > 1 ? 'two' : ''}`}>
                    {post.videos.map((video) => (
                        <video key={video.url} src={video.url} poster={video.thumb || undefined} controls preload="metadata" />
                    ))}
                </div>
            )}
            {extra}
            {actions}
        </article>
    );
}

export function PostItem({ post, extra }: { post: PostSummary; extra?: ReactNode }) {
    const Card = integration.PostCard ?? PostPreview;
    return <Card post={post} extra={extra} actions={<PostInteractions post={post} />} />;
}

// [NOI:TRONG-01] PostPreview chỉ là bản TẠM. Khi Trọng gán integration.PostCard thì app tự dùng PostCard thật.
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { integration } from '../../integration/registry';
import type { PostCardProps } from '../../integration/contracts';
import type { PostSummary } from '../../shared/api/types';
import { RoleBadge } from '../../shared/permissions/RoleBadge';
import { Avatar } from '../../shared/ui';
import { formatDateTime } from '../../shared/format/date';
import { PostInteractions } from './PostInteractions';
import './interactions.css';

/** video[0] là góc trái, video[1] là góc phải (video_indices trong docx). */
const ANGLES = ['Góc trái', 'Góc phải'];

function PostPreview({ post, actions, extra }: PostCardProps) {
    const twoAngles = post.videos.length > 1;
    const created = formatDateTime(post.created);
    return (
        <article className="card post">
            <header className="post-head">
                <Avatar src={post.author.avatar} name={post.author.name} />
                <div className="person-text">
                    <span className="post-author">
                        <Link to={`/profile/${post.author.id}`}>
                            <strong>{post.author.name}</strong>
                        </Link>
                        <RoleBadge role={post.author.role} />
                    </span>
                    {created && (
                        <small>
                            <time dateTime={post.created}>{created}</time>
                        </small>
                    )}
                </div>
            </header>
            {post.described && <p className="described">{post.described}</p>}
            {post.videos.length > 0 && (
                <div className={twoAngles ? 'stage stage-two' : 'stage'}>
                    {post.videos.map((video, i) => (
                        <div className="stage-half" key={video.url}>
                            {twoAngles && ANGLES[i] && <span className="stage-label">{ANGLES[i]}</span>}
                            <video
                                src={video.url}
                                poster={video.thumb || undefined}
                                controls
                                playsInline
                                preload="metadata"
                                aria-label={`Video ${twoAngles && ANGLES[i] ? `${ANGLES[i].toLowerCase()} ` : ''}của ${post.author.name}`}
                            />
                        </div>
                    ))}
                </div>
            )}
            {extra && <div className="post-extra">{extra}</div>}
            {actions}
        </article>
    );
}

export function PostItem({ post, extra }: { post: PostSummary; extra?: ReactNode }) {
    const Card = integration.PostCard ?? PostPreview;
    return <Card post={post} extra={extra} actions={<PostInteractions post={post} />} />;
}

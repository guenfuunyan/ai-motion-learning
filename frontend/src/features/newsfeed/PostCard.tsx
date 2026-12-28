import { useEffect, useRef, useState } from 'react';
import { Link, useMatch } from 'react-router-dom';
import type { PostCardProps } from '../../integration/contracts';
import { formatDateTime, formatRelative } from '../../shared/format/date';
import { RoleBadge } from '../../shared/permissions/RoleBadge';
import { AppButton, Avatar } from '../../shared/ui';
import './newsfeed.css';

const ANGLES = ['Góc trái', 'Góc phải'];

// split với nhóm bắt: phần tử lẻ là hashtag. Bấm vào để xem các bài cùng khóa học / bài tập.
function LinkedText({ text }: { text: string }) {
    return <>{text.split(/(#[\p{L}\p{N}_]+)/gu).map((part, i) => i % 2
        ? <Link key={i} to={`/search?q=${encodeURIComponent(part)}`}>{part}</Link>
        : part)}</>;
}

function PostText({ text }: { text: string }) {
    const paragraph = useRef<HTMLParagraphElement>(null);
    const [expanded, setExpanded] = useState(false);
    const [overflowing, setOverflowing] = useState(false);

    useEffect(() => {
        const element = paragraph.current;
        if (!element || expanded) return;
        const measure = () => setOverflowing(element.scrollHeight > element.clientHeight);
        measure();
        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, [expanded, text]);

    return (
        <>
            <p ref={paragraph} className={expanded ? 'described' : 'described post-clamped'}><LinkedText text={text} /></p>
            {!expanded && overflowing && <AppButton variant="link" onClick={() => setExpanded(true)}>Xem thêm</AppButton>}
        </>
    );
}

export function PostCard({ post, actions, extra, menu }: PostCardProps) {
    const detail = useMatch('/posts/:postId');
    const created = formatDateTime(post.created);
    const twoAngles = post.videos.length > 1;
    const time = created && <time dateTime={post.created} title={created}>{formatRelative(post.created)}</time>;

    return (
        <article className="card post">
            <header className="post-head">
                <Avatar src={post.author.avatar} name={post.author.name} />
                <div className="person-text">
                    <span className="post-author">
                        {post.author.id
                            ? <Link to={`/profile/${encodeURIComponent(post.author.id)}`}><strong>{post.author.name}</strong></Link>
                            : <strong>{post.author.name}</strong>}
                        <RoleBadge role={post.author.role} />
                    </span>
                    <small>
                        {detail?.params.postId === post.id || !post.id
                            ? time
                            : <Link to={`/posts/${encodeURIComponent(post.id)}`} aria-label={created ? `Xem bài viết đăng lúc ${created}` : 'Xem bài viết'}>{time || 'Xem bài viết'}</Link>}
                    </small>
                </div>
                {menu}
            </header>
            {post.described && <PostText text={post.described} />}
            {post.videos.length > 0 && (
                <div className={twoAngles ? 'stage stage-two' : 'stage'}>
                    {post.videos.map((video, index) => (
                        <div className="stage-half" key={`${index}:${video.url}`}>
                            {twoAngles && ANGLES[index] && <span className="stage-label">{ANGLES[index]}</span>}
                            <video
                                src={video.url}
                                poster={video.thumb || undefined}
                                controls
                                playsInline
                                preload="metadata"
                                aria-label={twoAngles ? `Video ${ANGLES[index]?.toLowerCase() ?? index + 1}` : 'Video động tác'}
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

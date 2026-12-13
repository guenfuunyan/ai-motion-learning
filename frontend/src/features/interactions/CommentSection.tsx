// Theo quy tắc: không có nút sửa/xóa bình luận.
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, Code } from '../../shared/api/errors';
import type { Comment } from '../../shared/api/types';
import { writeCache } from '../../shared/cache/cache';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { accessLost, invalidatePosts, postKeys } from '../../shared/posts/cache';
import { getSession, useSession } from '../../shared/session/session';
import { Avatar, ListStatus } from '../../shared/ui';
import { addComment, getComments, type CommentPage } from './api';
import { CommentInput } from './CommentInput';
import { formatDateTime } from '../../shared/format/date';
import './interactions.css';

const URL_PATTERN = /(https?:\/\/[^\s]+)/g;

function Linkified({ text }: { text: string }) {
    return (
        <>
            {text.split(URL_PATTERN).map((part, i) =>
                i % 2 ? (
                    <a key={i} href={part} target="_blank" rel="noreferrer noopener">
                        {part}
                    </a>
                ) : (
                    part
                ),
            )}
        </>
    );
}

export function CommentSection({ postId, disabledReason, onAdded }: {
    postId: string;
    disabledReason?: string;
    onAdded?: () => void;
}) {
    const { userId } = useSession()!;
    const { comments } = postKeys(userId, postId);
    const [blocked, setBlocked] = useState(false);
    const cache = useRef<Comment[]>([]);

    async function load(request: Promise<CommentPage>) {
        try {
            const page = await request;
            if (getSession()?.userId !== userId) throw new ApiError(Code.TOKEN_INVALID);
            if (page.isBlocked) throw new ApiError(Code.NOT_ACCESS);
            setBlocked(false);
            return page;
        } catch (e) {
            if (accessLost(e)) {
                invalidatePosts(userId, postId);
                setBlocked(true);
            }
            throw e;
        }
    }

    const list = usePagedList({
        key: comments,
        cacheKey: comments,
        getId: (c: Comment) => c.id,
        fetchPage: (page) => load(getComments(postId, page)),
    });
    cache.current = list.items;

    async function send(text: string) {
        const result = await load(addComment(postId, text));
        if (getSession()?.userId !== userId) return;
        writeCache(comments, result.items);
        onAdded?.();
        // Server trả trang mới nhất: đưa lên đầu, giữ các trang cũ đã tải
        const ids = new Set(result.items.map((c) => c.id));
        list.setItems([...result.items, ...cache.current.filter((c) => !ids.has(c.id))]);
    }

    const reason = disabledReason || (blocked ? 'Không thể bình luận vào bài viết này.' : list.loading ? 'Đang tải bình luận…' : '');

    return (
        <div className="comments">
            <CommentInput onSubmit={send} disabledReason={reason} />
            <ul className="list comment-list">
                {!blocked && list.items.map((c) => {
                    const created = formatDateTime(c.created);
                    return (
                        <li key={c.id} className="comment">
                            <Avatar src={c.poster.avatar} name={c.poster.name} size={32} />
                            <div className="comment-body">
                                <div className="comment-meta">
                                    <Link to={`/profile/${c.poster.id}`}>
                                        <strong>{c.poster.name || 'Người dùng'}</strong>
                                    </Link>
                                    {created && <time dateTime={c.created}>{created}</time>}
                                </div>
                                <p>
                                    <Linkified text={c.text} />
                                </p>
                            </div>
                        </li>
                    );
                })}
            </ul>
            <ListStatus
                {...list}
                count={blocked ? 0 : list.items.length}
                hasMore={!blocked && list.hasMore}
                emptyMessage={reason ? 'Chưa có bình luận.' : 'Chưa có bình luận. Hãy viết bình luận đầu tiên.'}
                onRetry={list.refresh}
                onLoadMore={list.loadMore}
            />
        </div>
    );
}

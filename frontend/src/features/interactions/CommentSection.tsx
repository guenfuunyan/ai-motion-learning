// Theo quy tắc: không có nút sửa/xóa bình luận.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, Code } from '../../shared/api/errors';
import type { Comment } from '../../shared/api/types';
import { writeCache } from '../../shared/cache/cache';
import { mergeById, usePagedList } from '../../shared/hooks/usePagedList';
import { accessLost, invalidatePosts, postKeys } from '../../shared/posts/cache';
import { getSession, getSessionRevision, useSession } from '../../shared/session/session';
import { Avatar, ListStatus } from '../../shared/ui';
import { addComment, getComments, type CommentPage } from './api';
import { CommentInput } from './CommentInput';
import { formatDateTime, formatRelative } from '../../shared/format/date';
import { PAGE_SIZE } from '../../config';
import { useRealtimeEvent } from '../realtime';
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
    const { userId, token } = useSession()!;
    const sessionRevision = getSessionRevision();
    const { comments } = postKeys(userId, postId);
    const [blocked, setBlocked] = useState(false);
    const cache = useRef<Comment[]>([]);
    const mounted = useRef(false);
    const readRevision = useRef(0);
    const sessionMatches = () => sessionRevision === getSessionRevision() && getSession()?.userId === userId && getSession()?.token === token;
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    async function load(request: Promise<CommentPage>, revision?: number) {
        const currentRead = () => mounted.current && (revision === undefined || revision === readRevision.current);
        try {
            const page = await request;
            if (!sessionMatches()) throw new ApiError(Code.TOKEN_INVALID);
            if (page.isBlocked) throw new ApiError(Code.NOT_ACCESS);
            if (currentRead()) setBlocked(false);
            return page;
        } catch (e) {
            if (sessionMatches() && currentRead() && accessLost(e)) {
                invalidatePosts(userId, postId);
                setBlocked(true);
            }
            throw e;
        }
    }

    const list = usePagedList({
        key: `${comments}:${token}`,
        cacheKey: comments,
        getId: (c: Comment) => c.id,
        fetchPage: (page) => load(getComments(postId, page), ++readRevision.current),
        fetchPrefix: async (pages, previous) => {
            const revision = ++readRevision.current;
            let loadedPages = pages;
            let page = await load(getComments(postId, 0, loadedPages * PAGE_SIZE), revision);
            const oldest = previous.at(-1);
            // Nếu bình luận mới đẩy ranh giới xuống, đọc đủ để bao phủ phạm vi cũ.
            while (revision === readRevision.current && oldest && page.hasMore && !page.items.some((item) => item.id === oldest.id) &&
                (!page.items.length || page.items.at(-1)!.created >= oldest.created)) {
                loadedPages *= 2;
                page = await load(getComments(postId, 0, loadedPages * PAGE_SIZE), revision);
            }
            return { ...page, loadedPages };
        },
    });
    cache.current = list.items;

    useRealtimeEvent('post_updated', (event) => {
        if (sessionMatches() && event.postId === postId && event.type === 'comment') list.revalidate();
    });
    useRealtimeEvent('reconnected', () => {
        if (sessionMatches()) list.revalidate();
    });

    async function send(text: string) {
        const result = await load(addComment(postId, text));
        if (!sessionMatches()) return;
        onAdded?.();
        if (!mounted.current) return;
        const merged = mergeById(result.items, cache.current, (comment) => comment.id)
            .sort((a, b) => b.created.localeCompare(a.created) || b.id.localeCompare(a.id));
        list.setItems(merged);
        writeCache(comments, merged);
        list.revalidate();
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
                                <div className="comment-bubble">
                                    <Link to={`/profile/${c.poster.id}`}>
                                        <strong>{c.poster.name || 'Người dùng'}</strong>
                                    </Link>
                                    <p>
                                        <Linkified text={c.text} />
                                    </p>
                                </div>
                                {created && <time dateTime={c.created} title={created}>{formatRelative(c.created)}</time>}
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

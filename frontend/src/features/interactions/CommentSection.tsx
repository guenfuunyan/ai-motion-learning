// Theo quy tắc: không có nút sửa/xóa bình luận.
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Comment } from '../../shared/api/types';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { Avatar, ListStatus } from '../../shared/ui';
import { addComment, getComments } from './api';
import { CommentInput } from './CommentInput';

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
    const [blocked, setBlocked] = useState(false);
    const cache = useRef<Comment[]>([]);
    const list = usePagedList({
        key: postId,
        getId: (c: Comment) => c.id,
        fetchPage: async (page) => {
            const result = await getComments(postId, page);
            if (page === 0) setBlocked(result.isBlocked);
            return result;
        },
    });
    cache.current = list.items;

    async function send(text: string) {
        const result = await addComment(postId, text);
        onAdded?.();
        setBlocked(result.isBlocked);
        // Server trả trang mới nhất: đưa lên đầu, giữ các trang cũ đã tải
        const ids = new Set(result.items.map((c) => c.id));
        list.setItems([...result.items, ...cache.current.filter((c) => !ids.has(c.id))]);
    }

    return (
        <div className="comments">
            <CommentInput onSubmit={send} disabledReason={disabledReason || (blocked ? 'Blocked: không thể bình luận.' : '')} />
            <ul className="list">
                {list.items.map((c) => (
                    <li key={c.id} className="comment">
                        <Avatar src={c.poster.avatar} name={c.poster.name} size={32} />
                        <div>
                            <Link to={`/profile/${c.poster.id}`}>
                                <strong>{c.poster.name || 'Người dùng'}</strong>
                            </Link>
                            <p>
                                <Linkified text={c.text} />
                            </p>
                            {c.created && <small>{new Date(c.created).toLocaleString('vi-VN')}</small>}
                        </div>
                    </li>
                ))}
            </ul>
            <ListStatus {...list} count={list.items.length} emptyMessage="Chưa có bình luận." onRetry={list.refresh} onLoadMore={list.loadMore} />
        </div>
    );
}

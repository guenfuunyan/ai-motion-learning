import { useEffect, useState } from 'react';
import { ArrowClockwiseIcon } from '@phosphor-icons/react';
import { Link } from 'react-router-dom';
import { PostItem } from '../interactions/PostItem';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { can } from '../../shared/permissions/permissions';
import { checkNewItems, listPosts } from '../../shared/posts/api';
import { useSession } from '../../shared/session/session';
import { AppButton, Avatar, ListStatus, PullToRefresh } from '../../shared/ui';
import { ExerciseEditor } from './ExerciseEditor';
import { useRealtimeEvent } from '../realtime';
import { PAGE_SIZE } from '../../config';

export function NewsfeedPage() {
    const { userId, role, username, avatar } = useSession()!;
    const [creating, setCreating] = useState(false);
    const [newItemsAfter, setNewItemsAfter] = useState('');
    const canManage = can(role, 'manageExercise');
    const list = usePagedList({
        key: userId,
        cacheKey: `posts:list:${userId}`,
        fetchPage: listPosts,
        fetchPrefix: (pages) => listPosts(0, undefined, pages * PAGE_SIZE),
        getId: (post) => post.id,
    });
    useRealtimeEvent('reconnected', () => {
        if (list.loading || list.loadingMore || list.error) list.revalidate();
    });

    const latestPostId = list.items[0]?.id;
    useEffect(() => {
        if (!latestPostId) return;
        let active = true;
        let checking = false;

        async function check() {
            if (!latestPostId || checking) return;
            checking = true;
            try {
                const hasNew = await checkNewItems(latestPostId);
                if (active) setNewItemsAfter(hasNew ? latestPostId : '');
            } catch {
                // Nút Làm mới vẫn tải lại được danh sách nếu kiểm tra bài mới gặp lỗi.
            } finally {
                checking = false;
            }
        }

        window.addEventListener('focus', check);
        return () => {
            active = false;
            window.removeEventListener('focus', check);
        };
    }, [latestPostId]);

    async function refresh() {
        setNewItemsAfter('');
        await list.refresh();
    }

    return (
        <section className="feed">
            <h1 className="sr-only">Bảng tin</h1>
            <div className="card composer">
                <Avatar src={avatar} name={username} size={40} />
                {canManage
                    ? <button type="button" className="composer-prompt" onClick={() => setCreating(true)}>Tạo bài tập mới cho học viên…</button>
                    : <Link to="/courses" className="composer-prompt">Tìm bài mẫu để luyện tập…</Link>}
                <AppButton variant="link" className="composer-refresh" aria-label="Làm mới" title="Làm mới" loading={list.loading} onClick={refresh}>
                    <ArrowClockwiseIcon size={20} aria-hidden />
                </AppButton>
            </div>
            <PullToRefresh onRefresh={refresh} refreshing={list.loading}>
                {latestPostId && newItemsAfter === latestPostId && (
                    <div className="feed-update">
                        <AppButton variant="secondary" loading={list.loading} onClick={refresh}>Xem bài mới</AppButton>
                    </div>
                )}
                <div className="list">
                    {list.items.map((post) => (
                        <PostItem key={post.id} post={post} />
                    ))}
                </div>
                <ListStatus {...list} count={list.items.length} emptyMessage="Chưa có bài viết." onRetry={list.refresh} onLoadMore={list.loadMore} />
            </PullToRefresh>
            {creating && <ExerciseEditor onClose={() => setCreating(false)} onDone={() => { setCreating(false); void refresh(); }} />}
        </section>
    );
}

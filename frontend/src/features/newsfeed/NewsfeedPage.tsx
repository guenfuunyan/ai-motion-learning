import { useEffect, useState } from 'react';
import { PlusIcon } from '@phosphor-icons/react';
import { PostItem } from '../interactions/PostItem';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { can } from '../../shared/permissions/permissions';
import { checkNewItems, listPosts } from '../../shared/posts/api';
import { useSession } from '../../shared/session/session';
import { AppButton, ListStatus, PageHeader, PullToRefresh } from '../../shared/ui';
import { EditPostButton, ExerciseEditor } from './ExerciseEditor';
import { useRealtimeEvent } from '../realtime';
import { PAGE_SIZE } from '../../config';

export function NewsfeedPage() {
    const { userId, role } = useSession()!;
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
            <PageHeader title="Bảng tin" onRefresh={refresh} refreshing={list.loading}>
                {canManage && <AppButton onClick={() => setCreating(true)}><PlusIcon size={18} aria-hidden /> Tạo bài tập</AppButton>}
            </PageHeader>
            <PullToRefresh onRefresh={refresh} refreshing={list.loading}>
                {latestPostId && newItemsAfter === latestPostId && (
                    <div className="feed-update">
                        <AppButton variant="secondary" loading={list.loading} onClick={refresh}>Xem bài mới</AppButton>
                    </div>
                )}
                <div className="list">
                    {list.items.map((post) => (
                        <PostItem key={post.id} post={post} extra={canManage && post.canEdit && post.author.id === userId
                            ? <EditPostButton post={post} onDone={list.refresh} />
                            : undefined} />
                    ))}
                </div>
                <ListStatus {...list} count={list.items.length} emptyMessage="Chưa có bài viết." onRetry={list.refresh} onLoadMore={list.loadMore} />
            </PullToRefresh>
            {creating && <ExerciseEditor onClose={() => setCreating(false)} onDone={() => { setCreating(false); void refresh(); }} />}
        </section>
    );
}

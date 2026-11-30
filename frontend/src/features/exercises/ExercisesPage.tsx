import { useState } from 'react';
import { integration } from '../../integration/registry';
import type { PostSummary } from '../../shared/api/types';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { deletePost } from '../../shared/posts/api';
import { useSession } from '../../shared/session/session';
import { AppButton, ListStatus, PageHeader } from '../../shared/ui';
import { AdminActionModal } from '../admin/AdminActionModal';
import { PostItem } from '../interactions/PostItem';
import { listExercises } from './api';
import { ExerciseForm } from './ExerciseForm';

export function ExercisesPage() {
    const { userId } = useSession()!;
    const [editing, setEditing] = useState<PostSummary | 'new' | null>(null);
    const [deleting, setDeleting] = useState<PostSummary | null>(null);
    const list = usePagedList({ key: userId, fetchPage: (page) => listExercises(userId, page), getId: (p) => p.id });
    const Form = integration.ExerciseForm ?? ExerciseForm;

    const close = () => setEditing(null);
    const reload = () => {
        close();
        void list.refresh();
    };

    return (
        <section>
            <PageHeader title="Quản lý bài tập" onRefresh={list.refresh} refreshing={list.loading}>
                <AppButton disabled={editing !== null} onClick={() => setEditing('new')}>
                    Tạo bài tập
                </AppButton>
            </PageHeader>
            {editing !== null && (
                <Form
                    key={editing === 'new' ? 'new' : editing.id}
                    exercise={editing === 'new' ? undefined : editing}
                    onDone={reload}
                    onCancel={close}
                />
            )}
            <div className="list">
                {list.items.map((post) => (
                    <PostItem
                        key={`${post.id}:${post.described}:${post.videos.map((v) => v.url).join()}`}
                        post={post}
                        extra={
                            <div className="row">
                                <AppButton variant="secondary" onClick={() => setEditing(post)}>
                                    Sửa
                                </AppButton>
                                <AppButton variant="danger" onClick={() => setDeleting(post)}>
                                    Xóa
                                </AppButton>
                            </div>
                        }
                    />
                ))}
            </div>
            <ListStatus {...list} count={list.items.length} emptyMessage="Chưa có bài tập." onRetry={list.refresh} onLoadMore={list.loadMore} />
            {deleting && (
                <AdminActionModal
                    title="Xóa bài tập"
                    message="Xóa vĩnh viễn bài tập này cùng bình luận của nó?"
                    confirmLabel="Xóa"
                    danger
                    onClose={() => setDeleting(null)}
                    onConfirm={async () => {
                        await deletePost(deleting.id);
                        list.setItems((items) => items.filter((p) => p.id !== deleting.id));
                    }}
                />
            )}
        </section>
    );
}

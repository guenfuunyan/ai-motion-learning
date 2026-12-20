import { useEffect, useRef, useState } from 'react';
import { PencilSimpleIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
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
import './exercises.css';

export function ExercisesPage() {
    const { userId } = useSession()!;
    const [editing, setEditing] = useState<PostSummary | 'new' | null>(null);
    const [deleting, setDeleting] = useState<PostSummary | null>(null);
    const list = usePagedList({ key: userId, fetchPage: (page) => listExercises(userId, page), getId: (p) => p.id });
    const Form = integration.ExerciseForm ?? ExerciseForm;
    const formRef = useRef<HTMLDivElement>(null);

    // Bấm "Sửa" ở bài nằm xa phía dưới: đưa form vào tầm nhìn
    useEffect(() => {
        // 'start' khi sửa: form cao hơn màn điện thoại, 'nearest' sẽ giấu tiêu đề dưới thanh trên
        if (editing !== null) formRef.current?.scrollIntoView?.({ block: editing === 'new' ? 'nearest' : 'start' });
    }, [editing]);

    const close = () => setEditing(null);
    const reload = () => {
        close();
        void list.refresh();
    };
    const createButton = (variant: 'primary' | 'secondary') => (
        <AppButton variant={variant} disabled={editing !== null} onClick={() => setEditing('new')}>
            <PlusIcon size={18} aria-hidden />
            Tạo bài tập
        </AppButton>
    );

    return (
        <section>
            <PageHeader
                title="Quản lý bài tập"
                description="Bài mẫu quay hai góc để học viên làm theo."
                onRefresh={list.refresh}
                refreshing={list.loading}
            >
                {createButton('primary')}
            </PageHeader>
            {editing !== null && (
                <div ref={formRef} className="exercise-form-anchor">
                    <Form
                        key={editing === 'new' ? 'new' : editing.id}
                        exercise={editing === 'new' ? undefined : editing}
                        onDone={reload}
                        onCancel={close}
                    />
                </div>
            )}
            <div className="list">
                {list.items.map((post) => (
                    <PostItem
                        key={`${post.id}:${post.described}:${post.videos.map((v) => v.url).join()}`}
                        post={post}
                        manage={false}
                        extra={
                            <div className="row">
                                <AppButton variant="secondary" onClick={() => setEditing(post)}>
                                    <PencilSimpleIcon size={18} aria-hidden />
                                    Sửa
                                </AppButton>
                                <AppButton variant="danger" onClick={() => setDeleting(post)}>
                                    <TrashIcon size={18} aria-hidden />
                                    Xóa
                                </AppButton>
                            </div>
                        }
                    />
                ))}
            </div>
            <ListStatus
                {...list}
                count={list.items.length}
                emptyMessage="Chưa có bài tập. Đăng bài mẫu đầu tiên để học viên trong lớp làm theo."
                emptyAction={editing === null ? createButton('secondary') : undefined}
                onRetry={list.refresh}
                onLoadMore={list.loadMore}
            />
            {deleting && (
                <AdminActionModal
                    title="Xóa bài tập"
                    message="Bài tập này và mọi bình luận của nó sẽ bị xóa vĩnh viễn."
                    confirmLabel="Xóa bài tập"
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

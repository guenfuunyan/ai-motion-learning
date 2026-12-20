import { useState } from 'react';
import { TrashIcon } from '@phosphor-icons/react';
import { integration } from '../../integration/registry';
import type { PostSummary } from '../../shared/api/types';
import { deletePost } from '../../shared/posts/api';
import { AppButton } from '../../shared/ui';
import { AdminActionModal } from '../admin/AdminActionModal';
import { EditPostButton } from './ExerciseEditor';

/** Sửa / xóa bài. Hiện khi server báo canEdit: chủ bài, hoặc GV của khóa với bài nộp của HV trong khóa. */
export function ManagePost({ post, onEdited, onDeleted }: { post: PostSummary; onEdited: () => void; onDeleted: () => void }) {
    const [deleting, setDeleting] = useState(false);
    const Edit = integration.EditPostButton ?? EditPostButton;
    const submission = Boolean(post.exerciseId);

    return (
        <>
            <div className="row">
                <Edit post={post} onDone={onEdited} />
                <AppButton variant="danger" onClick={() => setDeleting(true)}>
                    <TrashIcon size={18} aria-hidden />
                    Xóa
                </AppButton>
            </div>
            {deleting && (
                <AdminActionModal
                    title={submission ? 'Xóa bài nộp' : 'Xóa bài tập'}
                    message={submission
                        ? 'Bài nộp này, điểm và mọi bình luận của nó sẽ bị xóa vĩnh viễn.'
                        : 'Bài tập này và mọi bình luận của nó sẽ bị xóa vĩnh viễn.'}
                    confirmLabel={submission ? 'Xóa bài nộp' : 'Xóa bài tập'}
                    danger
                    onClose={() => setDeleting(false)}
                    onConfirm={async () => {
                        await deletePost(post.id);
                        onDeleted();
                    }}
                />
            )}
        </>
    );
}

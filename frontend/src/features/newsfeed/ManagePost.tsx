import { useId, useState } from 'react';
import { DotsThreeIcon, TrashIcon } from '@phosphor-icons/react';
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
    const menuId = useId();
    const submission = Boolean(post.exerciseId);

    return (
        <>
            <button type="button" className="post-menu-button" popoverTarget={menuId} aria-label="Tùy chọn bài viết">
                <DotsThreeIcon size={26} weight="bold" aria-hidden />
            </button>
            <div id={menuId} popover="auto" className="post-menu">
                <Edit post={post} onDone={onEdited} />
                <AppButton variant="link" onClick={() => setDeleting(true)}>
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

import { useState } from 'react';
import { PencilSimpleIcon } from '@phosphor-icons/react';
import type { PostSummary } from '../../shared/api/types';
import { AppButton, Modal } from '../../shared/ui';
import { ExerciseForm } from '../exercises/ExerciseForm';

export function ExerciseEditor({ exercise, onDone, onClose }: { exercise?: PostSummary; onDone: () => void; onClose: () => void }) {
    const [busy, setBusy] = useState(false);
    const dismiss = () => { if (!busy) onClose(); };

    return (
        <Modal title={exercise ? (exercise.exerciseId ? 'Sửa bài nộp' : 'Sửa bài tập') : 'Tạo bài tập'} onClose={dismiss}>
            <ExerciseForm exercise={exercise} onDone={onDone} onCancel={dismiss} onBusyChange={setBusy} embedded />
        </Modal>
    );
}

export function EditPostButton({ post, onDone }: { post: PostSummary; onDone: () => void }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <AppButton variant="link" onClick={() => setOpen(true)}>
                <PencilSimpleIcon size={18} aria-hidden />
                Sửa bài
            </AppButton>
            {open && <ExerciseEditor exercise={post} onClose={() => setOpen(false)} onDone={() => { setOpen(false); onDone(); }} />}
        </>
    );
}

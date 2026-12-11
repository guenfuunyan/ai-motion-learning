import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { errorMessage } from '../../shared/api/errors';
import type { PostSummary } from '../../shared/api/types';
import { AppButton, ErrorBanner, Modal, Notice } from '../../shared/ui';
import { submitExercise } from './api';
import { UploadProgress } from './UploadProgress';
import { VideoFields, useVideoSelection } from './VideoFields';

function SubmissionDialog({ exercise, teacherId, onClose }: { exercise: PostSummary; teacherId: string; onClose: () => void }) {
    const navigate = useNavigate();
    const videos = useVideoSelection();
    const [busy, setBusy] = useState(false);
    const [percent, setPercent] = useState<number | null>(null);
    const [submitted, setSubmitted] = useState(false);
    const [error, setError] = useState('');
    const close = () => { if (!busy) onClose(); };

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy || submitted || videos.checking || videos.invalid) return;
        if (!videos.left || !videos.right) return setError('Cần đủ video góc trái và góc phải.');
        setBusy(true);
        setPercent(null);
        setError('');
        try {
            const id = await submitExercise(exercise.id, teacherId, videos.left, videos.right, setPercent);
            setSubmitted(true);
            if (id) navigate(`/posts/${encodeURIComponent(id)}`);
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setBusy(false);
        }
    }

    return (
        <Modal title="Nộp bài" onClose={close}>
            {submitted ? (
                <>
                    <Notice>Đã nộp bài. Bạn có thể mở bài vừa nộp từ trang cá nhân để theo dõi kết quả.</Notice>
                    <Link to="/profile" onClick={onClose}>Về trang cá nhân</Link>
                </>
            ) : (
                <form onSubmit={submit}>
                    <VideoFields selection={videos} legend="Video bài nộp" disabled={busy} />
                    {busy && <UploadProgress percent={percent} />}
                    <ErrorBanner message={error} />
                    <div className="row end">
                        <AppButton variant="secondary" disabled={busy} onClick={onClose}>Hủy</AppButton>
                        <AppButton type="submit" loading={busy} disabled={videos.checking || videos.invalid}>
                            {busy ? 'Đang tải lên…' : 'Gửi bài nộp'}
                        </AppButton>
                    </div>
                </form>
            )}
        </Modal>
    );
}

export function SubmitExerciseButton({ exercise, teacherId }: { exercise: PostSummary; teacherId: string }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <AppButton onClick={() => setOpen(true)}>Nộp bài</AppButton>
            {open && <SubmissionDialog exercise={exercise} teacherId={teacherId} onClose={() => setOpen(false)} />}
        </>
    );
}

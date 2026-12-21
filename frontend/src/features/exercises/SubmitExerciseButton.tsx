import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { PostSummary } from '../../shared/api/types';
import { AppButton, ErrorBanner, Modal, Notice } from '../../shared/ui';
import { submitExercise, uploadErrorMessage } from './api';
import { UploadProgress } from './UploadProgress';
import { VideoFields, useVideoSelection, videoSides } from './VideoFields';

function SubmissionDialog({ exercise, teacherId, onClose }: { exercise: PostSummary; teacherId: string; onClose: () => void }) {
    const navigate = useNavigate();
    const [busy, setBusy] = useState(false);
    const [percent, setPercent] = useState<number | null>(null);
    const [submitted, setSubmitted] = useState(false);
    const [error, setError] = useState('');
    const videos = useVideoSelection(() => setError(''), videoSides(exercise.videos));
    const close = () => { if (!busy) onClose(); };

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy || submitted || videos.checking || videos.invalid) return;
        if (!videos.ready) return;
        setBusy(true);
        setPercent(null);
        setError('');
        try {
            const id = await submitExercise(exercise.id, teacherId, videos.left, videos.right, setPercent);
            setSubmitted(true);
            if (id) navigate(`/posts/${encodeURIComponent(id)}`);
        } catch (e) {
            setError(uploadErrorMessage(e));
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
                        <AppButton type="submit" loading={busy} disabled={!videos.ready || videos.checking || videos.invalid}>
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

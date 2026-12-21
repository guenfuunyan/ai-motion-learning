// [NOI:TRONG-02] Form dùng chung cho quản lý bài tập, bảng tin và trang cá nhân.
import { useId, useState, type FormEvent } from 'react';
import type { ExerciseFormProps } from '../../integration/contracts';
import { Code, errorMessage, isCode } from '../../shared/api/errors';
import { AppButton, ErrorBanner } from '../../shared/ui';
import { textLength } from '../interactions/CommentInput';
import { createExercise, updateExercise, uploadErrorMessage } from './api';
import { UploadProgress } from './UploadProgress';
import { VideoFields, useVideoSelection, videoSides, videosBySide } from './VideoFields';
import { DESCRIBED_MAX } from './videoCheck';

interface Props extends ExerciseFormProps {
    embedded?: boolean;
    onBusyChange?: (busy: boolean) => void;
}

export function ExerciseForm({ exercise, onDone, onCancel, embedded, onBusyChange }: Props) {
    const id = useId();
    const [described, setDescribed] = useState(exercise?.described ?? '');
    const [busy, setBusy] = useState(false);
    const [percent, setPercent] = useState<number | null>(null);
    const [error, setError] = useState('');
    const submission = Boolean(exercise?.exerciseId); // bài nộp của HV, sửa bằng cùng form với bài mẫu
    // Bài nộp chỉ đổi video ở các góc nó đang có (bằng góc của bài mẫu).
    const videos = useVideoSelection(() => setError(''), submission && exercise ? videoSides(exercise.videos) : undefined);
    const length = textLength(described);

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy || videos.checking || videos.invalid) return;
        if (length > DESCRIBED_MAX) return setError(`Nội dung tối đa ${DESCRIBED_MAX} ký tự.`);
        if (!exercise && !videos.ready) return;
        setBusy(true);
        onBusyChange?.(true);
        setPercent(null);
        setError('');
        try {
            const input = { described: described.trim(), left: videos.left, right: videos.right };
            if (exercise) await updateExercise(exercise.id, input, setPercent);
            else await createExercise(input, setPercent);
            onDone();
        } catch (e) {
            if (!exercise) setError(uploadErrorMessage(e));
            else setError(isCode(e, Code.DONE_PREVIOUSLY) ? 'Không thể sửa vì đã có học viên nộp bài.' : errorMessage(e));
        } finally {
            setBusy(false);
            onBusyChange?.(false);
        }
    }

    return (
        <form className={embedded ? 'exercise-form' : 'card exercise-form'} onSubmit={submit}>
            {!embedded && <h2>{exercise ? (submission ? 'Sửa bài nộp' : 'Sửa bài tập') : 'Tạo bài tập'}</h2>}
            <div className="field">
                <div className="label-row">
                    <label htmlFor={id}>Mô tả động tác</label>
                    <small className="num">{length}/{DESCRIBED_MAX}</small>
                </div>
                <textarea id={id} name="described" rows={3} value={described} disabled={busy} onChange={(event) => setDescribed(event.target.value)} />
            </div>
            <VideoFields selection={videos} legend={submission ? 'Video bài nộp' : 'Video bài mẫu'} currentVideos={exercise && videosBySide(exercise.videos)} disabled={busy} />
            {busy && (videos.left || videos.right) && <UploadProgress percent={percent} />}
            {submission && <small>Đổi video thì bài nộp sẽ được chấm lại.</small>}
            <ErrorBanner message={error} />
            <div className="row end">
                <AppButton variant="secondary" disabled={busy} onClick={onCancel}>Hủy</AppButton>
                <AppButton type="submit" loading={busy} disabled={videos.checking || videos.invalid || (!exercise && !videos.ready)}>
                    {busy ? 'Đang gửi…' : exercise ? 'Lưu thay đổi' : 'Đăng bài tập'}
                </AppButton>
            </div>
        </form>
    );
}

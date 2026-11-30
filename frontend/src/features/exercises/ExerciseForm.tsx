// [NOI:TRONG-02] Form TẠM để quản lý bài tập chạy được. Gán integration.ExerciseForm để thay bằng uploader của Trọng.
import { useState, type FormEvent } from 'react';
import type { ExerciseFormProps } from '../../integration/contracts';
import { Code, errorMessage, isCode } from '../../shared/api/errors';
import { AppButton, ErrorBanner } from '../../shared/ui';
import { textLength } from '../interactions/CommentInput';
import { createExercise, updateExercise } from './api';
import { DESCRIBED_MAX, MIN_VIDEO_SECONDS, validateVideo } from './videoCheck';

type Side = 'left' | 'right';

export function ExerciseForm({ exercise, onDone, onCancel }: ExerciseFormProps) {
    const [described, setDescribed] = useState(exercise?.described ?? '');
    const [files, setFiles] = useState<Partial<Record<Side, File>>>({});
    const [fileErrors, setFileErrors] = useState<Partial<Record<Side, string>>>({});
    const [checking, setChecking] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const editing = !!exercise;

    async function pick(side: Side, input: HTMLInputElement) {
        const file = input.files?.[0];
        setFiles((f) => ({ ...f, [side]: undefined }));
        setFileErrors((f) => ({ ...f, [side]: '' }));
        if (!file) return;
        setChecking((n) => n + 1);
        const problem = await validateVideo(file);
        setChecking((n) => n - 1);
        if (input.files?.[0] !== file) return; // đã chọn file khác trong lúc kiểm tra
        if (problem) setFileErrors((f) => ({ ...f, [side]: problem }));
        else setFiles((f) => ({ ...f, [side]: file }));
    }

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy || checking) return;
        if (textLength(described) > DESCRIBED_MAX) return setError(`Nội dung tối đa ${DESCRIBED_MAX} ký tự.`);
        if (!editing && (!files.left || !files.right)) return setError('Cần đủ video trái và video phải.');
        setBusy(true);
        setError('');
        try {
            const input = { described: described.trim(), left: files.left, right: files.right };
            if (exercise) await updateExercise(exercise.id, input);
            else await createExercise(input);
            onDone();
        } catch (e) {
            setError(isCode(e, Code.DONE_PREVIOUSLY) ? 'Không thể sửa vì đã có học viên nộp bài.' : errorMessage(e));
            setBusy(false);
        }
    }

    return (
        <form className="card" onSubmit={submit}>
            <h2>{editing ? 'Sửa bài tập' : 'Tạo bài tập'}</h2>
            <div className="field">
                <label htmlFor="exercise-described">
                    Nội dung ({textLength(described)}/{DESCRIBED_MAX})
                </label>
                <textarea id="exercise-described" rows={3} value={described} onChange={(e) => setDescribed(e.target.value)} />
            </div>
            {(['left', 'right'] as const).map((side) => (
                <div className="field" key={side}>
                    <label htmlFor={`video-${side}`}>
                        Video {side === 'left' ? 'trái' : 'phải'} (≥ {MIN_VIDEO_SECONDS}s){editing && ' — bỏ trống nếu giữ nguyên'}
                    </label>
                    <input id={`video-${side}`} type="file" accept="video/*" disabled={busy} onChange={(e) => void pick(side, e.target)} />
                    {files[side] && <small>{files[side]!.name}</small>}
                    {fileErrors[side] && <p className="field-error">{fileErrors[side]}</p>}
                </div>
            ))}
            <ErrorBanner message={error} />
            <div className="row end">
                <AppButton variant="secondary" disabled={busy} onClick={onCancel}>
                    Hủy
                </AppButton>
                <AppButton type="submit" loading={busy} disabled={checking > 0}>
                    {busy ? 'Đang tải lên…' : editing ? 'Lưu' : 'Đăng bài tập'}
                </AppButton>
            </div>
        </form>
    );
}

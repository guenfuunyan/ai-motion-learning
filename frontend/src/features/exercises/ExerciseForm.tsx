// [NOI:TRONG-02] Form TẠM để quản lý bài tập chạy được. Gán integration.ExerciseForm để thay bằng uploader của Trọng.
import { useState, type FormEvent } from 'react';
import { CheckCircleIcon, VideoCameraIcon } from '@phosphor-icons/react';
import type { ExerciseFormProps } from '../../integration/contracts';
import { Code, errorMessage, isCode } from '../../shared/api/errors';
import { AppButton, ErrorBanner } from '../../shared/ui';
import { textLength } from '../interactions/CommentInput';
import { createExercise, updateExercise } from './api';
import { DESCRIBED_MAX, MIN_VIDEO_SECONDS, validateVideo } from './videoCheck';
import './exercises.css';

type Side = 'left' | 'right';
const SIDE_LABEL: Record<Side, string> = { left: 'Video góc trái', right: 'Video góc phải' };

export function ExerciseForm({ exercise, onDone, onCancel }: ExerciseFormProps) {
    const [described, setDescribed] = useState(exercise?.described ?? '');
    const [files, setFiles] = useState<Partial<Record<Side, File>>>({});
    const [fileErrors, setFileErrors] = useState<Partial<Record<Side, string>>>({});
    const [checking, setChecking] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const editing = !!exercise;
    const length = textLength(described);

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
        if (length > DESCRIBED_MAX) return setError(`Nội dung tối đa ${DESCRIBED_MAX} ký tự.`);
        if (!editing && (!files.left || !files.right)) return setError('Cần đủ video góc trái và góc phải.');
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
        <form className="card exercise-form" onSubmit={submit}>
            <h2>{editing ? 'Sửa bài tập' : 'Tạo bài tập'}</h2>
            <div className="field">
                <div className="label-row">
                    <label htmlFor="exercise-described">Mô tả động tác</label>
                    <small className={length > DESCRIBED_MAX ? 'num field-error' : 'num'}>
                        {length}/{DESCRIBED_MAX}
                    </small>
                </div>
                <textarea
                    id="exercise-described"
                    name="described"
                    rows={3}
                    placeholder="Ví dụ: Nga thiên hồ múa, đoạn 1. Giữ lưng thẳng, mắt nhìn theo tay…"
                    value={described}
                    onChange={(e) => setDescribed(e.target.value)}
                />
            </div>
            <fieldset className="field angle-picker">
                <legend>Video bài mẫu</legend>
                <p className="field-hint">
                    Mỗi góc một video, dài ít nhất {MIN_VIDEO_SECONDS}&nbsp;giây.
                    {editing && ' Góc nào không chọn thì giữ video cũ.'}
                </p>
                <div className="stage stage-two">
                    {(['left', 'right'] as const).map((side) => {
                        const file = files[side];
                        const problem = fileErrors[side];
                        return (
                            <div className={file ? 'stage-half angle-slot has-file' : 'stage-half angle-slot'} key={side}>
                                {file ? (
                                    <CheckCircleIcon size={28} weight="fill" aria-hidden />
                                ) : (
                                    <VideoCameraIcon size={28} aria-hidden />
                                )}
                                <label htmlFor={`video-${side}`}>{SIDE_LABEL[side]}</label>
                                <span className="angle-file" id={`video-${side}-status`}>
                                    {file ? file.name : editing ? 'Đang giữ video cũ. Bấm để thay.' : 'Bấm hoặc kéo file vào đây'}
                                </span>
                                {problem && (
                                    <span className="angle-error" id={`video-${side}-error`} role="alert">
                                        {problem}
                                    </span>
                                )}
                                {/* Phủ kín nửa khung: bấm, kéo thả và bàn phím đều dùng input gốc */}
                                <input
                                    id={`video-${side}`}
                                    name={`${side}_video`}
                                    type="file"
                                    accept="video/*"
                                    disabled={busy}
                                    aria-invalid={!!problem}
                                    aria-describedby={`video-${side}-status${problem ? ` video-${side}-error` : ''}`}
                                    onChange={(e) => void pick(side, e.target)}
                                />
                            </div>
                        );
                    })}
                </div>
                {checking > 0 && (
                    <p className="field-hint" role="status">
                        Đang kiểm tra video…
                    </p>
                )}
            </fieldset>
            <ErrorBanner message={error} />
            <div className="row end">
                <AppButton variant="secondary" disabled={busy} onClick={onCancel}>
                    Hủy
                </AppButton>
                <AppButton type="submit" loading={busy} disabled={checking > 0}>
                    {busy ? 'Đang tải lên…' : editing ? 'Lưu thay đổi' : 'Đăng bài tập'}
                </AppButton>
            </div>
        </form>
    );
}

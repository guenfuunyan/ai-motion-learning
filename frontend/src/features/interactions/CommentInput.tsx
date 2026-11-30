import { useId, useState, type FormEvent } from 'react';
import { PaperPlaneTiltIcon } from '@phosphor-icons/react';
import { errorMessage } from '../../shared/api/errors';
import { AppButton } from '../../shared/ui';

export const COMMENT_MAX = 500;

/** Đếm theo ký tự hiển thị (emoji tính 1). */
export const textLength = (text: string) => Array.from(text).length;

export function validateComment(text: string): string {
    if (!text.trim()) return 'Bình luận không được để trống.';
    if (textLength(text) > COMMENT_MAX) return `Bình luận tối đa ${COMMENT_MAX} ký tự.`;
    return '';
}

export function CommentInput({ onSubmit, disabledReason }: {
    onSubmit: (text: string) => Promise<void>;
    disabledReason?: string;
}) {
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const errorId = useId();
    const length = textLength(text);

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy || disabledReason) return;
        const problem = validateComment(text);
        if (problem) return setError(problem);
        setBusy(true);
        setError('');
        try {
            await onSubmit(text.trim());
            setText('');
        } catch (e) {
            setError(errorMessage(e)); // giữ nội dung để người dùng gửi lại
        } finally {
            setBusy(false);
        }
    }

    return (
        <form className="comment-input" onSubmit={submit}>
            <textarea
                name="comment"
                aria-label="Viết bình luận"
                aria-describedby={error ? errorId : undefined}
                placeholder={disabledReason || 'Viết bình luận…'}
                rows={2}
                value={text}
                disabled={!!disabledReason}
                onChange={(e) => setText(e.target.value)}
            />
            <div className="comment-input-foot">
                <small className={length > COMMENT_MAX ? 'num field-error' : 'num'}>
                    {length}/{COMMENT_MAX}
                </small>
                <AppButton type="submit" loading={busy} disabled={!!disabledReason || !text.trim() || length > COMMENT_MAX}>
                    {!busy && <PaperPlaneTiltIcon size={18} aria-hidden />}
                    Gửi bình luận
                </AppButton>
            </div>
            {error && (
                <p className="field-error" id={errorId} role="alert">
                    {error}
                </p>
            )}
        </form>
    );
}

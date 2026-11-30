import { useState, type FormEvent } from 'react';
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
                aria-label="Viết bình luận"
                placeholder={disabledReason || 'Viết bình luận… (chữ, link, emoji)'}
                rows={2}
                value={text}
                disabled={!!disabledReason}
                onChange={(e) => setText(e.target.value)}
            />
            <div className="row between">
                <small className={length > COMMENT_MAX ? 'field-error' : ''}>
                    {length}/{COMMENT_MAX}
                </small>
                <AppButton type="submit" loading={busy} disabled={!!disabledReason || !text.trim() || length > COMMENT_MAX}>
                    Gửi
                </AppButton>
            </div>
            {error && <p className="field-error">{error}</p>}
        </form>
    );
}

import { useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import { PaperPlaneTiltIcon } from '@phosphor-icons/react';
import { errorMessage } from '../../shared/api/errors';
import { useSession } from '../../shared/session/session';
import { AppButton, Avatar } from '../../shared/ui';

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
    const session = useSession();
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

    // Enter để gửi, Shift+Enter xuống dòng. Đang gõ dấu tiếng Việt (IME) thì Enter chỉ chốt chữ.
    function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
        if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
        event.preventDefault();
        event.currentTarget.form?.requestSubmit();
    }

    return (
        <form className="comment-input" onSubmit={submit}>
            <Avatar src={session?.avatar} name={session?.username} size={32} />
            <div className="comment-box">
            <textarea
                name="comment"
                aria-label="Viết bình luận"
                aria-describedby={error ? errorId : undefined}
                placeholder={disabledReason || 'Viết bình luận…'}
                rows={1}
                value={text}
                disabled={!!disabledReason}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKeyDown}
            />
            <div className="comment-input-foot">
                {length > COMMENT_MAX - 100 && (
                    <small className={length > COMMENT_MAX ? 'num field-error' : 'num'}>
                        {length}/{COMMENT_MAX}
                    </small>
                )}
                <AppButton type="submit" variant="link" aria-label="Gửi bình luận" loading={busy} disabled={!!disabledReason || !text.trim() || length > COMMENT_MAX}>
                    {!busy && <PaperPlaneTiltIcon size={20} weight="fill" aria-hidden />}
                </AppButton>
            </div>
            </div>
            {error && (
                <p className="field-error" id={errorId} role="alert">
                    {error}
                </p>
            )}
        </form>
    );
}

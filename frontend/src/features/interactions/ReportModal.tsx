import { useId, useRef, useState, type FormEvent } from 'react';
import { Code, errorMessage, isCode } from '../../shared/api/errors';
import { AppButton, ErrorBanner, Modal, Notice } from '../../shared/ui';
import { reportPost } from './api';

const SUBJECTS = ['Nội dung vi phạm', 'Spam', 'Quấy rối', 'Video không phù hợp', 'Khác'];

export function ReportModal({ postId, onClose, onReported }: {
    postId: string;
    onClose: () => void;
    onReported: () => void;
}) {
    const [subject, setSubject] = useState(SUBJECTS[0]);
    const [details, setDetails] = useState('');
    const [detailsError, setDetailsError] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [done, setDone] = useState('');
    const detailsRef = useRef<HTMLTextAreaElement>(null);
    const id = useId();

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy) return;
        if (!details.trim()) {
            setDetailsError('Vui lòng mô tả chi tiết.');
            detailsRef.current?.focus();
            return;
        }
        setBusy(true);
        setError('');
        try {
            await reportPost(postId, subject, details.trim());
            setDone('Đã gửi báo cáo.');
            onReported();
        } catch (e) {
            if (isCode(e, Code.DONE_PREVIOUSLY)) {
                setDone('Bạn đã báo cáo bài này, hoặc bài đã bị khóa.');
                onReported();
            } else setError(errorMessage(e));
        } finally {
            setBusy(false);
        }
    }

    return (
        <Modal title="Báo cáo bài viết" onClose={onClose}>
            {done ? (
                <>
                    <Notice>{done}</Notice>
                    <div className="row end">
                        <AppButton onClick={onClose}>Đóng</AppButton>
                    </div>
                </>
            ) : (
                <form onSubmit={submit} noValidate>
                    <div className="field">
                        <label htmlFor={`${id}-subject`}>Lý do</label>
                        <select id={`${id}-subject`} name="subject" value={subject} onChange={(e) => setSubject(e.target.value)}>
                            {SUBJECTS.map((s) => (
                                <option key={s}>{s}</option>
                            ))}
                        </select>
                    </div>
                    <div className="field">
                        <label htmlFor={`${id}-details`}>Chi tiết</label>
                        <textarea
                            ref={detailsRef}
                            id={`${id}-details`}
                            name="details"
                            rows={3}
                            maxLength={500}
                            placeholder="Ví dụ: video quảng cáo, không phải bài tập…"
                            value={details}
                            aria-invalid={!!detailsError}
                            aria-describedby={detailsError ? `${id}-error` : undefined}
                            onChange={(e) => {
                                setDetails(e.target.value);
                                setDetailsError('');
                            }}
                        />
                        {detailsError && (
                            <p className="field-error" id={`${id}-error`} role="alert">
                                {detailsError}
                            </p>
                        )}
                    </div>
                    <ErrorBanner message={error} />
                    <div className="row end">
                        <AppButton variant="secondary" onClick={onClose}>
                            Hủy
                        </AppButton>
                        <AppButton type="submit" variant="danger" loading={busy}>
                            Gửi báo cáo
                        </AppButton>
                    </div>
                </form>
            )}
        </Modal>
    );
}

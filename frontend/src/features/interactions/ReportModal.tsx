import { useState, type FormEvent } from 'react';
import { Code, errorMessage, isCode } from '../../shared/api/errors';
import { AppButton, AppInput, ErrorBanner, Modal, Notice } from '../../shared/ui';
import { reportPost } from './api';

const SUBJECTS = ['Nội dung vi phạm', 'Spam', 'Quấy rối', 'Video không phù hợp', 'Khác'];

export function ReportModal({ postId, onClose, onReported }: {
    postId: string;
    onClose: () => void;
    onReported: () => void;
}) {
    const [subject, setSubject] = useState(SUBJECTS[0]);
    const [details, setDetails] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [done, setDone] = useState('');

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy) return;
        if (!details.trim()) return setError('Vui lòng mô tả chi tiết.');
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
                    <AppButton onClick={onClose}>Đóng</AppButton>
                </>
            ) : (
                <form onSubmit={submit}>
                    <div className="field">
                        <label htmlFor="report-subject">Lý do</label>
                        <select id="report-subject" value={subject} onChange={(e) => setSubject(e.target.value)}>
                            {SUBJECTS.map((s) => (
                                <option key={s}>{s}</option>
                            ))}
                        </select>
                    </div>
                    <AppInput label="Chi tiết" value={details} maxLength={500} onChange={(e) => setDetails(e.target.value)} />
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

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircleIcon, XCircleIcon } from '@phosphor-icons/react';
import { errorMessage } from '../../shared/api/errors';
import { AppButton, Avatar } from '../../shared/ui';
import { approveEnrollment, type EnrollmentRequest } from './api';
import { formatDateTime } from '../../shared/format/date';
import './courses.css';

/** Một dòng yêu cầu; đặt bên trong <ul className="sheet">. */
export function EnrollmentRequestCard({ request, onHandled }: { request: EnrollmentRequest; onHandled?: () => void }) {
    const [state, setState] = useState<'pending' | 'accepted' | 'rejected'>('pending');
    const [busy, setBusy] = useState<'accept' | 'reject' | ''>('');
    const [error, setError] = useState('');
    const sentAt = formatDateTime(request.created);

    async function decide(accept: boolean) {
        if (busy) return;
        setBusy(accept ? 'accept' : 'reject');
        setError('');
        try {
            await approveEnrollment(request.studentId, accept);
            setState(accept ? 'accepted' : 'rejected');
            onHandled?.();
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setBusy('');
        }
    }

    return (
        <li className="sheet-row">
            <Link to={`/profile/${request.studentId}`} className="person">
                <Avatar src={request.avatar} name={request.name} />
                <span className="person-text">
                    <strong>{request.name}</strong>
                    {sentAt && (
                        <small>
                            Gửi lúc <time dateTime={request.created}>{sentAt}</time>
                        </small>
                    )}
                </span>
            </Link>
            {state === 'pending' ? (
                <div className="request-actions">
                    <AppButton loading={busy === 'accept'} disabled={!!busy} onClick={() => decide(true)}>
                        Duyệt
                    </AppButton>
                    <AppButton variant="secondary" loading={busy === 'reject'} disabled={!!busy} onClick={() => decide(false)}>
                        Từ chối
                    </AppButton>
                </div>
            ) : (
                <span className={`badge badge-${state === 'accepted' ? 'success' : 'error'}`} role="status">
                    {state === 'accepted' ? <CheckCircleIcon size={16} aria-hidden /> : <XCircleIcon size={16} aria-hidden />}
                    {state === 'accepted' ? 'Đã duyệt' : 'Đã từ chối'}
                </span>
            )}
            {error && (
                <p className="field-error person-row-error" role="alert">
                    {error}
                </p>
            )}
        </li>
    );
}

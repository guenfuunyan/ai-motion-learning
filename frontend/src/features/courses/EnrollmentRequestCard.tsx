import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '../../shared/api/errors';
import { AppButton, Avatar } from '../../shared/ui';
import { approveEnrollment, type EnrollmentRequest } from './api';

export function EnrollmentRequestCard({ request, onHandled }: { request: EnrollmentRequest; onHandled?: () => void }) {
    const [state, setState] = useState<'pending' | 'accepted' | 'rejected'>('pending');
    const [busy, setBusy] = useState<'accept' | 'reject' | ''>('');
    const [error, setError] = useState('');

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
        <article className="card row between">
            <Link to={`/profile/${request.studentId}`} className="row person">
                <Avatar src={request.avatar} name={request.name} />
                <span>
                    <strong>{request.name}</strong>
                    {request.created && <small>{new Date(request.created).toLocaleString('vi-VN')}</small>}
                </span>
            </Link>
            {state === 'pending' ? (
                <div className="row">
                    <AppButton loading={busy === 'accept'} disabled={!!busy} onClick={() => decide(true)}>
                        Duyệt
                    </AppButton>
                    <AppButton variant="secondary" loading={busy === 'reject'} disabled={!!busy} onClick={() => decide(false)}>
                        Từ chối
                    </AppButton>
                </div>
            ) : (
                <span className={`badge badge-${state === 'accepted' ? 'success' : 'error'}`}>
                    {state === 'accepted' ? 'Đã duyệt' : 'Đã từ chối'}
                </span>
            )}
            {error && <p className="field-error">{error}</p>}
        </article>
    );
}

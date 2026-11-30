import { useState } from 'react';
import { CheckCircleIcon, ClockIcon } from '@phosphor-icons/react';
import { Code, errorMessage, isCode } from '../../shared/api/errors';
import { useSession } from '../../shared/session/session';
import { can } from '../../shared/permissions/permissions';
import { AppButton } from '../../shared/ui';
import { requestCourse, type EnrollmentStatus } from './api';

export function RequestCourseButton(props: { teacherId: string; status: EnrollmentStatus; disabled?: boolean }) {
    const session = useSession();
    const [sent, setSent] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    if (props.status === 'accepted') {
        return (
            <span className="badge badge-success">
                <CheckCircleIcon size={16} aria-hidden />
                Đã tham gia
            </span>
        );
    }
    if (props.status === 'pending' || sent) {
        return (
            <span className="badge badge-warning" role={sent ? 'status' : undefined}>
                <ClockIcon size={16} aria-hidden />
                Đang chờ duyệt
            </span>
        );
    }
    if (!can(session?.role, 'requestCourse')) return null;

    async function send() {
        setBusy(true);
        setError('');
        try {
            await requestCourse(props.teacherId);
            setSent(true);
        } catch (e) {
            // Backend báo 1001 khi đã có yêu cầu trùng (vi phạm unique trong DB)
            setError(isCode(e, Code.DB) ? 'Có thể bạn đã gửi yêu cầu trước đó.' : errorMessage(e));
        } finally {
            setBusy(false);
        }
    }

    return (
        <div>
            <AppButton loading={busy} disabled={props.disabled} onClick={send}>
                Đăng ký khóa học
            </AppButton>
            {error && (
                <p className="field-error" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}

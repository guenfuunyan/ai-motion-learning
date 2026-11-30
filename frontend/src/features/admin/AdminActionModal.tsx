import { useState } from 'react';
import { errorMessage } from '../../shared/api/errors';
import { AppButton, ErrorBanner, Modal } from '../../shared/ui';

/** Hộp xác nhận cho thao tác quản trị: giữ mở và báo lỗi nếu thất bại. */
export function AdminActionModal(props: {
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void>;
    onClose: () => void;
}) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function confirm() {
        setBusy(true);
        setError('');
        try {
            await props.onConfirm();
            props.onClose();
        } catch (e) {
            setError(errorMessage(e));
            setBusy(false);
        }
    }

    return (
        <Modal title={props.title} onClose={() => !busy && props.onClose()}>
            <p>{props.message}</p>
            <ErrorBanner message={error} />
            <div className="row end">
                <AppButton variant="secondary" disabled={busy} onClick={props.onClose}>
                    Hủy
                </AppButton>
                <AppButton variant={props.danger ? 'danger' : 'primary'} loading={busy} onClick={confirm}>
                    {props.confirmLabel}
                </AppButton>
            </div>
        </Modal>
    );
}

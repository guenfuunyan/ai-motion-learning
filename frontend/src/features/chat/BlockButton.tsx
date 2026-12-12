import { useState } from 'react';
import { ProhibitIcon } from '@phosphor-icons/react';
import { errorMessage } from '../../shared/api/errors';
import { removeCache } from '../../shared/cache/cache';
import { useSession } from '../../shared/session/session';
import { AppButton, ConfirmDialog, showToast } from '../../shared/ui';
import { setBlock } from './api';

export function BlockButton({ userId, isBlocked, onChanged }: {
    userId: string;
    isBlocked: boolean;
    onChanged: () => void;
}) {
    const me = useSession()?.userId;
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function execute(nextBlocked: boolean) {
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            await setBlock(userId, nextBlocked);
            removeCache(`profile:${userId}`);
            if (me) removeCache(`blocks:${me}`);
            setConfirming(false);
            showToast(nextBlocked ? 'Đã chặn người dùng.' : 'Đã bỏ chặn người dùng.', nextBlocked ? 'info' : 'success');
            onChanged();
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setBusy(false);
        }
    }

    return (
        <>
            <AppButton
                variant={isBlocked ? 'secondary' : 'danger'}
                loading={busy}
                onClick={() => {
                    setError('');
                    if (isBlocked) void execute(false);
                    else setConfirming(true);
                }}
            >
                <ProhibitIcon size={18} aria-hidden />
                {isBlocked ? 'Bỏ chặn' : 'Chặn'}
            </AppButton>
            {error && !confirming && <span className="field-error">{error}</span>}
            {confirming && (
                <ConfirmDialog
                    title="Chặn người dùng"
                    message="Bạn và người này sẽ không thể nhắn tin hoặc xem bài viết của nhau cho tới khi bỏ chặn."
                    confirmLabel="Chặn"
                    danger
                    loading={busy}
                    error={error}
                    onClose={() => {
                        if (!busy) setConfirming(false);
                    }}
                    onConfirm={() => execute(true)}
                />
            )}
        </>
    );
}

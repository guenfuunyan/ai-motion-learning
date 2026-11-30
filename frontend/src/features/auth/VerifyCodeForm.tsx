import { useState, type FormEvent } from 'react';
import { errorMessage } from '../../shared/api/errors';
import type { Role } from '../../shared/api/types';
import { AppButton, AppInput, ErrorBanner, Notice } from '../../shared/ui';
import { checkVerifyCode, getVerifyCode } from './api';
import { validatePhone } from './validation';

export function VerifyCodeForm(props: { initialPhone?: string; initialCode?: string; roleHint?: Role }) {
    const [phone, setPhone] = useState(props.initialPhone ?? '');
    const [code, setCode] = useState('');
    // Backend chưa gửi SMS: mã được trả thẳng trong response nên hiển thị để dùng khi demo.
    const [serverCode, setServerCode] = useState(props.initialCode ?? '');
    const [touched, setTouched] = useState(false);
    const [busy, setBusy] = useState<'check' | 'resend' | ''>('');
    const [error, setError] = useState('');

    const phoneError = validatePhone(phone);

    async function run(kind: 'check' | 'resend', task: () => Promise<unknown>) {
        setTouched(true);
        if (phoneError || busy) return;
        setBusy(kind);
        setError('');
        try {
            await task();
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setBusy('');
        }
    }

    function submit(event: FormEvent) {
        event.preventDefault();
        if (!code.trim()) return setError('Vui lòng nhập mã xác minh.');
        void run('check', () => checkVerifyCode(phone, code.trim(), props.roleHint));
    }

    return (
        <form onSubmit={submit} noValidate>
            <AppInput
                label="Số điện thoại"
                inputMode="numeric"
                value={phone}
                onChange={(e) => setPhone(e.target.value.trim())}
                error={touched ? phoneError : ''}
            />
            <AppInput label="Mã xác minh" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
            {serverCode && (
                <Notice>
                    Mã từ server (chưa có SMS): <strong>{serverCode}</strong>
                </Notice>
            )}
            <ErrorBanner message={error} />
            <AppButton type="submit" loading={busy === 'check'}>
                Xác minh
            </AppButton>
            <AppButton
                variant="link"
                loading={busy === 'resend'}
                onClick={() => run('resend', async () => setServerCode((await getVerifyCode(phone)).verifyCode))}
            >
                Lấy lại mã
            </AppButton>
        </form>
    );
}

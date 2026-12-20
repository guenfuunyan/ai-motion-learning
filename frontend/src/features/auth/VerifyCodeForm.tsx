import { useState, type FormEvent } from 'react';
import { errorMessage } from '../../shared/api/errors';
import type { Role } from '../../shared/api/types';
import { AppButton, AppInput, ErrorBanner, Notice } from '../../shared/ui';
import { checkVerifyCode, getVerifyCode } from './api';
import { validatePhone } from './validation';

export function VerifyCodeForm(props: { initialPhone?: string; initialCode?: string; roleHint?: Role }) {
    const [phone, setPhone] = useState(props.initialPhone ?? '');
    const [code, setCode] = useState('');
    // Khi server bật EXPOSE_VERIFY_CODE, mã được trả thẳng trong response nên hiển thị để dùng khi demo;
    // ngược lại mã chỉ được gửi tới số điện thoại và ô này không có mã để hiện.
    const [serverCode, setServerCode] = useState(props.initialCode ?? '');
    const [sent, setSent] = useState(Boolean(props.initialPhone));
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

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const focus = (name: string) => event.currentTarget.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.focus();
        if (phoneError) {
            setTouched(true);
            return focus('phonenumber');
        }
        if (!code.trim()) {
            focus('code');
            return setError('Vui lòng nhập mã xác minh.');
        }
        void run('check', () => checkVerifyCode(phone, code.trim(), props.roleHint));
    }

    return (
        <form onSubmit={submit} noValidate>
            <AppInput
                label="Số điện thoại"
                name="phonenumber"
                type="tel"
                inputMode="numeric"
                autoComplete="username"
                spellCheck={false}
                value={phone}
                onChange={(e) => setPhone(e.target.value.trim())}
                error={touched ? phoneError : ''}
            />
            <AppInput
                label="Mã xác minh"
                name="code"
                autoComplete="one-time-code"
                spellCheck={false}
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value)}
            />
            {serverCode ? (
                <Notice>
                    Chưa có SMS, mã của bạn từ máy chủ là{' '}
                    <strong className="verify-code" translate="no">
                        {serverCode}
                    </strong>
                </Notice>
            ) : (
                sent && <Notice>Mã xác minh đã được gửi tới số điện thoại của bạn. Chưa nhận được thì bấm “Lấy lại mã”.</Notice>
            )}
            <ErrorBanner message={error} />
            <AppButton type="submit" className="btn-block" loading={busy === 'check'}>
                Xác minh
            </AppButton>
            <AppButton
                variant="link"
                className="btn-block"
                loading={busy === 'resend'}
                onClick={() =>
                    run('resend', async () => {
                        setServerCode((await getVerifyCode(phone)).verifyCode ?? '');
                        setSent(true);
                    })
                }
            >
                Lấy lại mã
            </AppButton>
        </form>
    );
}

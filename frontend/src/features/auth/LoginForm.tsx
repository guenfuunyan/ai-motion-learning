import { useState, type FormEvent } from 'react';
import { errorMessage } from '../../shared/api/errors';
import { AppButton, AppInput, ErrorBanner } from '../../shared/ui';
import { login } from './api';
import { validatePassword, validatePhone } from './validation';

export function LoginForm() {
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [touched, setTouched] = useState({ phone: false, password: false });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const phoneError = validatePhone(phone);
    const passwordError = validatePassword(password, phone);

    async function submit(event: FormEvent) {
        event.preventDefault();
        setTouched({ phone: true, password: true });
        if (phoneError || passwordError || busy) return; // sai thì không gọi API
        setBusy(true);
        setError('');
        try {
            await login(phone, password); // thành công -> router tự chuyển trang theo session
        } catch (e) {
            setError(errorMessage(e));
            setBusy(false);
        }
    }

    return (
        <form onSubmit={submit} noValidate>
            <AppInput
                label="Số điện thoại"
                inputMode="numeric"
                autoComplete="username"
                value={phone}
                onChange={(e) => setPhone(e.target.value.trim())}
                onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                error={touched.phone ? phoneError : ''}
            />
            <AppInput
                label="Mật khẩu"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                error={touched.password ? passwordError : ''}
            />
            <ErrorBanner message={error} />
            <AppButton type="submit" loading={busy}>
                Đăng nhập
            </AppButton>
        </form>
    );
}

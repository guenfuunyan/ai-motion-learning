import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, Code, errorMessage } from '../../shared/api/errors';
import { AppButton, AppInput, ErrorBanner } from '../../shared/ui';
import { login } from './api';
import { validatePassword, validatePhone } from './validation';

export function LoginForm({ from }: { from?: string }) {
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [touched, setTouched] = useState({ phone: false, password: false });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [unverified, setUnverified] = useState(false);

    const phoneError = validatePhone(phone);
    const passwordError = validatePassword(password, phone);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setTouched({ phone: true, password: true });
        if (phoneError || passwordError) {
            // sai thì không gọi API, đưa con trỏ tới ô sai đầu tiên
            event.currentTarget.querySelector<HTMLInputElement>(`input[name="${phoneError ? 'phonenumber' : 'password'}"]`)?.focus();
            return;
        }
        if (busy) return;
        setBusy(true);
        setError('');
        setUnverified(false);
        try {
            await login(phone, password); // thành công -> router tự chuyển trang theo session
        } catch (e) {
            // 9995 cũng dùng cho "không tồn tại" (server nói tiếng Anh); chỉ câu tiếng Việt của server mới là "chưa xác minh"
            const notVerified = e instanceof ApiError && e.code === Code.USER_NOT_VALIDATED && /[^\x00-\x7F]/.test(e.serverMessage);
            setUnverified(notVerified);
            setError(notVerified ? e.serverMessage : errorMessage(e));
            setBusy(false);
        }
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
                onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                error={touched.phone ? phoneError : ''}
            />
            <AppInput
                label="Mật khẩu"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                error={touched.password ? passwordError : ''}
            />
            <ErrorBanner message={error} />
            {unverified && (
                <p>
                    <Link to="/verify" state={{ phone, from }}>
                        Nhập mã xác minh
                    </Link>
                </p>
            )}
            <AppButton type="submit" className="btn-block" loading={busy}>
                Đăng nhập
            </AppButton>
        </form>
    );
}

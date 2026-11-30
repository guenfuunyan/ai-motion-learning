import { useState, type FormEvent } from 'react';
import { errorMessage } from '../../shared/api/errors';
import type { Role } from '../../shared/api/types';
import { AppButton, AppInput, ErrorBanner } from '../../shared/ui';
import { signup } from './api';
import { validatePassword, validatePhone, validateRole } from './validation';

export function SignupForm({ onDone }: { onDone: (result: { phone: string; role: Role; code: string }) => void }) {
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [role, setRole] = useState<Role | ''>('');
    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const errors = {
        phone: validatePhone(phone),
        password: validatePassword(password, phone),
        confirm: confirm === password ? '' : 'Mật khẩu nhập lại không khớp.',
        role: validateRole(role),
    };
    const shown = (field: keyof typeof errors) => (touched[field] ? errors[field] : '');
    const touch = (field: string) => () => setTouched((t) => ({ ...t, [field]: true }));

    async function submit(event: FormEvent) {
        event.preventDefault();
        setTouched({ phone: true, password: true, confirm: true, role: true });
        if (Object.values(errors).some(Boolean) || !role || busy) return;
        setBusy(true);
        setError('');
        try {
            const { verifyCode } = await signup(phone, password, role);
            onDone({ phone, role, code: verifyCode });
        } catch (e) {
            // Rule mật khẩu của server có thể thay đổi -> luôn hiển thị lỗi server trả về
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
                onBlur={touch('phone')}
                error={shown('phone')}
            />
            <AppInput
                label="Mật khẩu (6–10 ký tự, chữ và số)"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={touch('password')}
                error={shown('password')}
            />
            <AppInput
                label="Nhập lại mật khẩu"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                onBlur={touch('confirm')}
                error={shown('confirm')}
            />
            <fieldset className="field">
                <legend>Bạn là</legend>
                {(['HV', 'GV'] as const).map((value) => (
                    <label key={value} className="radio">
                        <input type="radio" name="role" checked={role === value} onChange={() => setRole(value)} />
                        {value === 'HV' ? 'Học viên' : 'Giảng viên'}
                    </label>
                ))}
                {shown('role') && <p className="field-error">{shown('role')}</p>}
            </fieldset>
            <ErrorBanner message={error} />
            <AppButton type="submit" loading={busy}>
                Đăng ký
            </AppButton>
        </form>
    );
}

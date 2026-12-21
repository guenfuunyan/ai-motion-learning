import { useState, type FormEvent } from 'react';
import { errorMessage } from '../../shared/api/errors';
import type { Role } from '../../shared/api/types';
import { AppButton, AppInput, ErrorBanner } from '../../shared/ui';
import { signup } from './api';
import { validatePassword, validatePhone, validateRole } from './validation';

const ROLES = [
    { value: 'HV', label: 'Học viên', hint: 'Đăng ký khóa và xem bài mẫu' },
    { value: 'GV', label: 'Giảng viên', hint: 'Đăng bài mẫu và duyệt học viên' },
] as const;

export function SignupForm({ onDone }: { onDone: (result: { phone: string; role: Role; code?: string }) => void }) {
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [role, setRole] = useState<Role | ''>('');
    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    // Thứ tự khóa = thứ tự trên màn hình, để focus đúng ô sai đầu tiên
    const errors = {
        role: validateRole(role),
        phone: validatePhone(phone),
        password: validatePassword(password, phone),
        confirm: confirm === password ? '' : 'Mật khẩu nhập lại không khớp.',
    };
    const shown = (field: keyof typeof errors) => (touched[field] ? errors[field] : '');
    const touch = (field: string) => () => setTouched((t) => ({ ...t, [field]: true }));

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setTouched({ phone: true, password: true, confirm: true, role: true });
        const invalid = (Object.keys(errors) as (keyof typeof errors)[]).find((field) => errors[field]);
        if (invalid) {
            const name = invalid === 'phone' ? 'phonenumber' : invalid;
            event.currentTarget.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.focus();
            return;
        }
        if (!role || busy) return;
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
            <fieldset className="field" aria-describedby={shown('role') ? 'signup-role-error' : undefined}>
                <legend>Bạn là</legend>
                <div className="choices">
                    {ROLES.map((option) => (
                        <label key={option.value} className="choice">
                            <input type="radio" name="role" checked={role === option.value} onChange={() => setRole(option.value)} />
                            <span className="choice-text">
                                {option.label}
                                <small>{option.hint}</small>
                            </span>
                        </label>
                    ))}
                </div>
                {shown('role') && (
                    <p className="field-error" id="signup-role-error" aria-live="polite">
                        {shown('role')}
                    </p>
                )}
            </fieldset>
            <AppInput
                label="Số điện thoại"
                name="phonenumber"
                type="tel"
                inputMode="numeric"
                autoComplete="username"
                spellCheck={false}
                value={phone}
                onChange={(e) => setPhone(e.target.value.trim())}
                onBlur={touch('phone')}
                error={shown('phone')}
            />
            <AppInput
                label="Mật khẩu"
                hint="6–10 ký tự, chỉ chữ không dấu và số."
                name="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={touch('password')}
                error={shown('password')}
            />
            <AppInput
                label="Nhập lại mật khẩu"
                name="confirm"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                onBlur={touch('confirm')}
                error={shown('confirm')}
            />
            <ErrorBanner message={error} />
            <AppButton type="submit" className="btn-block" loading={busy}>
                Đăng ký
            </AppButton>
        </form>
    );
}

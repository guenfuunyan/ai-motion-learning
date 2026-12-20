import { useState, type FormEvent } from 'react';
import { errorMessage } from '../../shared/api/errors';
import { useSession } from '../../shared/session/session';
import { AppButton, AppInput, ErrorBanner, showToast } from '../../shared/ui';
import { changePassword } from './api';
import { validatePassword } from './validation';

type Field = 'current' | 'next' | 'confirm';

export function ChangePasswordForm(props: { onSaved: () => void; onCancel: () => void }) {
    const phone = useSession()?.phonenumber;
    const [values, setValues] = useState({ current: '', next: '', confirm: '' });
    const [submitted, setSubmitted] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const errors: Record<Field, string> = {
        current: validatePassword(values.current),
        next:
            validatePassword(values.next, phone) ||
            (values.next === values.current ? 'Mật khẩu mới phải khác mật khẩu cũ.' : ''),
        confirm: values.confirm === values.next ? '' : 'Mật khẩu nhập lại không khớp.',
    };

    const field = (name: Field, label: string, autoComplete: string, hint?: string) => (
        <AppInput
            label={label}
            hint={hint}
            name={name}
            type="password"
            autoComplete={autoComplete}
            value={values[name]}
            onChange={(e) => setValues((v) => ({ ...v, [name]: e.target.value }))}
            error={submitted ? errors[name] : ''}
        />
    );

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setSubmitted(true);
        const invalid = (['current', 'next', 'confirm'] as const).find((name) => errors[name]);
        if (invalid) {
            event.currentTarget.querySelector<HTMLInputElement>(`input[name="${invalid}"]`)?.focus();
            return;
        }
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            await changePassword(values.current, values.next);
            // Token mới làm khung trang dựng lại nên thông báo của trang cha có thể mất: báo bằng toast.
            showToast('Đã đổi mật khẩu.', 'info');
            props.onSaved();
        } catch (e) {
            setError(errorMessage(e)); // vd. "Mật khẩu cũ không chính xác" từ server
            setBusy(false);
        }
    }

    return (
        <form className="card profile-form" onSubmit={submit} noValidate aria-label="Đổi mật khẩu">
            <h2>Đổi mật khẩu</h2>
            {field('current', 'Mật khẩu hiện tại', 'current-password')}
            {field('next', 'Mật khẩu mới', 'new-password', '6–10 ký tự, chữ không dấu và số.')}
            {field('confirm', 'Nhập lại mật khẩu mới', 'new-password')}
            <ErrorBanner message={error} />
            <div className="row end">
                <AppButton variant="secondary" disabled={busy} onClick={props.onCancel}>
                    Hủy
                </AppButton>
                <AppButton type="submit" loading={busy}>
                    Lưu mật khẩu mới
                </AppButton>
            </div>
        </form>
    );
}

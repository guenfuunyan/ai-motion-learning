import { useEffect, useState, type FormEvent } from 'react';
import { errorMessage } from '../../shared/api/errors';
import { useSession } from '../../shared/session/session';
import { AppButton, AppInput, Avatar, ErrorBanner } from '../../shared/ui';
import { changeInfoAfterSignup, logout } from './api';
import { validateAvatar, validateUsername } from './validation';

export function CompleteProfileForm({ onDone }: { onDone?: () => void }) {
    const session = useSession();
    const [name, setName] = useState(session?.username ?? '');
    const [avatar, setAvatar] = useState<File>();
    const [preview, setPreview] = useState('');
    const [fileError, setFileError] = useState('');
    const [touched, setTouched] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const nameError = validateUsername(name, session?.phonenumber);

    useEffect(() => {
        if (!avatar) return setPreview('');
        const url = URL.createObjectURL(avatar);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [avatar]);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setTouched(true);
        if (nameError) {
            event.currentTarget.querySelector<HTMLInputElement>('input[name="username"]')?.focus();
            return;
        }
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            await changeInfoAfterSignup(name, avatar);
            onDone?.();
        } catch (e) {
            setError(errorMessage(e));
            setBusy(false);
        }
    }

    return (
        <form onSubmit={submit} noValidate>
            <AppInput
                label="Tên hiển thị"
                hint="Tên người khác nhìn thấy, tối đa 50 ký tự."
                name="username"
                autoComplete="name"
                value={name}
                maxLength={50}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => setTouched(true)}
                error={touched ? nameError : ''}
            />
            <div className="field">
                <label htmlFor="avatar">Ảnh đại diện (không bắt buộc)</label>
                <div className="avatar-picker">
                    <Avatar src={preview || (avatar ? '' : session?.avatar)} name={name} size={64} />
                    {/* Input gốc phủ trong suốt lên nút: chữ của nút file mặc định theo ngôn ngữ trình duyệt */}
                    <span className="file-pick">
                        <span className="btn btn-secondary" aria-hidden="true">
                            Chọn ảnh
                        </span>
                        <input
                            id="avatar"
                            name="avatar"
                            type="file"
                            accept="image/*"
                            aria-describedby={fileError ? 'avatar-error' : undefined}
                            onChange={(e) => {
                                const file = e.target.files?.[0];
                                const problem = file ? validateAvatar(file) : '';
                                setFileError(problem);
                                setAvatar(problem ? undefined : file);
                            }}
                        />
                    </span>
                    {avatar && <span className="file-name">{avatar.name}</span>}
                </div>
                {fileError && (
                    <p className="field-error" id="avatar-error" aria-live="polite">
                        {fileError}
                    </p>
                )}
            </div>
            <ErrorBanner message={error} />
            <AppButton type="submit" className="btn-block" loading={busy}>
                {onDone ? 'Lưu hồ sơ' : 'Hoàn tất'}
            </AppButton>
            <AppButton variant="link" className="btn-block" onClick={onDone ?? (() => void logout())}>
                {onDone ? 'Quay lại' : 'Đăng xuất'}
            </AppButton>
        </form>
    );
}

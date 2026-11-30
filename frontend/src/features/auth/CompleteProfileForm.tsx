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

    async function submit(event: FormEvent) {
        event.preventDefault();
        setTouched(true);
        if (nameError || busy) return;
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
                value={name}
                maxLength={50}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => setTouched(true)}
                error={touched ? nameError : ''}
            />
            <div className="field">
                <label htmlFor="avatar">Ảnh đại diện (không bắt buộc)</label>
                <div className="row">
                    <Avatar src={preview} name={name} size={64} />
                    <input
                        id="avatar"
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            const problem = file ? validateAvatar(file) : '';
                            setFileError(problem);
                            setAvatar(problem ? undefined : file);
                        }}
                    />
                </div>
                {fileError && <p className="field-error">{fileError}</p>}
            </div>
            <ErrorBanner message={error} />
            <AppButton type="submit" loading={busy}>
                Hoàn tất
            </AppButton>
            <AppButton variant="link" onClick={onDone ?? (() => void logout())}>
                {onDone ? 'Quay lại' : 'Đăng xuất'}
            </AppButton>
        </form>
    );
}

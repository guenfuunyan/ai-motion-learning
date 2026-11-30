import { useState, type FormEvent } from 'react';
import { errorMessage } from '../../shared/api/errors';
import { AppButton, ErrorBanner } from '../../shared/ui';
import { validateCover } from '../auth/validation';
import { setProfileDetails } from './api';

/** Giới thiệu và ảnh bìa (set_user_info). Tên / ảnh đại diện sửa ở màn khác, xem api.ts. */
export function ProfileDetailsForm(props: { description: string; onSaved: () => void; onCancel: () => void }) {
    const [description, setDescription] = useState(props.description);
    const [cover, setCover] = useState<File>();
    const [fileError, setFileError] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            await setProfileDetails({ description, coverImage: cover });
            props.onSaved();
        } catch (e) {
            setError(errorMessage(e));
            setBusy(false);
        }
    }

    return (
        <form className="card profile-form" onSubmit={submit} aria-label="Sửa giới thiệu">
            <h2>Sửa giới thiệu</h2>
            <div className="field">
                <label htmlFor="profile-description">Giới thiệu</label>
                <textarea
                    id="profile-description"
                    name="description"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                />
            </div>
            <div className="field">
                <label htmlFor="profile-cover">Ảnh bìa (bỏ trống nếu giữ nguyên)</label>
                <div className="row">
                    <span className="file-pick">
                        <span className="btn btn-secondary" aria-hidden="true">
                            Chọn ảnh
                        </span>
                        <input
                            id="profile-cover"
                            name="coverImage"
                            type="file"
                            accept="image/*"
                            aria-describedby={fileError ? 'profile-cover-error' : undefined}
                            onChange={(e) => {
                                const file = e.target.files?.[0];
                                const problem = file ? validateCover(file) : '';
                                setFileError(problem);
                                setCover(problem ? undefined : file);
                            }}
                        />
                    </span>
                    {cover && <span className="file-name">{cover.name}</span>}
                </div>
                {fileError && (
                    <p className="field-error" id="profile-cover-error" aria-live="polite">
                        {fileError}
                    </p>
                )}
            </div>
            <ErrorBanner message={error} />
            <div className="row end">
                <AppButton variant="secondary" disabled={busy} onClick={props.onCancel}>
                    Hủy
                </AppButton>
                <AppButton type="submit" loading={busy}>
                    Lưu giới thiệu
                </AppButton>
            </div>
        </form>
    );
}

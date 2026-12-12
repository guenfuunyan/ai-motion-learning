import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '../../shared/api/errors';
import { readCache, writeCache } from '../../shared/cache/cache';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { useSession } from '../../shared/session/session';
import {
    AppButton,
    Avatar,
    ErrorBanner,
    ListStatus,
    Notice,
    PageHeader,
    Skeleton,
    Toggle,
} from '../../shared/ui';
import { BlockButton, listBlocks } from '../chat';
import { DEFAULT_PUSH_SETTINGS, getPushSettings, setPushSettings, type PushSettings } from './api';
import './settings.css';

type SettingField = { key: keyof PushSettings; label: string; description: string };

const DEVICE_FIELDS: SettingField[] = [
    { key: 'notificationOn', label: 'Nhận thông báo đẩy', description: 'Bật hoặc tắt toàn bộ thông báo đẩy trên thiết bị.' },
    { key: 'soundOn', label: 'Âm thanh', description: 'Phát âm thanh khi có thông báo mới.' },
    { key: 'vibrantOn', label: 'Rung', description: 'Rung thiết bị khi có thông báo mới.' },
    { key: 'ledOn', label: 'Đèn báo', description: 'Nháy đèn thông báo trên thiết bị hỗ trợ.' },
];

const ACTIVITY_FIELDS: SettingField[] = [
    { key: 'likeComment', label: 'Thích và bình luận', description: 'Khi có người thích hoặc bình luận bài viết của bạn.' },
    { key: 'video', label: 'Bài tập và video mới', description: 'Khi giảng viên đăng bài mẫu hoặc có kết quả chấm điểm.' },
    { key: 'requestedFriend', label: 'Yêu cầu khóa học', description: 'Khi có yêu cầu tham gia hoặc duyệt đăng ký khóa học.' },
    { key: 'fromFriends', label: 'Hoạt động trong lớp', description: 'Cập nhật từ giảng viên và học viên cùng lớp.' },
    { key: 'suggestedFriend', label: 'Gợi ý kết nối', description: 'Đề xuất giảng viên và khóa học phù hợp.' },
    { key: 'report', label: 'Báo cáo và kiểm duyệt', description: 'Thông báo liên quan tới báo cáo nội dung.' },
    { key: 'birthday', label: 'Nhắc nhở định kỳ', description: 'Nhắc nhở luyện tập và sự kiện tài khoản.' },
];

function BlockedUsersSection() {
    const { userId } = useSession()!;
    const blocks = usePagedList({
        key: userId,
        cacheKey: `blocks:${userId}`,
        fetchPage: listBlocks,
        getId: (u) => u.id,
    });

    return (
        <section className="settings-section" aria-label="Danh sách đã chặn">
            <div className="section-head">
                <h2>Tài khoản đã chặn</h2>
                <AppButton variant="link" loading={blocks.loading} onClick={blocks.refresh}>
                    Làm mới
                </AppButton>
            </div>
            {blocks.loading && blocks.items.length === 0 ? (
                <Skeleton variant="row" count={2} />
            ) : (
                <ul className="sheet">
                    {blocks.items.map((u) => (
                        <li key={u.id} className="sheet-row">
                            <Link to={`/profile/${encodeURIComponent(u.id)}`} className="person">
                                <Avatar src={u.avatar} name={u.name} />
                                <strong>{u.name}</strong>
                            </Link>
                            <BlockButton userId={u.id} isBlocked onChanged={() => void blocks.refresh()} />
                        </li>
                    ))}
                </ul>
            )}
            <ListStatus
                {...blocks}
                loading={blocks.loading && blocks.items.length > 0}
                count={blocks.items.length}
                emptyMessage="Bạn chưa chặn tài khoản nào."
                onRetry={blocks.refresh}
                onLoadMore={blocks.loadMore}
            />
        </section>
    );
}

export function PushSettingsPage() {
    const { userId } = useSession()!;
    const cacheKey = `push_settings:${userId}`;
    const cached = readCache<PushSettings>(cacheKey);

    const [settings, setSettings] = useState<PushSettings>(cached ?? DEFAULT_PUSH_SETTINGS);
    const [loading, setLoading] = useState(!cached);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [savedNotice, setSavedNotice] = useState('');

    const permissionDenied = typeof Notification !== 'undefined' && Notification.permission === 'denied';

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const fresh = await getPushSettings();
            setSettings(fresh);
            writeCache(cacheKey, fresh);
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setLoading(false);
        }
    }, [cacheKey]);

    useEffect(() => {
        void load();
    }, [load]);

    function updateField(key: keyof PushSettings, value: boolean) {
        setSavedNotice('');
        setSettings((prev) => ({ ...prev, [key]: value }));
    }

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (saving) return;
        setError('');
        setSavedNotice('');
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            setError('Không có kết nối Internet. Vui lòng thử lại khi có mạng.');
            return;
        }
        setSaving(true);
        try {
            await setPushSettings(settings);
            writeCache(cacheKey, settings);
            setSavedNotice('Đã lưu cài đặt thông báo.');
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setSaving(false);
        }
    }

    return (
        <section>
            <PageHeader title="Cài đặt" description="Quản lý thông báo đẩy và danh sách tài khoản đã chặn." onRefresh={load} refreshing={loading} />

            {permissionDenied && (
                <Notice>
                    Quyền thông báo trên trình duyệt hoặc thiết bị đang bị từ chối. Hãy bật lại quyền thông báo trong phần cài đặt trình duyệt để nhận thông báo đẩy.
                </Notice>
            )}
            <ErrorBanner message={error} onRetry={load} />
            {savedNotice && <Notice>{savedNotice}</Notice>}

            {loading && !cached ? (
                <Skeleton variant="card" count={2} />
            ) : (
                <form className="card settings-form" onSubmit={submit}>
                    <h2>Thiết bị và âm thanh</h2>
                    <div className="settings-list">
                        {DEVICE_FIELDS.map((field) => (
                            <Toggle
                                key={field.key}
                                label={field.label}
                                description={field.description}
                                checked={settings[field.key]}
                                disabled={saving || (field.key !== 'notificationOn' && !settings.notificationOn)}
                                onChange={(checked) => updateField(field.key, checked)}
                            />
                        ))}
                    </div>

                    <h3>Loại thông báo</h3>
                    <div className="settings-list">
                        {ACTIVITY_FIELDS.map((field) => (
                            <Toggle
                                key={field.key}
                                label={field.label}
                                description={field.description}
                                checked={settings[field.key]}
                                disabled={saving || !settings.notificationOn}
                                onChange={(checked) => updateField(field.key, checked)}
                            />
                        ))}
                    </div>

                    <div className="row end settings-actions">
                        <AppButton type="submit" loading={saving}>
                            Lưu cài đặt
                        </AppButton>
                    </div>
                </form>
            )}

            <BlockedUsersSection />
        </section>
    );
}


import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    BellIcon,
    ChatCircleIcon,
    ChatsIcon,
    CheckIcon,
    DeviceMobileIcon,
    FilmStripIcon,
    FlagIcon,
    GearIcon,
    HeartIcon,
    UserPlusIcon,
} from '@phosphor-icons/react';
import { errorMessage } from '../../shared/api/errors';
import { writeCache } from '../../shared/cache/cache';
import { formatDateTime } from '../../shared/format/date';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { getSessionRevision, useSession } from '../../shared/session/session';
import { PAGE_SIZE } from '../../config';
import { AppButton, Avatar, Badge, ListStatus, PageHeader, PullToRefresh, Skeleton, showToast } from '../../shared/ui';
import { listNotifications, markNotificationRead, notificationLink, type NotificationItem, type NotificationKind } from './api';

// CONG-03: Import Realtime Hook.
import { useRealtimeEvent } from '../realtime';

import './notifications.css';

function NotificationIcon({ kind }: { kind: NotificationKind }) {
    switch (kind) {
        case 'like':
            return <HeartIcon size={18} aria-hidden />;
        case 'comment':
            return <ChatCircleIcon size={18} aria-hidden />;
        case 'post':
            return <FilmStripIcon size={18} aria-hidden />;
        case 'enrollment':
            return <UserPlusIcon size={18} aria-hidden />;
        case 'message':
            return <ChatsIcon size={18} aria-hidden />;
        case 'report':
            return <FlagIcon size={18} aria-hidden />;
        case 'login':
            return <DeviceMobileIcon size={18} aria-hidden />;
        default:
            return <BellIcon size={18} aria-hidden />;
    }
}

export function NotificationsPage() {
    const { userId, token } = useSession()!;
    const sessionRevision = getSessionRevision();
    const [group, setGroup] = useState<'0' | '1'>('0');
    const [markingId, setMarkingId] = useState('');
    const [unread, setUnread] = useState<number>();
    const mounted = useRef(false);
    const currentGroup = useRef(group);
    currentGroup.current = group;
    useEffect(() => {
        mounted.current = true;
        setUnread(undefined);
        return () => { mounted.current = false; };
    }, [userId, token]);

    const cacheKey = `notifications:${userId}:${group}`;

    const list = usePagedList<NotificationItem>({
        key: `${userId}:${token}:${group}`,
        cacheKey,
        fetchPage: (page) => listNotifications(page, group),
        fetchPrefix: (pages) => listNotifications(0, group, pages * PAGE_SIZE),
        onPage: (page) => setUnread(page.badge),
        getId: (item) => item.id,
    });

    // CONG-03: Tự động làm mới danh sách thông báo
    // khi nhận được sự kiện Realtime.
    useRealtimeEvent('push_notification', () => {
        list.revalidate();
    });
    useRealtimeEvent('reconnected', list.revalidate);

    async function markAsRead(item: NotificationItem) {
        if (item.read || markingId) return;
        setMarkingId(item.id);
        try {
            const badge = await markNotificationRead(item.id);
            if (!mounted.current || sessionRevision !== getSessionRevision()) return;
            if (badge !== undefined) setUnread(badge);
            if (group === currentGroup.current) list.setItems((prev) => {
                if (sessionRevision !== getSessionRevision()) return prev;
                const updated = prev.map((n) =>
                    n.id === item.id
                        ? { ...n, read: true }
                        : n
                );
                writeCache(cacheKey, updated);
                return updated;
            });
            list.revalidate();
        } catch (e) {
            if (mounted.current && sessionRevision === getSessionRevision()) showToast(errorMessage(e), 'error');
        } finally {
            if (mounted.current && sessionRevision === getSessionRevision()) setMarkingId('');
        }
    }

    return (
        <section>
            <PageHeader title="Thông báo" onRefresh={list.refresh} refreshing={list.loading}>
                {unread !== undefined && <Badge variant="gv">Chưa đọc: {unread}</Badge>}
                <Link to="/settings" className="btn btn-secondary">
                    <GearIcon size={18} aria-hidden />
                    Cài đặt
                </Link>
            </PageHeader>

            <div className="tabs" role="tablist" aria-label="Nhóm thông báo">
                <button type="button" role="tab" aria-selected={group === '0'} onClick={() => setGroup('0')}>
                    Tất cả
                </button>
                <button type="button" role="tab" aria-selected={group === '1'} onClick={() => setGroup('1')}>
                    Khóa học và hệ thống
                </button>
            </div>

            <PullToRefresh onRefresh={list.refresh} refreshing={list.loading}>
                {list.loading && list.items.length === 0 ? (
                    <Skeleton variant="row" count={4} />
                ) : (
                    <ul className="sheet">
                        {list.items.map((item) => {
                            const href = notificationLink(item);
                            const time = formatDateTime(item.created);

                            return (
                                <li key={item.id} className={`sheet-row notif-row ${item.read ? '' : 'is-unread'}`}>
                                    <div className="notif-main">
                                        {item.actorAvatar ? (
                                            <Avatar src={item.actorAvatar} name={item.actorName} size={38} />
                                        ) : (
                                            <span className="notif-icon" aria-hidden>
                                                <NotificationIcon kind={item.type} />
                                            </span>
                                        )}

                                        <div className="notif-body">
                                            {href ? (
                                                <Link to={href} className="notif-link" onClick={() => void markAsRead(item)}>
                                                    {item.message}
                                                </Link>
                                            ) : (
                                                <p className="notif-text">{item.message}</p>
                                            )}

                                            <div className="row notif-meta">
                                                {time && <small>{time}</small>}
                                                {!item.read && <Badge variant="gv">Mới</Badge>}
                                            </div>
                                        </div>
                                    </div>

                                    {!item.read && (
                                        <AppButton
                                            variant="link"
                                            loading={markingId === item.id}
                                            onClick={() => void markAsRead(item)}
                                        >
                                            <CheckIcon size={16} aria-hidden />
                                            Đã đọc
                                        </AppButton>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}

                <ListStatus
                    {...list}
                    loading={list.loading && list.items.length > 0}
                    count={list.items.length}
                    emptyMessage="Chưa có thông báo nào."
                    onRetry={list.refresh}
                    onLoadMore={list.loadMore}
                />
            </PullToRefresh>
        </section>
    );
}

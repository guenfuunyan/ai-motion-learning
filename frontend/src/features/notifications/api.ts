
import { PAGE_SIZE } from '../../config';
import { apiRequest, orIfNoData } from '../../shared/api/http';
import type { Page } from '../../shared/api/types';
import { toIsoDate } from '../../shared/posts/normalize';

export type NotificationKind = 'like' | 'comment' | 'post' | 'enrollment' | 'message' | 'report' | 'login' | 'other';

export interface NotificationItem {
    id: string;
    type: NotificationKind;
    title: string;
    message: string;
    created: string;
    read: boolean;
    group: string;
    objectId: string;
    actorId: string;
    actorName: string;
    actorAvatar: string;
}

function asRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function normalizeKind(rawType: unknown): NotificationKind {
    const t = String(rawType ?? '').toLowerCase();
    if (t.includes('like')) return 'like';
    if (t.includes('comment')) return 'comment';
    if (t.includes('post') || t.includes('video') || t.includes('exercise')) return 'post';
    if (t.includes('enroll') || t.includes('course') || t.includes('request')) return 'enrollment';
    if (t.includes('message') || t.includes('chat')) return 'message';
    if (t.includes('report')) return 'report';
    if (t.includes('login') || t.includes('device')) return 'login';
    return 'other';
}

function defaultMessage(kind: NotificationKind, actorName: string): string {
    const who = actorName || 'Ai đó';
    switch (kind) {
        case 'like':
            return `${who} đã thích bài viết của bạn.`;
        case 'comment':
            return `${who} đã bình luận bài viết của bạn.`;
        case 'post':
            return `${who} vừa đăng bài tập hoặc video mới.`;
        case 'enrollment':
            return `${who} có cập nhật về đăng ký khóa học.`;
        case 'message':
            return `${who} đã gửi cho bạn một tin nhắn mới.`;
        case 'report':
            return 'Có cập nhật mới về báo cáo bài viết.';
        case 'login':
            return 'Tài khoản vừa đăng nhập ở một thiết bị khác.';
        default:
            return 'Bạn có thông báo mới.';
    }
}

function normalizeNotification(raw: unknown): NotificationItem {
    const item = asRecord(raw);
    const user = asRecord(item.user ?? item.actor ?? item.sender);
    const kind = normalizeKind(item.type ?? item.kind ?? item.category);
    const actorName = String(user.username ?? user.name ?? item.actorName ?? '');
    const actorAvatar = String(user.avatar ?? item.avatar ?? '');
    const message = String(item.message ?? item.title ?? item.content ?? item.body ?? '') || defaultMessage(kind, actorName);

    return {
        id: String(item.notificationId ?? item.notification_id ?? item.id ?? ''),
        type: kind,
        title: String(item.title ?? ''),
        message,
        created: toIsoDate(String(item.created ?? item.createdAt ?? item.created_at ?? '')),
        read: item.read === '1' || item.read === true || item.isRead === true || item.is_read === '1',
        group: String(item.group ?? '0'),
        objectId: String(item.objectId ?? item.object_id ?? item.postId ?? item.post_id ?? ''),
        actorId: String(user.id ?? item.actorId ?? item.senderId ?? ''),
        actorName,
        // 'app_icon' là ảnh giữ chỗ của thông báo hệ thống (không có người gửi): để trống thì trang hiện biểu tượng loại thông báo
        actorAvatar: actorAvatar === 'app_icon' ? '' : actorAvatar,
    };
}

export interface NotificationPage extends Page<NotificationItem> {
    badge?: number;
}

function readBadge(value: unknown): number | undefined {
    const badge = value === undefined || value === null ? NaN : Number(value);
    return Number.isSafeInteger(badge) && badge >= 0 ? badge : undefined;
}

export async function listNotifications(page: number, group = '0', count = PAGE_SIZE): Promise<NotificationPage> {
    // BE2-017: Không truyền userId khi lấy thông báo cá nhân.
    // Backend tự xác định người dùng thông qua token.
    const data = await orIfNoData(
        apiRequest<unknown>('get_notification', {
            body: {
                index: String(page * count),
                count: String(count),
                group,
            },
        }),
        [],
    );

    const obj = asRecord(data);
    const rawList = Array.isArray(data)
        ? data
        : Array.isArray(obj.data)
          ? obj.data
          : Array.isArray(obj.notifications)
            ? obj.notifications
            : [];

    const items = rawList.map(normalizeNotification).filter((n) => n.id);
    return { items, hasMore: rawList.length >= count, badge: readBadge(obj.badge) };
}

export async function markNotificationRead(notificationId: string): Promise<number | undefined> {
    const result = await apiRequest<unknown>('set_read_notification', { body: { notificationId } });
    window.dispatchEvent(new Event('unread-changed')); // thanh trên cùng đếm lại số chưa đọc
    return readBadge(asRecord(result).badge);
}

export function notificationLink(item: NotificationItem): string {
    const postTypes = ['like', 'comment', 'post', 'new_post', 'post_graded', 'post_grading_failed'];
    if (postTypes.includes(item.type) && item.objectId) {
        return `/posts/${encodeURIComponent(item.objectId)}`;
    }
    if (item.type === 'message' && item.actorId) {
        return `/chat?partner=${encodeURIComponent(item.actorId)}`;
    }
    if (item.type === 'enrollment') {
        return item.actorId ? `/profile/${encodeURIComponent(item.actorId)}` : '/courses';
    }
    if (item.actorId) return `/profile/${encodeURIComponent(item.actorId)}`;
    return '';
}

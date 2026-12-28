// Phần "mạng xã hội" của khung app: số chưa đọc trên thanh trên cùng và cột Người liên hệ.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Avatar } from '../../shared/ui';
import { listConversations, type ConversationSummary } from '../chat/api';
import { listNotifications } from '../notifications/api';
import { useRealtimeEvent } from '../realtime';

const WIDE = '(min-width: 900px)';

function subscribeWide(onChange: () => void) {
    const query = window.matchMedia?.(WIDE);
    query?.addEventListener('change', onChange);
    return () => query?.removeEventListener('change', onChange);
}

export interface SocialSummary {
    contacts: ConversationSummary[];
    unreadMessages: number;
    unreadNotifications: number;
}

/** Chỉ tải khi màn hình đủ rộng để hiện (điện thoại không có hai chỗ này). Lỗi thì giữ số cũ, không báo. */
export function useSocialSummary(): SocialSummary {
    const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia?.(WIDE).matches ?? false);
    const { pathname, search } = useLocation(); // vừa đọc tin/thông báo rồi sang trang khác thì đếm lại
    const [version, setVersion] = useState(0);
    const [contacts, setContacts] = useState<ConversationSummary[]>([]);
    const [unreadNotifications, setUnreadNotifications] = useState(0);
    const reload = () => setVersion((value) => value + 1);
    useRealtimeEvent('push_notification', reload);
    useRealtimeEvent('onmessage', reload);
    useRealtimeEvent('reconnected', reload);
    useEffect(() => {
        window.addEventListener('unread-changed', reload);
        return () => window.removeEventListener('unread-changed', reload);
    }, []);

    useEffect(() => {
        if (!wide) return;
        let active = true;
        listConversations(0).then((page) => { if (active) setContacts(page.items); }, () => undefined);
        listNotifications(0, '0', 1).then((page) => { if (active) setUnreadNotifications(page.badge ?? 0); }, () => undefined);
        return () => { active = false; };
    }, [wide, pathname, search, version]);

    return { contacts, unreadNotifications, unreadMessages: contacts.reduce((sum, contact) => sum + contact.unreadCount, 0) };
}

export function UnreadBadge({ count }: { count: number }) {
    return count > 0 ? <span className="unread-badge num">{count > 99 ? '99+' : count}</span> : null;
}

export function Contacts({ contacts }: { contacts: ConversationSummary[] }) {
    const people = contacts.filter((contact) => contact.partnerId && !contact.isBlocked).slice(0, 12);
    if (people.length === 0) return null;
    return (
        <nav className="contacts" aria-label="Người liên hệ">
            <p className="aside-title">Người liên hệ</p>
            {people.map((contact) => (
                <Link key={contact.partnerId} to={`/chat?partner=${encodeURIComponent(contact.partnerId)}`} className="person">
                    <Avatar src={contact.partnerAvatar} name={contact.partnerName} size={36} />
                    <strong>{contact.partnerName}</strong>
                    <UnreadBadge count={contact.unreadCount} />
                </Link>
            ))}
        </nav>
    );
}

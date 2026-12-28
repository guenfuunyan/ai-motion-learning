import { PAGE_SIZE } from '../../config';
import { apiRequest, orIfNoData } from '../../shared/api/http';
import type { Page, Role } from '../../shared/api/types';
import { invalidatePosts } from '../../shared/posts/cache';
import { toIsoDate } from '../../shared/posts/normalize';
import { getSession } from '../../shared/session/session';

export interface ConversationSummary {
    id: string;
    partnerId: string;
    partnerName: string;
    partnerAvatar: string;
    partnerRole?: Role;
    lastMessage: string;
    lastSenderId: string;
    updatedAt: string;
    unreadCount: number;
    isBlocked: boolean;
}

export interface ChatMessage {
    id: string;
    text: string;
    senderId: string;
    created: string;
    isRead: boolean;
}

export interface ConversationPage {
    items: ChatMessage[];
    hasMore: boolean;
    isBlocked: boolean;
    conversationId: string;
}

export interface BlockedUser {
    id: string;
    name: string;
    avatar: string;
    role?: Role;
}

export type ChatTarget = { partnerId?: string; conversationId?: string };

function targetPayload(target: ChatTarget) {
    if (target.partnerId) return { partnerId: target.partnerId };
    if (target.conversationId) return { conversationId: target.conversationId };
    return {};
}

function asRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function normalizeConversation(raw: unknown): ConversationSummary {
    const item = asRecord(raw);
    const partner = asRecord(item.partner ?? item.Partner);
    const last = asRecord(item.lastMessage ?? item.lastmessage ?? item.last_message ?? item.LastMessage);
    const partnerId = String(partner.id ?? item.partnerId ?? item.partner_id ?? '');
    const lastMessage =
        typeof item.lastMessage === 'string'
            ? item.lastMessage
            : String(last.message ?? last.text ?? last.content ?? item.last_message_text ?? '');
    const rawUnread = item.numNewMessage ?? item.unreadCount ?? item.unread_count;
    const unreadNum = Number(rawUnread);
    const unreadFlag = last.unread === '1' || last.unread === true || item.unread === '1' || item.unread === true;

    return {
        id: String(item.id ?? item.conversationId ?? item.conversation_id ?? partnerId),
        partnerId,
        partnerName: String(partner.username ?? partner.name ?? item.partnerName ?? item.username ?? 'Người dùng'),
        partnerAvatar: String(partner.avatar ?? item.partnerAvatar ?? item.avatar ?? ''),
        partnerRole: (partner.role ?? item.role) as Role | undefined,
        lastMessage,
        lastSenderId: String(last.senderId ?? last.sender_id ?? asRecord(last.sender).id ?? ''),
        updatedAt: toIsoDate(String(last.created ?? last.createdAt ?? item.updatedAt ?? item.created ?? '')),
        unreadCount: rawUnread != null && Number.isFinite(unreadNum) && unreadNum >= 0 ? unreadNum : unreadFlag ? 1 : 0,
        isBlocked: item.isBlocked === '1' || item.is_blocked === '1' || item.isBlocked === true,
    };
}

function normalizeMessage(raw: unknown): ChatMessage {
    const item = asRecord(raw);
    const sender = asRecord(item.sender ?? item.poster ?? item.user);
    return {
        id: String(item.id ?? item.messageId ?? item.message_id ?? ''),
        text: String(item.message ?? item.text ?? item.content ?? ''),
        senderId: String(item.senderId ?? item.sender_id ?? item.userId ?? sender.id ?? ''),
        created: toIsoDate(String(item.created ?? item.createdAt ?? item.created_at ?? '')),
        isRead: item.unread !== '1' && item.unread !== true && item.isRead !== false,
    };
}

function extractArray(data: unknown, keys: string[]): unknown[] {
    if (Array.isArray(data)) return data;
    const obj = asRecord(data);
    for (const key of keys) {
        if (Array.isArray(obj[key])) return obj[key] as unknown[];
    }
    return [];
}

export async function listConversations(page: number, count = PAGE_SIZE): Promise<Page<ConversationSummary>> {
    const data = await orIfNoData(
        apiRequest<unknown>('get_list_conversation', {
            body: { index: String(page * count), count: String(count) },
        }),
        [],
    );
    const rawList = extractArray(data, ['data', 'conversations', 'list']);
    const items = rawList.map(normalizeConversation).filter((c) => c.id || c.partnerId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { items, hasMore: rawList.length >= count };
}

export async function getConversation(target: ChatTarget, page: number, count = PAGE_SIZE): Promise<ConversationPage> {
    const data = await orIfNoData(
        apiRequest<unknown>('get_conversation', {
            body: { ...targetPayload(target), index: String(page * count), count: String(count), latest: '1' },
        }),
        { conversation: [] },
    );
    const obj = asRecord(data);
    const conversation = asRecord(obj.conversation);
    const rawMessages = extractArray(data, ['conversation', 'messages', 'data']);
    const items = rawMessages.map(normalizeMessage).filter((m) => m.id || m.text);
    items.sort((a, b) => {
        if (!a.created || !b.created) return 0;
        return new Date(a.created).getTime() - new Date(b.created).getTime();
    });
    return {
        items,
        hasMore: rawMessages.length >= count,
        isBlocked: obj.is_blocked === '1' || obj.isBlocked === '1' || obj.isBlocked === true || conversation.isBlocked === '1',
        conversationId: String(obj.conversationId ?? obj.id ?? conversation.id ?? target.conversationId ?? ''),
    };
}

export async function sendMessage(target: ChatTarget, message: string): Promise<ChatMessage | null> {
    const data = await apiRequest<unknown>('set_send_message', {
        body: { ...targetPayload(target), message },
    });
    const obj = asRecord(data);
    const candidate = obj.message && typeof obj.message === 'object' ? obj.message : obj;
    const normalized = normalizeMessage(candidate);
    if (!normalized.id && !normalized.text) return null;
    if (!normalized.text) normalized.text = message;
    return normalized;
}

export async function markConversationRead(target: ChatTarget): Promise<void> {
    await apiRequest('set_read_message', { body: targetPayload(target) });
    window.dispatchEvent(new Event('unread-changed')); // thanh trên cùng đếm lại số chưa đọc
}

export async function deleteMessage(messageId: string): Promise<void> {
    await apiRequest('delete_message', { body: { messageId } });
}

export async function deleteConversation(target: ChatTarget): Promise<void> {
    await apiRequest('delete_conversation', { body: targetPayload(target) });
}

/** type: '0' = chặn, '1' = bỏ chặn (theo source backend shirosama1111/beta). */
export async function setBlock(userId: string, block: boolean): Promise<void> {
    const viewer = getSession()?.userId;
    await apiRequest('set_block', { body: { userId, type: block ? '0' : '1' } });
    if (block) invalidatePosts(viewer);
}

/** get_list_blocks dùng offset cho `index` giống get_list_reports. */
export async function listBlocks(page: number): Promise<Page<BlockedUser>> {
    const data = await orIfNoData(
        apiRequest<unknown>('get_list_blocks', {
            body: { index: String(page * PAGE_SIZE), count: String(PAGE_SIZE) },
        }),
        [],
    );
    const rawList = extractArray(data, ['data', 'blocks', 'users']);
    const items = rawList
        .map((raw) => {
            const u = asRecord(raw);
            return {
                id: String(u.id ?? u.userId ?? u.user_id ?? ''),
                name: String(u.username ?? u.name ?? 'Người dùng'),
                avatar: String(u.avatar ?? ''),
                role: u.role as Role | undefined,
            };
        })
        .filter((u) => u.id);
    return { items, hasMore: rawList.length >= PAGE_SIZE };
}

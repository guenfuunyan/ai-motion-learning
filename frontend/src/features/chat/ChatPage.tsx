import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
    ArrowLeftIcon,
    ChatCircleDotsIcon,
    PaperPlaneTiltIcon,
    ProhibitIcon,
    TrashIcon,
    WarningCircleIcon,
} from '@phosphor-icons/react';
import { Code, errorMessage, isCode } from '../../shared/api/errors';
import { formatDateTime } from '../../shared/format/date';
import { mergeById, usePagedList } from '../../shared/hooks/usePagedList';
import { getSessionRevision, useSession } from '../../shared/session/session';
import { PAGE_SIZE } from '../../config';
import {
    AppButton,
    Avatar,
    Badge,
    ConfirmDialog,
    EmptyState,
    ErrorBanner,
    ListStatus,
    Loading,
    Notice,
    PageHeader,
    PullToRefresh,
    Skeleton,
    showToast,
} from '../../shared/ui';
import { CHAT_MESSAGE_MAX, validateChatMessage } from '../auth/validation';
import { getProfile } from '../profile/api';
import {
    deleteConversation,
    deleteMessage,
    getConversation,
    listConversations,
    markConversationRead,
    sendMessage,
    type ChatMessage,
    type ChatTarget,
    type ConversationSummary,
} from './api';
import { BlockButton } from './BlockButton';
// CONG-03: Realtime Hook.
import { useRealtimeEvent } from '../realtime';
import './chat.css';

interface PendingMessage {
    localId: string;
    text: string;
    created: string;
    error: string;
}

type BlockState = 'none' | 'blocked_by_me' | 'blocked';

function ConversationThread({
    target,
    partnerName,
    partnerAvatar,
    hasUnread,
    onBack,
    onRead,
    onSent,
    onMessageDeleted,
    onDeleted,
}: {
    target: ChatTarget;
    partnerName: string;
    partnerAvatar: string;
    hasUnread: boolean;
    onBack: () => void;
    onRead: () => void;
    onSent: (text: string, created: string) => void;
    onMessageDeleted: () => void;
    onDeleted: () => void;
}) {
    const me = useSession()!.userId;
    const sessionRevision = getSessionRevision();
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [pending, setPending] = useState<PendingMessage[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [hasMore, setHasMore] = useState(false);
    const [error, setError] = useState('');
    const [blockState, setBlockState] = useState<BlockState>('none');
    const [draft, setDraft] = useState('');
    const [draftError, setDraftError] = useState('');
    const [sending, setSending] = useState(false);
    const [confirmDeleteThread, setConfirmDeleteThread] = useState(false);
    const [deletingThread, setDeletingThread] = useState(false);
    const [deleteThreadError, setDeleteThreadError] = useState('');
    const [deletingMsgId, setDeletingMsgId] = useState('');

    const pageRef = useRef(0);
    const sendingRef = useRef(false);
    const olderBusyRef = useRef(false);
    const listRef = useRef<HTMLDivElement>(null);
    const scrollRestoreRef = useRef<number | null>(null);
    const shouldScrollBottomRef = useRef(true);
    const localSeqRef = useRef(0);
    const mounted = useRef(false);
    const readRevision = useRef(0);
    const reloading = useRef<{ dirty: boolean } | undefined>(undefined);
    const reading = useRef(false);
    const readContext = useRef({ hasUnread, onRead });
    readContext.current = { hasUnread, onRead };
    const activeSession = () => mounted.current && sessionRevision === getSessionRevision();

    const markRead = useCallback(() => {
        if (!activeSession() || reading.current) return;
        reading.current = true;
        void markConversationRead(target)
            .then(() => { if (activeSession()) readContext.current.onRead(); })
            .catch(() => {})
            .finally(() => { reading.current = false; });
    }, [target.partnerId, target.conversationId, sessionRevision]);

    const loadInitial = useCallback(() => {
        if (!activeSession()) return;
        if (reloading.current) { reloading.current.dirty = true; return; }
        const pending = { dirty: false };
        reloading.current = pending;
        void Promise.resolve().then(async () => {
            while (reloading.current === pending && activeSession()) {
                pending.dirty = false;
                const mine = ++readRevision.current;
                setError('');
                setLoadingOlder(false);
                olderBusyRef.current = false;
                scrollRestoreRef.current = null;
                const current = () => activeSession() && mine === readRevision.current && !pending.dirty;
                try {
                    const [conv, profileResult] = await Promise.all([
                        getConversation(target, 0, (pageRef.current + 1) * PAGE_SIZE),
                        target.partnerId
                            ? getProfile(target.partnerId).then(
                                  (profile) => ({ ok: true as const, profile }),
                                  (err) => ({ ok: false as const, err }),
                              )
                            : Promise.resolve(null),
                    ]);
                    if (!current()) continue;
                    shouldScrollBottomRef.current = true;
                    setMessages(mergeById([], conv.items, (message) => message.id));
                    setHasMore(conv.hasMore);

                    let nextBlock: BlockState = conv.isBlocked ? 'blocked' : 'none';
                    if (profileResult) {
                        if (profileResult.ok) {
                            if (profileResult.profile.isBlocked) nextBlock = 'blocked_by_me';
                        } else if (isCode(profileResult.err, Code.NO_DATA)) {
                            nextBlock = 'blocked';
                        }
                    }
                    setBlockState(nextBlock);

                    if (nextBlock === 'none' && (readContext.current.hasUnread || conv.items.some((m) => !m.isRead && m.senderId !== me))) {
                        markRead();
                    } else if (readContext.current.hasUnread) {
                        readContext.current.onRead();
                    }
                } catch (e) {
                    if (!current()) continue;
                    if (isCode(e, Code.NO_DATA)) {
                        setBlockState('blocked');
                        setMessages([]);
                    } else {
                        setError(errorMessage(e));
                    }
                } finally {
                    if (current()) setLoading(false);
                }
                if (!pending.dirty) break;
            }
            if (reloading.current === pending) reloading.current = undefined;
        });
    }, [target.partnerId, target.conversationId, me, sessionRevision, markRead]);

    useEffect(() => {
        mounted.current = true;
        loadInitial();
        return () => { mounted.current = false; readRevision.current++; reloading.current = undefined; };
    }, [loadInitial]);

    // CONG-03: Cập nhật nội dung hội thoại.
    useRealtimeEvent('onmessage', () => {
        void loadInitial();
    });

    useRealtimeEvent('deletemessage', () => {
        void loadInitial();
    });
    useRealtimeEvent('reconnected', loadInitial);
    useEffect(() => {
        if (hasUnread && !loading && !error && blockState === 'none') markRead();
    }, [hasUnread, loading, error, blockState, markRead]);

    useLayoutEffect(() => {
        const el = listRef.current;
        if (!el) return;
        if (scrollRestoreRef.current !== null) {
            const diff = el.scrollHeight - scrollRestoreRef.current;
            if (diff > 0) el.scrollTop = diff;
            scrollRestoreRef.current = null;
        } else if (shouldScrollBottomRef.current) {
            el.scrollTop = el.scrollHeight;
            shouldScrollBottomRef.current = false;
        }
    }, [messages, pending]);

    const loadOlder = useCallback(async () => {
        if (olderBusyRef.current || reloading.current || !hasMore || loading) return;
        const mine = readRevision.current;
        olderBusyRef.current = true;
        setLoadingOlder(true);
        const container = listRef.current;
        scrollRestoreRef.current = container ? container.scrollHeight : null;
        const nextPage = pageRef.current + 1;
        try {
            const older = await getConversation(target, nextPage);
            if (!activeSession() || mine !== readRevision.current) return;
            pageRef.current = nextPage;
            setMessages((prev) => mergeById(older.items, prev, (m) => m.id));
            setHasMore(older.hasMore);
        } catch (e) {
            if (!activeSession() || mine !== readRevision.current) return;
            scrollRestoreRef.current = null;
            setError(errorMessage(e));
        } finally {
            if (activeSession() && mine === readRevision.current) {
                olderBusyRef.current = false;
                setLoadingOlder(false);
            }
        }
    }, [hasMore, loading, target.partnerId, target.conversationId, sessionRevision]);

    function onMessagesScroll() {
        const el = listRef.current;
        if (!el || !hasMore || olderBusyRef.current || loading) return;
        if (el.scrollTop <= 24) void loadOlder();
    }

    async function deliver(text: string, existingLocalId?: string) {
        if (sendingRef.current || blockState !== 'none') return;
        const problem = validateChatMessage(text);
        if (problem) {
            setDraftError(problem);
            return;
        }
        const trimmed = text.trim();
        const localId = existingLocalId ?? `local-${++localSeqRef.current}`;

        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            const offlineMsg = 'Không có kết nối Internet. Nhấn “Gửi lại” khi có mạng.';
            setPending((prev) => {
                const exists = prev.some((p) => p.localId === localId);
                if (exists) return prev.map((p) => (p.localId === localId ? { ...p, error: offlineMsg } : p));
                return [...prev, { localId, text: trimmed, created: new Date().toISOString(), error: offlineMsg }];
            });
            if (!existingLocalId) setDraft('');
            setDraftError('');
            shouldScrollBottomRef.current = true;
            return;
        }

        sendingRef.current = true;
        setSending(true);
        setDraftError('');
        try {
            const sent = await sendMessage(target, trimmed);
            if (!activeSession()) return;
            if (reloading.current) reloading.current.dirty = true;
            const created = sent?.created || new Date().toISOString();
            const messageItem: ChatMessage = sent ?? {
                id: localId,
                text: trimmed,
                senderId: me,
                created,
                isRead: true,
            };
            if (!messageItem.senderId) messageItem.senderId = me;
            setPending((prev) => prev.filter((p) => p.localId !== localId));
            setMessages((prev) => mergeById(prev, [messageItem], (m) => m.id));
            if (!existingLocalId) setDraft('');
            shouldScrollBottomRef.current = true;
            onSent(trimmed, created);
        } catch (e) {
            if (!activeSession()) return;
            const msg = errorMessage(e);
            setPending((prev) => {
                const exists = prev.some((p) => p.localId === localId);
                if (exists) return prev.map((p) => (p.localId === localId ? { ...p, error: msg } : p));
                return [...prev, { localId, text: trimmed, created: new Date().toISOString(), error: msg }];
            });
            if (!existingLocalId) setDraft('');
            shouldScrollBottomRef.current = true;
        } finally {
            sendingRef.current = false;
            setSending(false);
        }
    }

    function onSubmit(event: FormEvent) {
        event.preventDefault();
        void deliver(draft);
    }

    async function removeMessage(messageId: string) {
        if (deletingMsgId) return;
        setDeletingMsgId(messageId);
        try {
            await deleteMessage(messageId);
            if (!activeSession()) return;
            if (reloading.current) reloading.current.dirty = true;
            setMessages((prev) => prev.filter((m) => m.id !== messageId));
            onMessageDeleted(); // dòng xem trước "tin cuối" ở danh sách hội thoại phải đổi theo
            showToast('Đã xóa tin nhắn.', 'info');
        } catch (e) {
            showToast(errorMessage(e), 'error');
        } finally {
            setDeletingMsgId('');
        }
    }

    async function removeConversation() {
        if (deletingThread) return;
        setDeletingThread(true);
        setDeleteThreadError('');
        try {
            await deleteConversation(target);
            if (!activeSession()) return;
            setConfirmDeleteThread(false);
            showToast('Đã xóa hội thoại.', 'info');
            onDeleted();
        } catch (e) {
            setDeleteThreadError(errorMessage(e));
        } finally {
            setDeletingThread(false);
        }
    }

    const blocked = blockState !== 'none';

    return (
        <div className="card chat-thread">
            <header className="chat-thread-head">
                <div className="row nowrap chat-thread-partner">
                    <AppButton variant="link" className="chat-back" aria-label="Quay lại danh sách" onClick={onBack}>
                        <ArrowLeftIcon size={20} aria-hidden />
                    </AppButton>
                    <Avatar src={partnerAvatar} name={partnerName} size={36} />
                    <div className="person-text">
                        {target.partnerId ? (
                            <Link to={`/profile/${encodeURIComponent(target.partnerId)}`}>
                                <strong>{partnerName || 'Người dùng'}</strong>
                            </Link>
                        ) : (
                            <strong>{partnerName || 'Hội thoại'}</strong>
                        )}
                        {blocked && (
                            <small className="chat-blocked-tag">
                                <ProhibitIcon size={14} aria-hidden /> Đã chặn
                            </small>
                        )}
                    </div>
                </div>
                <div className="row">
                    {target.partnerId && blockState === 'blocked_by_me' && (
                        <BlockButton userId={target.partnerId} isBlocked onChanged={() => void loadInitial()} />
                    )}
                    <AppButton
                        variant="link"
                        aria-label="Xóa hội thoại"
                        disabled={loading || deletingThread}
                        onClick={() => {
                            setDeleteThreadError('');
                            setConfirmDeleteThread(true);
                        }}
                    >
                        <TrashIcon size={18} aria-hidden />
                    </AppButton>
                </div>
            </header>

            {blocked && (
                <Notice>
                    {blockState === 'blocked_by_me'
                        ? 'Bạn đã chặn người dùng này. Hãy bỏ chặn để tiếp tục nhắn tin.'
                        : 'Không thể nhắn tin vì người dùng không tồn tại, đã khóa hoặc đang ở trạng thái chặn.'}
                </Notice>
            )}
            <ErrorBanner message={error} onRetry={() => void loadInitial()} />

            <div ref={listRef} className="chat-messages" data-ptr-scroll onScroll={onMessagesScroll} aria-label="Tin nhắn trong hội thoại">
                {hasMore && (
                    <div className="chat-older">
                        <AppButton variant="secondary" loading={loadingOlder} onClick={() => void loadOlder()}>
                            Tải tin cũ hơn
                        </AppButton>
                    </div>
                )}
                {loading && messages.length === 0 ? (
                    <Loading />
                ) : !error && messages.length === 0 && pending.length === 0 ? (
                    <EmptyState message="Chưa có tin nhắn. Hãy gửi lời chào để bắt đầu trò chuyện." />
                ) : (
                    <ul className="chat-msg-list">
                        {messages.map((msg) => {
                            const mine = msg.senderId === me;
                            const time = formatDateTime(msg.created);
                            return (
                                <li key={msg.id} className={`chat-msg ${mine ? 'is-mine' : 'is-theirs'}`}>
                                    <div className="chat-bubble">
                                        <p>{msg.text}</p>
                                        <div className="chat-msg-meta">
                                            {time && <time dateTime={msg.created}>{time}</time>}
                                            {mine && msg.id && (
                                                <button
                                                    type="button"
                                                    className="chat-msg-del"
                                                    aria-label="Xóa tin nhắn"
                                                    disabled={deletingMsgId === msg.id}
                                                    onClick={() => void removeMessage(msg.id)}
                                                >
                                                    Xóa
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </li>
                            );
                        })}
                        {pending.map((item) => (
                            <li key={item.localId} className="chat-msg is-mine is-failed">
                                <div className="chat-bubble">
                                    <p>{item.text}</p>
                                    <div className="chat-msg-failed">
                                        <WarningCircleIcon size={14} aria-hidden />
                                        <span>Chưa gửi được: {item.error}</span>
                                    </div>
                                    <div className="row chat-failed-actions">
                                        <AppButton variant="link" disabled={sending} onClick={() => void deliver(item.text, item.localId)}>
                                            Gửi lại
                                        </AppButton>
                                        <AppButton
                                            variant="link"
                                            onClick={() => setPending((prev) => prev.filter((p) => p.localId !== item.localId))}
                                        >
                                            Xóa
                                        </AppButton>
                                    </div>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <form className="chat-composer" onSubmit={onSubmit} noValidate>
                <div className="chat-composer-row">
                    <textarea
                        name="message"
                        rows={2}
                        aria-label="Nhập tin nhắn"
                        placeholder={blocked ? 'Không thể nhắn tin khi đang chặn…' : 'Nhập tin nhắn…'}
                        value={draft}
                        disabled={blocked}
                        maxLength={CHAT_MESSAGE_MAX + 50}
                        onChange={(e) => {
                            setDraft(e.target.value);
                            if (draftError) setDraftError('');
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                void deliver(draft);
                            }
                        }}
                    />
                    <AppButton type="submit" loading={sending} disabled={blocked || sending}>
                        {!sending && <PaperPlaneTiltIcon size={18} aria-hidden />}
                        Gửi
                    </AppButton>
                </div>
                {draftError && (
                    <p className="field-error" role="alert">
                        {draftError}
                    </p>
                )}
            </form>

            {confirmDeleteThread && (
                <ConfirmDialog
                    title="Xóa hội thoại"
                    message="Toàn bộ tin nhắn trong hội thoại này sẽ bị xóa khỏi danh sách của bạn."
                    confirmLabel="Xóa hội thoại"
                    danger
                    loading={deletingThread}
                    error={deleteThreadError}
                    onClose={() => {
                        if (!deletingThread) setConfirmDeleteThread(false);
                    }}
                    onConfirm={removeConversation}
                />
            )}
        </div>
    );
}

export function ChatPage() {
    const { userId, token } = useSession()!;
    const [params, setParams] = useSearchParams();
    const navigate = useNavigate();
    const selectedPartner = params.get('partner') ?? '';
    const selectedPartnerName = params.get('name') ?? '';
    const selectedConversationId = params.get('conversation') ?? '';

    const list = usePagedList({
        key: `${userId}:${token}`,
        cacheKey: `conversations:${userId}`,
        fetchPage: listConversations,
        fetchPrefix: (pages) => listConversations(0, pages * PAGE_SIZE),
        getId: (c) => c.id || c.partnerId,
    });

    // CONG-03: Cập nhật danh sách hội thoại.
    useRealtimeEvent('onmessage', () => {
        list.revalidate();
    });

    useRealtimeEvent('deletemessage', () => {
        list.revalidate();
    });
    useRealtimeEvent('reconnected', list.revalidate);

    const active = list.items.find(
        (c) => (selectedPartner && c.partnerId === selectedPartner) || (selectedConversationId && c.id === selectedConversationId),
    );
    const hasSelection = Boolean(selectedPartner || selectedConversationId);
    const activeTarget: ChatTarget | null = selectedPartner
        ? { partnerId: selectedPartner }
        : selectedConversationId
          ? { conversationId: selectedConversationId }
          : null;

    function openConversation(conv: ConversationSummary) {
        if (conv.partnerId) setParams({ partner: conv.partnerId });
        else if (conv.id) setParams({ conversation: conv.id });
    }

    const markReadInList = useCallback(() => {
        list.setItems((prev) =>
            prev.map((c) => {
                const match =
                    (selectedPartner && c.partnerId === selectedPartner) ||
                    (selectedConversationId && c.id === selectedConversationId);
                return match ? { ...c, unreadCount: 0 } : c;
            }),
        );
        list.revalidate();
    }, [list.setItems, list.revalidate, selectedPartner, selectedConversationId]);

    const handleSent = useCallback(
        (text: string, created: string) => {
            list.setItems((prev) => {
                const idx = prev.findIndex(
                    (c) =>
                        (selectedPartner && c.partnerId === selectedPartner) ||
                        (selectedConversationId && c.id === selectedConversationId),
                );
                if (idx === -1) return prev;
                const updated = { ...prev[idx], lastMessage: text, updatedAt: created, unreadCount: 0 };
                return [updated, ...prev.slice(0, idx), ...prev.slice(idx + 1)];
            });
            if (!active) void list.refresh();
        },
        [active, list.refresh, list.setItems, selectedConversationId, selectedPartner],
    );

    return (
        <section className="chat-page">
            <PageHeader title="Tin nhắn" onRefresh={list.refresh} refreshing={list.loading} />
            <div className={`chat-layout ${hasSelection ? 'has-active' : ''}`}>
                <aside className="chat-sidebar" aria-label="Danh sách hội thoại">
                    <PullToRefresh onRefresh={list.refresh} refreshing={list.loading}>
                        {list.loading && list.items.length === 0 ? (
                            <Skeleton variant="row" count={4} />
                        ) : (
                            <ul className="sheet">
                                {list.items.map((conv) => {
                                    const isCurrent =
                                        (selectedPartner && conv.partnerId === selectedPartner) ||
                                        (selectedConversationId && conv.id === selectedConversationId);
                                    const time = formatDateTime(conv.updatedAt);
                                    return (
                                        <li key={conv.id || conv.partnerId} className={`sheet-row chat-conv-row ${isCurrent ? 'is-active' : ''}`}>
                                            <button type="button" className="chat-conv-btn" onClick={() => openConversation(conv)}>
                                                <Avatar src={conv.partnerAvatar} name={conv.partnerName} />
                                                <span className="chat-conv-meta">
                                                    <span className="row between nowrap">
                                                        <strong>{conv.partnerName}</strong>
                                                        {conv.unreadCount > 0 && (
                                                            <Badge variant="gv" className="num">
                                                                {conv.unreadCount}
                                                            </Badge>
                                                        )}
                                                    </span>
                                                    <span className="chat-conv-preview">
                                                        {conv.lastMessage || 'Bắt đầu trò chuyện…'}
                                                    </span>
                                                    {time && <small>{time}</small>}
                                                </span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                        <ListStatus
                            {...list}
                            loading={list.loading && list.items.length > 0}
                            count={list.items.length}
                            emptyMessage="Chưa có hội thoại nào. Hãy mở trang cá nhân hoặc danh sách học viên để nhắn tin."
                            emptyAction={<Link to="/courses">Xem khóa học</Link>}
                            onRetry={list.refresh}
                            onLoadMore={list.loadMore}
                        />
                    </PullToRefresh>
                </aside>

                <div className="chat-main">
                    {activeTarget ? (
                        <ConversationThread
                            key={`${token}:${selectedPartner || selectedConversationId}`}
                            target={activeTarget}
                            partnerName={active?.partnerName || selectedPartnerName || 'Người dùng'}
                            partnerAvatar={active?.partnerAvatar || ''}
                            hasUnread={(active?.unreadCount ?? 0) > 0}
                            onBack={() => navigate('/chat')}
                            onRead={markReadInList}
                            onSent={handleSent}
                            onMessageDeleted={list.revalidate}
                            onDeleted={() => {
                                list.setItems((prev) =>
                                    prev.filter(
                                        (c) =>
                                            !(selectedPartner && c.partnerId === selectedPartner) &&
                                            !(selectedConversationId && c.id === selectedConversationId),
                                    ),
                                );
                                navigate('/chat', { replace: true });
                            }}
                        />
                    ) : (
                        <div className="card chat-placeholder">
                            <ChatCircleDotsIcon size={32} aria-hidden />
                            <p>Chọn một hội thoại bên trái để xem và gửi tin nhắn.</p>
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}

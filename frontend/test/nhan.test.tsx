import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { validateChatMessage, validateRequiredText } from '../src/features/auth/validation';
import {
    BlockButton,
    ChatButton,
    deleteConversation,
    deleteMessage,
    getConversation,
    listBlocks,
    listConversations,
    markConversationRead,
    sendMessage,
    setBlock,
} from '../src/features/chat';
import { listNotifications, markNotificationRead } from '../src/features/notifications';
import { DEFAULT_PUSH_SETTINGS, getPushSettings, setPushSettings } from '../src/features/settings';
import { integration } from '../src/integration/registry';
import { clearCache, readCache } from '../src/shared/cache/cache';
import { clearSession, setSession } from '../src/shared/session/session';
import { ConfirmDialog, PullToRefresh, ToastViewport, Toggle, clearToasts, showToast } from '../src/shared/ui';
import { gv, hv, mockApi } from './setup';

beforeEach(() => {
    localStorage.clear();
    clearCache();
    clearToasts();
    setSession(hv);
});

afterEach(() => {
    cleanup();
    clearSession('logout');
    clearToasts();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const open = (path: string) =>
    render(
        <MemoryRouter initialEntries={[path]}>
            <AppRoutes />
        </MemoryRouter>,
    );

describe('hợp đồng API của Nhân', () => {
    it('chat & block gửi đúng field theo DTO backend', async () => {
        const calls = mockApi((c) => {
            if (c.path === 'get_list_conversation') return { data: [] };
            if (c.path === 'get_conversation') return { data: { conversation: [], is_blocked: '0' } };
            if (c.path === 'get_list_blocks') return { data: [] };
            return { data: {} };
        });

        await listConversations(0);
        await getConversation({ partnerId: 'gv-1' }, 1);
        await sendMessage({ partnerId: 'gv-1' }, 'Chào thầy');
        await markConversationRead({ partnerId: 'gv-1' });
        await deleteMessage('m1');
        await deleteConversation({ partnerId: 'gv-1' });
        await setBlock('gv-1', true);
        await setBlock('gv-1', false);
        await listBlocks(1);

        expect(calls[0]).toMatchObject({ path: 'get_list_conversation', body: { token: hv.token, index: '0', count: '20' } });
        expect(calls[1]).toMatchObject({ path: 'get_conversation', body: { token: hv.token, partnerId: 'gv-1', index: '20', count: '20', latest: '1' } });
        expect(calls[2]).toMatchObject({ path: 'set_send_message', body: { token: hv.token, partnerId: 'gv-1', message: 'Chào thầy' } });
        expect(calls[3]).toMatchObject({ path: 'set_read_message', body: { token: hv.token, partnerId: 'gv-1' } });
        expect(calls[4]).toMatchObject({ path: 'delete_message', body: { token: hv.token, messageId: 'm1' } });
        expect(calls[5]).toMatchObject({ path: 'delete_conversation', body: { token: hv.token, partnerId: 'gv-1' } });
        expect(calls[6]).toMatchObject({ path: 'set_block', body: { token: hv.token, userId: 'gv-1', type: '0' } });
        expect(calls[7]).toMatchObject({ path: 'set_block', body: { token: hv.token, userId: 'gv-1', type: '1' } });
        // get_list_blocks dùng offset cho index
        expect(calls[8]).toMatchObject({ path: 'get_list_blocks', body: { token: hv.token, index: '20', count: '20' } });
    });

    it('thông báo hệ thống (avatar giữ chỗ app_icon) không bị coi là ảnh người gửi', async () => {
        mockApi((c) => {
            if (c.path === 'get_notification') {
                return { data: [{ id: 'n9', type: 'post_graded', message: 'Bài nộp của bạn đã được chấm: 80.98 điểm.', avatar: 'app_icon', read: '0' }] };
            }
            return { data: {} };
        });
        const page = await listNotifications(0, '0');
        expect(page.items[0]).toMatchObject({ type: 'post', actorAvatar: '' });
    });

    it('notification & push settings gửi đúng field theo DTO backend', async () => {
        const calls = mockApi((c) => {
            if (c.path === 'get_notification') return { data: [] };
            if (c.path === 'get_push_settings') return { data: { notificationOn: '1', soundOn: '0' } };
            return { data: {} };
        });

        await listNotifications(0, '1');
        await markNotificationRead('n1');
        const settings = await getPushSettings();
        expect(settings.soundOn).toBe(false);
        await setPushSettings({ ...DEFAULT_PUSH_SETTINGS, soundOn: false });

        expect(calls[0]).toMatchObject({
            path: 'get_notification',
            body: { token: hv.token, index: '0', count: '20', group: '1' },
        });
        expect(calls[0].body).not.toHaveProperty('userId');
        expect(calls[1]).toMatchObject({ path: 'set_read_notification', body: { token: hv.token, notificationId: 'n1' } });
        expect(calls[2]).toMatchObject({ path: 'get_push_settings', body: { token: hv.token } });
        expect(calls[3]).toMatchObject({
            path: 'set_push_settings',
            body: {
                token: hv.token,
                likeComment: '1',
                fromFriends: '1',
                requestedFriend: '1',
                suggestedFriend: '1',
                birthday: '0',
                video: '1',
                report: '1',
                soundOn: '0',
                notificationOn: '1',
                vibrantOn: '1',
                ledOn: '1',
            },
        });
    });
});

describe('validation và UI dùng chung của Nhân', () => {
    it('validation tin nhắn và văn bản bắt buộc', () => {
        expect(validateChatMessage('   ')).not.toBe('');
        expect(validateChatMessage('Xin chào')).toBe('');
        expect(validateChatMessage('a'.repeat(2001))).not.toBe('');
        expect(validateRequiredText('', 'lý do')).toContain('lý do');
        expect(validateRequiredText('Hợp lệ', 'lý do')).toBe('');
    });

    it('Toggle, ConfirmDialog, Toast và PullToRefresh hoạt động đúng', async () => {
        const onChange = vi.fn();
        const onConfirm = vi.fn();
        const onRefresh = vi.fn();

        render(
            <>
                <Toggle label="Âm thanh" checked={false} onChange={onChange} />
                <PullToRefresh onRefresh={onRefresh} refreshing={false}>
                    <div>Nội dung</div>
                </PullToRefresh>
                <ConfirmDialog title="Xác nhận" message="Tiếp tục?" onConfirm={onConfirm} onClose={() => {}} />
                <ToastViewport />
            </>,
        );

        fireEvent.click(screen.getByRole('switch', { name: 'Âm thanh' }));
        expect(onChange).toHaveBeenCalledWith(true);

        screen.getByRole('dialog', { hidden: true }).setAttribute('open', '');
        fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
        expect(onConfirm).toHaveBeenCalledTimes(1);

        const ptr = screen.getByText('Nội dung').parentElement!;
        fireEvent.touchStart(ptr, { touches: [{ clientY: 0 }] });
        fireEvent.touchMove(ptr, { touches: [{ clientY: 140 }] });
        expect(screen.getByText('Thả để làm mới')).toBeTruthy();
        fireEvent.touchEnd(ptr);
        expect(onRefresh).toHaveBeenCalledTimes(1);

        act(() => {
            showToast('Đã lưu thành công', 'success', 0);
        });
        expect(screen.getByText('Đã lưu thành công')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
        expect(screen.queryByText('Đã lưu thành công')).toBeNull();
    });

    it('registry đã cắm đủ ChatButton, BlockButton và 3 route của Nhân', () => {
        expect(integration.ChatButton).toBe(ChatButton);
        expect(integration.BlockButton).toBe(BlockButton);
        expect(integration.routes.map((r) => r.path)).toEqual(
            expect.arrayContaining(['/chat', '/notifications', '/settings']),
        );
    });
});

describe('luồng Chat 1-1 và Chặn/Bỏ chặn', () => {
    it('mở chat, đánh dấu đã đọc, validate rỗng, gửi tin và tải tin cũ', async () => {
        let read = false;
        const calls = mockApi((c) => {
            if (c.path === 'set_read_message') { read = true; return { data: {} }; }
            if (c.path === 'get_list_conversation') {
                return {
                    data: [
                        {
                            id: 'c1',
                            partner: { id: gv.userId, username: gv.username, avatar: '' },
                            lastMessage: { message: 'Chào em', created: '2026-12-01T10:00:00.000Z', unread: read ? '0' : '1' },
                            numNewMessage: read ? 0 : 1,
                        },
                    ],
                };
            }
            if (c.path === 'get_user_info') return { data: { id: gv.userId, username: gv.username, role: 'GV', isBlocked: '0' } };
            if (c.path === 'get_conversation') {
                if (c.body?.index === '0') {
                    return {
                        data: {
                            is_blocked: '0',
                            conversation: Array.from({ length: 20 }, (_, i) => ({
                                id: `m-${i}`,
                                message: i === 19 ? 'Tin mới nhất' : `Tin ${i}`,
                                senderId: gv.userId,
                                created: `2026-12-01T10:${String(i).padStart(2, '0')}:00.000Z`,
                            })),
                        },
                    };
                }
                return {
                    data: {
                        is_blocked: '0',
                        conversation: [{ id: 'm-old', message: 'Tin nhắn cũ hơn', senderId: hv.userId, created: '2026-12-01T09:00:00.000Z' }],
                    },
                };
            }
            if (c.path === 'set_send_message') {
                return { data: { id: 'm-new', message: c.body?.message, senderId: hv.userId, created: '2026-12-01T11:00:00.000Z' } };
            }
            return { data: {} };
        });

        open(`/chat?partner=${gv.userId}&name=${gv.username}`);
        expect(await screen.findByText('Tin mới nhất')).toBeTruthy();
        await waitFor(() => expect(calls.some((c) => c.path === 'set_read_message')).toBe(true));

        // Không gửi chuỗi rỗng
        fireEvent.click(screen.getByRole('button', { name: 'Gửi' }));
        expect(screen.getByText('Tin nhắn không được để trống.')).toBeTruthy();
        expect(calls.some((c) => c.path === 'set_send_message')).toBe(false);

        // Gửi tin hợp lệ
        fireEvent.change(screen.getByLabelText('Nhập tin nhắn'), { target: { value: 'Em chào thầy ạ' } });
        fireEvent.click(screen.getByRole('button', { name: 'Gửi' }));
        expect(await screen.findByText('Em chào thầy ạ')).toBeTruthy();

        // Tải tin cũ hơn
        fireEvent.click(screen.getByRole('button', { name: 'Tải tin cũ hơn' }));
        expect(await screen.findByText('Tin nhắn cũ hơn')).toBeTruthy();
    });

    it('mất mạng không gọi API, hiển thị tin gửi lỗi và cho phép gửi lại', async () => {
        let online = false;
        vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
        const calls = mockApi((c) => {
            if (c.path === 'get_list_conversation') return { code: '9994' };
            if (c.path === 'get_conversation') return { data: { conversation: [], is_blocked: '0' } };
            if (c.path === 'get_user_info') return { data: { id: gv.userId, username: gv.username, role: 'GV', isBlocked: '0' } };
            if (c.path === 'set_send_message') {
                return { data: { id: 'm-retry', message: c.body?.message, senderId: hv.userId, created: '2026-12-01T11:00:00.000Z' } };
            }
            return { data: {} };
        });

        // Mở khi còn mạng để tải thread, sau đó mất mạng lúc gửi
        online = true;
        open(`/chat?partner=${gv.userId}&name=${gv.username}`);
        await screen.findByText(/Chưa có tin nhắn/);

        online = false;
        fireEvent.change(screen.getByLabelText('Nhập tin nhắn'), { target: { value: 'Tin lúc mất mạng' } });
        fireEvent.click(screen.getByRole('button', { name: 'Gửi' }));

        expect(await screen.findByText(/Chưa gửi được/)).toBeTruthy();
        expect(calls.filter((c) => c.path === 'set_send_message')).toHaveLength(0);

        online = true;
        fireEvent.click(screen.getByRole('button', { name: 'Gửi lại' }));
        await waitFor(() => expect(calls.filter((c) => c.path === 'set_send_message')).toHaveLength(1));
        expect(screen.queryByText(/Chưa gửi được/)).toBeNull();
    });

    it('chặn gửi tin khi đang block và BlockButton bỏ chặn được', async () => {
        const calls = mockApi((c) => {
            if (c.path === 'get_list_conversation') return { code: '9994' };
            if (c.path === 'get_conversation') return { data: { conversation: [], is_blocked: '0' } };
            if (c.path === 'get_user_info') return { data: { id: gv.userId, username: gv.username, role: 'GV', isBlocked: '1' } };
            return { data: {} };
        });

        open(`/chat?partner=${gv.userId}&name=${gv.username}`);
        expect(await screen.findByText(/Bạn đã chặn người dùng này/)).toBeTruthy();
        expect(screen.getByLabelText('Nhập tin nhắn')).toHaveProperty('disabled', true);
        expect(calls.filter((c) => c.path === 'set_send_message')).toHaveLength(0);

        fireEvent.click(screen.getByRole('button', { name: 'Bỏ chặn' }));
        await waitFor(() => expect(calls.some((c) => c.path === 'set_block' && c.body?.type === '1')).toBe(true));
    });

    it('xóa tin nhắn và xóa hội thoại', async () => {
        const calls = mockApi((c) => {
            if (c.path === 'get_list_conversation') {
                return {
                    data: [{ id: 'c1', partner: { id: gv.userId, username: gv.username }, lastMessage: 'Xin chào' }],
                };
            }
            if (c.path === 'get_user_info') return { data: { id: gv.userId, username: gv.username, role: 'GV', isBlocked: '0' } };
            if (c.path === 'get_conversation') {
                return {
                    data: {
                        is_blocked: '0',
                        conversation: [{ id: 'm1', message: 'Tin cần xóa', senderId: hv.userId, created: '2026-12-01T10:00:00.000Z' }],
                    },
                };
            }
            return { data: {} };
        });

        open(`/chat?partner=${gv.userId}&name=${gv.username}`);
        expect(await screen.findByText('Tin cần xóa')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Xóa tin nhắn' }));
        await waitFor(() => expect(screen.queryByText('Tin cần xóa')).toBeNull());
        expect(calls.some((c) => c.path === 'delete_message' && c.body?.messageId === 'm1')).toBe(true);

        fireEvent.click(screen.getByRole('button', { name: 'Xóa hội thoại' }));
        const dialog = screen.getByRole('dialog', { hidden: true });
        dialog.setAttribute('open', '');
        fireEvent.click(screen.getAllByRole('button', { name: 'Xóa hội thoại' }).pop()!);
        await waitFor(() => expect(calls.some((c) => c.path === 'delete_conversation')).toBe(true));
    });
});

describe('xóa tin nhắn cập nhật danh sách hội thoại', () => {
    it('dòng "tin cuối" ở cột trái đổi theo sau khi xóa tin', async () => {
        let deleted = false;
        mockApi((c) => {
            if (c.path === 'delete_message') {
                deleted = true;
                return { data: {} };
            }
            if (c.path === 'get_list_conversation') {
                return {
                    data: [{ id: 'c1', partner: { id: gv.userId, username: gv.username }, lastMessage: deleted ? 'Tin cũ hơn' : 'Tin mới nhất' }],
                };
            }
            if (c.path === 'get_user_info') return { data: { id: gv.userId, username: gv.username, role: 'GV', isBlocked: '0' } };
            if (c.path === 'get_conversation') {
                return {
                    data: {
                        is_blocked: '0',
                        conversation: deleted
                            ? []
                            : [{ id: 'm1', message: 'Tin mới nhất', senderId: hv.userId, created: '2026-12-01T10:00:00.000Z' }],
                    },
                };
            }
            return { data: {} };
        });

        open(`/chat?partner=${gv.userId}&name=${gv.username}`);
        expect(await screen.findByText('Tin mới nhất', { selector: '.chat-conv-preview' })).toBeTruthy();
        fireEvent.click(await screen.findByRole('button', { name: 'Xóa tin nhắn' }));
        expect(await screen.findByText('Tin cũ hơn', { selector: '.chat-conv-preview' })).toBeTruthy();
        expect(screen.queryByText('Tin mới nhất', { selector: '.chat-conv-preview' })).toBeNull();
    });
});

describe('luồng Thông báo và Cài đặt', () => {
    it('hiển thị thông báo, chuyển nhóm và đánh dấu đã đọc', async () => {
        let read = false;
        const calls = mockApi((c) => {
            if (c.path === 'set_read_notification') {
                read = true;
                return { data: { badge: '0' } };
            }
            if (c.path === 'get_notification') {
                return {
                    data: { badge: read ? '0' : '1', data: [
                        {
                            id: 'n1',
                            type: 'comment',
                            message: 'Giảng viên đã nhận xét bài tập của bạn',
                            read: read ? '1' : '0',
                            objectId: 'post-1',
                            created: '2026-12-01T10:00:00.000Z',
                        },
                    ] },
                };
            }
            return { data: {} };
        });

        open('/notifications');
        expect(await screen.findByText('Giảng viên đã nhận xét bài tập của bạn')).toBeTruthy();
        expect(readCache(`notifications:${hv.userId}:0`)).toHaveLength(1);
        expect(screen.getByText('Chưa đọc: 1')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Đã đọc' }));
        await waitFor(() => expect(calls.some((c) => c.path === 'set_read_notification' && c.body?.notificationId === 'n1')).toBe(true));
        expect(screen.queryByRole('button', { name: 'Đã đọc' })).toBeNull();
        expect(screen.getByText('Chưa đọc: 0')).toBeTruthy();

        fireEvent.click(screen.getByRole('tab', { name: 'Khóa học và hệ thống' }));
        await waitFor(() => expect(calls.some((c) => c.path === 'get_notification' && c.body?.group === '1')).toBe(true));
    });

    it('cài đặt push, cảnh báo từ chối quyền và danh sách đã chặn', async () => {
        vi.stubGlobal('Notification', { permission: 'denied' });
        const calls = mockApi((c) => {
            if (c.path === 'get_push_settings') return { data: { notificationOn: '1', soundOn: '1', vibrantOn: '1' } };
            if (c.path === 'get_list_blocks') return { data: [{ id: 'u-bad', username: 'Người bị chặn', avatar: '' }] };
            return { data: {} };
        });

        open('/settings');
        expect(await screen.findByText(/Quyền thông báo trên trình duyệt/)).toBeTruthy();
        expect(await screen.findByText('Người bị chặn')).toBeTruthy();

        const soundSwitch = screen.getByRole('switch', { name: 'Âm thanh' });
        fireEvent.click(soundSwitch);
        fireEvent.click(screen.getByRole('button', { name: 'Lưu cài đặt' }));

        await waitFor(() => expect(calls.some((c) => c.path === 'set_push_settings' && c.body?.soundOn === '0')).toBe(true));
        expect(await screen.findByText('Đã lưu cài đặt thông báo.')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Bỏ chặn' }));
        await waitFor(() => expect(calls.some((c) => c.path === 'set_block' && c.body?.userId === 'u-bad' && c.body?.type === '1')).toBe(true));
    });
});

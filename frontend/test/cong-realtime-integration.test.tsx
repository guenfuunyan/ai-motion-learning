
import {
    act,
    cleanup,
    render,
    screen,
    waitFor,
} from '@testing-library/react';

import { MemoryRouter } from 'react-router-dom';

import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { AppRoutes } from '../src/App';

import {
    emitRealtimeEvent,
} from '../src/features/realtime';

import {
    clearSession,
    setSession,
} from '../src/shared/session/session';

import {
    clearCache,
} from '../src/shared/cache/cache';

import { gv, hv, mockApi } from './setup';

beforeEach(() => {
    localStorage.clear();
    clearCache();
    setSession(hv);
});

afterEach(() => {
    cleanup();
    clearSession('logout');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('CONG-03 - Notification Integration', () => {

    it('refreshes notifications when receiving realtime event', async () => {

        let notifications = [
            {
                id: 'n1',
                type: 'post',
                message: 'Thong bao ban dau',
                read: '0',
                objectId: 'post-1',
                created: '2026-12-12T10:00:00.000Z',
            },
        ];

        const calls = mockApi((c) => {
            if (c.path === 'get_notification') {
                return { data: notifications };
            }

            return { data: {} };
        });

        render(
            <MemoryRouter initialEntries={['/notifications']}>
                <AppRoutes />
            </MemoryRouter>,
        );

        expect(
            await screen.findByText('Thong bao ban dau'),
        ).toBeTruthy();

        const before = calls.filter(
            (c) => c.path === 'get_notification',
        ).length;

        notifications = [
            {
                id: 'n2',
                type: 'post',
                message: 'Thong bao realtime moi',
                read: '0',
                objectId: 'post-2',
                created: '2026-12-12T11:00:00.000Z',
            },
            ...notifications,
        ];

        act(() => {
            emitRealtimeEvent('push_notification');
        });

        expect(
            await screen.findByText('Thong bao realtime moi'),
        ).toBeTruthy();

        await waitFor(() => {
            expect(
                calls.filter(
                    (c) => c.path === 'get_notification',
                ).length,
            ).toBeGreaterThan(before);
        });

        expect(
            screen.getAllByText('Thong bao realtime moi'),
        ).toHaveLength(1);

        expect(
            screen.getByText('Thong bao ban dau'),
        ).toBeTruthy();
    });
});

describe('CONG-03 - Chat Realtime Integration', () => {

    function openChat() {
        return render(
            <MemoryRouter
                initialEntries={[
                    `/chat?partner=${gv.userId}&name=${gv.username}`,
                ]}
            >
                <AppRoutes />
            </MemoryRouter>,
        );
    }

    it('refreshes conversation when receiving a new message', async () => {

        let messages = [
            {
                id: 'm1',
                message: 'Tin nhan ban dau',
                senderId: gv.userId,
                created: '2026-12-12T10:00:00.000Z',
            },
        ];

        const calls = mockApi((c) => {
            if (c.path === 'get_list_conversation') {
                return {
                    data: [
                        {
                            id: 'c1',
                            partner: {
                                id: gv.userId,
                                username: gv.username,
                            },
                            lastMessage: 'Hoi thoai demo',
                        },
                    ],
                };
            }

            if (c.path === 'get_user_info') {
                return {
                    data: {
                        id: gv.userId,
                        username: gv.username,
                        role: 'GV',
                        isBlocked: '0',
                    },
                };
            }

            if (c.path === 'get_conversation') {
                return {
                    data: {
                        is_blocked: '0',
                        conversation: messages,
                    },
                };
            }

            return { data: {} };
        });

        openChat();

        expect(
            await screen.findByText('Tin nhan ban dau'),
        ).toBeTruthy();

        const before = calls.filter(
            (c) => c.path === 'get_conversation',
        ).length;

        messages = [
            ...messages,
            {
                id: 'm2',
                message: 'Tin nhan realtime moi',
                senderId: gv.userId,
                created: '2026-12-12T11:00:00.000Z',
            },
        ];

        act(() => {
            emitRealtimeEvent('onmessage');
        });

        expect(
            await screen.findByText('Tin nhan realtime moi'),
        ).toBeTruthy();

        expect(
            screen.getAllByText('Tin nhan realtime moi'),
        ).toHaveLength(1);

        expect(
            screen.getByText('Tin nhan ban dau'),
        ).toBeTruthy();

        await waitFor(() => {
            expect(
                calls.filter(
                    (c) => c.path === 'get_conversation',
                ).length,
            ).toBeGreaterThan(before);
        });
    });

    it('refreshes conversation list after realtime event', async () => {

        let lastMessage = 'Noi dung cu';

        const calls = mockApi((c) => {
            if (c.path === 'get_list_conversation') {
                return {
                    data: [
                        {
                            id: 'c1',
                            partner: {
                                id: gv.userId,
                                username: gv.username,
                            },
                            lastMessage,
                        },
                    ],
                };
            }

            return { data: {} };
        });

        render(
            <MemoryRouter initialEntries={['/chat']}>
                <AppRoutes />
            </MemoryRouter>,
        );

        expect(
            await screen.findByText('Noi dung cu'),
        ).toBeTruthy();

        const before = calls.filter(
            (c) => c.path === 'get_list_conversation',
        ).length;

        lastMessage = 'Noi dung realtime moi';

        act(() => {
            emitRealtimeEvent('onmessage');
        });

        expect(
            await screen.findByText('Noi dung realtime moi'),
        ).toBeTruthy();

        expect(
            screen.queryByText('Noi dung cu'),
        ).toBeNull();

        await waitFor(() => {
            expect(
                calls.filter(
                    (c) => c.path === 'get_list_conversation',
                ).length,
            ).toBeGreaterThan(before);
        });
    });

    it('removes deleted message after realtime event', async () => {

        let messages = [
            {
                id: 'm1',
                message: 'Tin nhan can giu',
                senderId: gv.userId,
                created: '2026-12-12T10:00:00.000Z',
            },
            {
                id: 'm2',
                message: 'Tin nhan bi xoa',
                senderId: gv.userId,
                created: '2026-12-12T11:00:00.000Z',
            },
        ];

        mockApi((c) => {
            if (c.path === 'get_list_conversation') {
                return { data: [] };
            }

            if (c.path === 'get_user_info') {
                return {
                    data: {
                        id: gv.userId,
                        username: gv.username,
                        role: 'GV',
                        isBlocked: '0',
                    },
                };
            }

            if (c.path === 'get_conversation') {
                return {
                    data: {
                        is_blocked: '0',
                        conversation: messages,
                    },
                };
            }

            return { data: {} };
        });

        openChat();

        expect(
            await screen.findByText('Tin nhan bi xoa'),
        ).toBeTruthy();

        messages = messages.filter(
            (message) => message.id !== 'm2',
        );

        act(() => {
            emitRealtimeEvent('deletemessage');
        });

        await waitFor(() => {
            expect(
                screen.queryByText('Tin nhan bi xoa'),
            ).toBeNull();
        });

        expect(
            screen.getByText('Tin nhan can giu'),
        ).toBeTruthy();
    });
});

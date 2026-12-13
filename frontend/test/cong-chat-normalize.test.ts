import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { listConversations } from '../src/features/chat';

import {
    clearSession,
    setSession,
} from '../src/shared/session/session';

import { clearCache } from '../src/shared/cache/cache';

import { hv, gv, mockApi } from './setup';

beforeEach(() => {
    localStorage.clear();
    clearCache();
    setSession(hv);
});

afterEach(() => {
    clearSession('logout');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('BE2-016 - Chat API normalization', () => {
    it('supports actual backend lastmessage field', async () => {
        mockApi((c) => {
            if (c.path === 'get_list_conversation') {
                return {
                    data: {
                        data: [
                            {
                                id: 'c1',
                                partner: {
                                    id: gv.userId,
                                    username: gv.username,
                                    avatar: '',
                                },
                                lastmessage: {
                                    message: 'CONG-03 TEST 04',
                                    created: '2026-12-13T16:49:48.380Z',
                                    unread: '1',
                                },
                                created: '2026-12-08T17:24:05.917Z',
                            },
                        ],
                        numNewMessage: '1',
                    },
                };
            }

            return { data: {} };
        });

        const result = await listConversations(0);

        expect(result.items).toHaveLength(1);

        expect(result.items[0]).toMatchObject({
            id: 'c1',
            partnerId: gv.userId,
            lastMessage: 'CONG-03 TEST 04',
            updatedAt: '2026-12-13T16:49:48.380Z',
            unreadCount: 1,
        });
    });

    it.each([
        'lastMessage',
        'last_message',
        'LastMessage',
    ])('preserves compatibility with %s', async (field) => {
        mockApi((c) => {
            if (c.path === 'get_list_conversation') {
                return {
                    data: [
                        {
                            id: 'c1',
                            partner: {
                                id: gv.userId,
                                username: gv.username,
                            },
                            [field]: {
                                message: 'Tin nhan demo',
                                created: '2026-12-13T16:49:48.380Z',
                                unread: '1',
                            },
                        },
                    ],
                };
            }

            return { data: {} };
        });

        const result = await listConversations(0);

        expect(result.items[0]).toMatchObject({
            lastMessage: 'Tin nhan demo',
            updatedAt: '2026-12-13T16:49:48.380Z',
            unreadCount: 1,
        });
    });
});

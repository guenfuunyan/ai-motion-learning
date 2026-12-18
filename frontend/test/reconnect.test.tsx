import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { emitRealtimeEvent, startRealtimeManager, subscribeRealtimeEvent, type RealtimeArgs } from '../src/features/realtime';
import { clearSession, setSession } from '../src/shared/session/session';
import { readCache } from '../src/shared/cache/cache';
import { gv, hv, mockApi } from './setup';

afterEach(() => {
    cleanup();
    clearSession('logout');
    localStorage.clear();
    vi.unstubAllGlobals();
});

function open(path: string) {
    setSession(hv);
    return render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>);
}

describe('Realtime reconnect', () => {
    it('distinguishes initial authentication, reconnects, and a new login session', () => {
        const events: Array<(...args: RealtimeArgs) => void> = [];
        const stop = startRealtimeManager((_session, emit) => {
            events.push(emit);
            return { disconnect() {} };
        });
        const connected = vi.fn();
        const reconnect = vi.fn();
        const offConnected = subscribeRealtimeEvent('connected', connected);
        const offReconnect = subscribeRealtimeEvent('reconnected', reconnect);
        try {
            setSession(hv);
            events[0]('connected');
            expect(reconnect).not.toHaveBeenCalled();
            events[0]('disconnected');
            events[0]('disconnected');
            events[0]('connected');
            events[0]('connected');
            expect(reconnect).toHaveBeenCalledTimes(1);
            setSession(gv);
            events[0]('disconnected');
            events[0]('connected');
            events[1]('connected');
            expect(reconnect).toHaveBeenCalledTimes(1);
            expect(connected).toHaveBeenCalledTimes(4);
        } finally { offConnected(); offReconnect(); stop(); }
    });

    it('updates conversation list and removes deleted messages while preserving the draft', async () => {
        let messages = [{ messageId: 'm1', message: 'to delete', sender: { id: gv.userId }, created: '2026-12-10T12:00:00Z' }];
        let last = 'to delete';
        const calls = mockApi(({ path }) => {
            if (path === 'get_conversation') return { data: { conversation: { id: 'c1', isBlocked: '0' }, data: messages } };
            if (path === 'get_list_conversation') return { data: { data: [{ id: 'c1', partner: { id: gv.userId, username: 'Teacher' }, lastMessage: last }] } };
            return { data: {} };
        });
        open('/chat?conversation=c1');
        await waitFor(() => expect(screen.getAllByText('to delete').length).toBeGreaterThan(0));
        const draft = screen.getByRole('textbox') as HTMLTextAreaElement;
        fireEvent.change(draft, { target: { value: 'draft survives' } });
        const before = calls.filter((call) => call.path === 'get_conversation').length;
        act(() => emitRealtimeEvent('connected'));
        expect(calls.filter((call) => call.path === 'get_conversation')).toHaveLength(before);
        messages = [{ messageId: 'm2', message: 'new offline message', sender: { id: gv.userId }, created: '2026-12-10T13:00:00Z' }];
        last = 'new offline message';
        act(() => { emitRealtimeEvent('reconnected'); emitRealtimeEvent('reconnected'); });
        await waitFor(() => expect(screen.getAllByText('new offline message')).toHaveLength(2));
        expect(screen.queryByText('to delete')).toBeNull();
        expect(draft.value).toBe('draft survives');
        expect(calls.filter((call) => call.path === 'get_conversation')).toHaveLength(before + 1);
    });

    it('refreshes notifications once for a reconnect burst and uses the server badge', async () => {
        let count = 7;
        const raw = (i: number) => ({ notificationId: `n${i}`, title: `notice ${i}`, read: '0' });
        let items = [raw(1)];
        const calls = mockApi(({ path }) => path === 'get_notification' ? { data: { badge: String(count), data: items } } : {});
        open('/notifications');
        await screen.findByText('Chưa đọc: 7');
        const before = calls.filter((call) => call.path === 'get_notification').length;
        act(() => emitRealtimeEvent('connected'));
        expect(calls.filter((call) => call.path === 'get_notification')).toHaveLength(before);
        items = [raw(2), raw(1)]; count = 8;
        act(() => { emitRealtimeEvent('reconnected'); emitRealtimeEvent('reconnected'); });
        await screen.findByText('Chưa đọc: 8');
        expect(screen.getAllByText('notice 2')).toHaveLength(1);
        expect(readCache(`notifications:${hv.userId}:0`)).toHaveLength(2);
        expect(calls.filter((call) => call.path === 'get_notification')).toHaveLength(before + 1);
    });

    it('discards a reconnect response that completes after switching accounts', async () => {
        const reply = (name: string) => new Response(JSON.stringify({ code: '1000', data: {
            badge: '1', data: [{ notificationId: name, title: name, read: '0' }],
        } }));
        let release!: (value: Response) => void;
        const delayed = new Promise<Response>((resolve) => { release = resolve; });
        let oldReads = 0;
        vi.stubGlobal('fetch', vi.fn((_url, init) => {
            const token = JSON.parse(init.body).token;
            if (token === hv.token) return ++oldReads === 1 ? Promise.resolve(reply('old initial')) : delayed;
            return Promise.resolve(reply('new account'));
        }));
        open('/notifications');
        await screen.findByText('old initial');
        act(() => emitRealtimeEvent('reconnected'));
        await waitFor(() => expect(oldReads).toBe(2));
        act(() => setSession(gv));
        await screen.findByText('new account');
        await act(async () => release(reply('late old account')));
        expect(screen.queryByText('late old account')).toBeNull();
        expect(readCache(`notifications:${hv.userId}:0`)).toBeUndefined();
    });
});

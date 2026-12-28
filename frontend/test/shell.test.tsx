import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { markConversationRead } from '../src/features/chat/api';
import { formatDateTime, formatRelative } from '../src/shared/format/date';
import { clearSession, setSession } from '../src/shared/session/session';
import { hv, mockApi } from './setup';

afterEach(() => { cleanup(); clearSession('logout'); localStorage.clear(); vi.unstubAllGlobals(); });

const open = (wide: boolean) => {
    vi.stubGlobal('matchMedia', () => ({ matches: wide, addEventListener: () => undefined, removeEventListener: () => undefined }));
    const calls = mockApi(({ path }) => {
        if (path === 'get_list_conversation') return { data: [{ id: 'c1', partner: { id: 'gv-1', username: 'Binh' }, numNewMessage: '2' }] };
        if (path === 'get_notification') return { data: { data: [], badge: '5' } };
        return { code: '9994' };
    });
    setSession(hv);
    render(<MemoryRouter initialEntries={['/courses']}><AppRoutes /></MemoryRouter>);
    return calls;
};

describe('khung kiểu Facebook', () => {
    it('màn rộng: có người liên hệ mở chat và số chưa đọc', async () => {
        open(true);
        const contacts = await screen.findByRole('navigation', { name: 'Người liên hệ' });
        expect(within(contacts).getByRole('link', { name: /Binh/ }).getAttribute('href')).toBe('/chat?partner=gv-1');
        expect(within(screen.getByTitle('Tin nhắn')).getByText('2')).toBeTruthy();
        expect(await within(screen.getByTitle('Thông báo')).findByText('5')).toBeTruthy();
    });

    it('đọc xong tin nhắn thì số chưa đọc hết ngay, không cần chuyển trang', async () => {
        let read = false;
        vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }));
        mockApi(({ path }) => {
            if (path === 'set_read_message') { read = true; return { data: {} }; }
            if (path === 'get_list_conversation') return { data: [{ id: 'c1', partner: { id: 'gv-1', username: 'Binh' }, numNewMessage: read ? '0' : '2' }] };
            return { code: '9994' };
        });
        setSession(hv);
        render(<MemoryRouter initialEntries={['/courses']}><AppRoutes /></MemoryRouter>);
        const button = screen.getByTitle('Tin nhắn');
        await within(button).findByText('2');
        await markConversationRead({ partnerId: 'gv-1' });
        await waitFor(() => expect(within(button).queryByText('2')).toBeNull());
    });

    it('điện thoại không tải hai phần này', () => {
        const calls = open(false);
        expect(calls.some(({ path }) => path === 'get_list_conversation' || path === 'get_notification')).toBe(false);
    });

    it('thời gian ngắn gọn, quá một tuần thì ghi đầy đủ', () => {
        const now = Date.parse('2026-12-20T10:00:00.000Z');
        expect(formatRelative('2026-12-20T09:59:40.000Z', now)).toBe('Vừa xong');
        expect(formatRelative('2026-12-20T09:18:00.000Z', now)).toBe('42 phút');
        expect(formatRelative('2026-12-18T09:00:00.000Z', now)).toBe('2 ngày');
        expect(formatRelative('2026-12-01T09:00:00.000Z', now)).toBe(formatDateTime('2026-12-01T09:00:00.000Z'));
        expect(formatRelative('sai', now)).toBe('');
    });
});

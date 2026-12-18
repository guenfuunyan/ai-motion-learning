// Quản trị: backend là chốt chặn quyền (1009/9998). FE phải báo lỗi tiếng Việt và không treo/crash.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminPage } from '../src/features/admin/AdminPage';
import { clearSession, getEndReason, getSession, setSession, useSession } from '../src/shared/session/session';
import { gv, mockApi, type Call } from './setup';

beforeEach(() => {
    localStorage.clear();
    setSession(gv);
});
afterEach(() => {
    cleanup();
    clearSession('logout');
    vi.unstubAllGlobals();
});

const lan = { id: 'hv-5', username: 'Lan', phonenumber: '0911111111', role: 'HV', status: 'ACTIVE', password: 'bi-mat', token: 'bi-mat' };
// Giống PrivateLayout: mất phiên thì gỡ AdminPage ngay.
function WithSession() {
    return useSession() ? <AdminPage /> : <p>Đã đăng xuất</p>;
}
const open = () =>
    render(
        <MemoryRouter>
            <WithSession />
        </MemoryRouter>,
    );

describe('AdminPage khi backend chốt quyền', () => {
    it('PATCH bị 1009: giữ hộp xác nhận, báo "không có quyền", không đăng xuất', async () => {
        const calls = mockApi((c: Call) =>
            c.path === 'users' && c.method === 'GET' ? { data: [lan] } : { code: '1009', status: 403 },
        );
        open();
        fireEvent.click(await screen.findByRole('button', { name: 'Khóa' }));
        screen.getByRole('dialog', { hidden: true }).setAttribute('open', ''); // jsdom chưa có showModal
        fireEvent.click(screen.getByRole('button', { name: 'Khóa tài khoản' }));
        expect((await screen.findByRole('alert')).textContent).toContain('Bạn không có quyền thực hiện thao tác này.');
        expect(screen.getByRole('button', { name: 'Hủy' })).toBeTruthy();
        expect(getSession()).not.toBeNull();
        const patch = calls.find((c) => c.method === 'PATCH')!;
        expect(patch.path).toBe('users/hv-5');
        expect(patch.body).toEqual({ status: 'LOCKED' });
        expect(patch.headers.authorization).toBe('Bearer tok-gv');
        expect(document.body.textContent).not.toContain('bi-mat');
    });

    it('GET /users bị 1009: hiện lỗi tiếng Việt và nút thử lại, không crash', async () => {
        mockApi(() => ({ code: '1009', status: 403 }));
        open();
        expect((await screen.findByRole('alert')).textContent).toContain('Bạn không có quyền thực hiện thao tác này.');
        expect(screen.getByRole('button', { name: /Thử lại/ })).toBeTruthy();
        expect(getSession()).not.toBeNull();
    });

    it('GET /users bị 9998: phiên kết thúc với lý do hết hạn', async () => {
        mockApi(() => ({ code: '9998', status: 401 }));
        open();
        await vi.waitFor(() => expect(getSession()).toBeNull());
        expect(getEndReason()).toBe('expired');
    });
});

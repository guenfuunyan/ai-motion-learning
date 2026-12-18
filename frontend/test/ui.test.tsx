import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { LoginForm } from '../src/features/auth/LoginForm';
import { LikeButton } from '../src/features/interactions/LikeButton';
import { clearSession, setSession } from '../src/shared/session/session';
import { gv, hv, mockApi } from './setup';

beforeEach(() => {
    localStorage.clear();
    setSession(hv);
});
afterEach(() => {
    cleanup();
    clearSession('logout');
    vi.unstubAllGlobals();
});

const at = (path: string) =>
    render(
        <MemoryRouter initialEntries={[path]}>
            <AppRoutes />
        </MemoryRouter>,
    );

describe('LikeButton', () => {
    it('đổi ngay, bấm liên tiếp chỉ gửi một lần', async () => {
        const calls = mockApi(() => ({ data: { like: '6', is_liked: '1' } }));
        render(<LikeButton postId="p" liked={false} count={5} onRefresh={async () => undefined} />);
        const button = screen.getByRole('button');
        fireEvent.click(button);
        fireEvent.click(button);
        expect(button.textContent).toContain('6');
        expect(button.getAttribute('aria-pressed')).toBe('true');
        expect(button.classList.contains('liked')).toBe(true);
        await waitFor(() => expect(calls).toHaveLength(1));
    });

    it('rollback khi API lỗi', async () => {
        mockApi(() => ({ code: '1010' }));
        render(<LikeButton postId="p" liked={false} count={5} onRefresh={async () => undefined} />);
        fireEvent.click(screen.getByRole('button'));
        await screen.findByRole('alert');
        expect(screen.getByRole('button').textContent).toContain('5');
        expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('false');
    });
});

describe('LoginForm', () => {
    it('dữ liệu sai thì không gọi API', () => {
        const calls = mockApi();
        render(<LoginForm />);
        fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '123' } });
        fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
        expect(screen.getByText(/phải đủ 10 số/)).toBeTruthy();
        expect(calls).toHaveLength(0);
    });
});

describe('chặn route', () => {
    beforeEach(() => mockApi(() => ({ code: '9994' })));

    it('chưa đăng nhập -> login', () => {
        clearSession('logout');
        at('/courses');
        expect(screen.getByRole('heading', { name: 'Đăng nhập' })).toBeTruthy();
    });

    it('HV không vào được trang của GV và Quản trị', () => {
        at('/exercises');
        expect(screen.getByText(/không có quyền/)).toBeTruthy();
        cleanup();
        at('/admin');
        expect(screen.getByText(/không có quyền/)).toBeTruthy();
    });

    it('GV không nằm trong VITE_ADMIN_PHONES không thấy Quản trị', () => {
        setSession(gv);
        at('/admin');
        expect(screen.queryByRole('link', { name: 'Quản trị' })).toBeNull();
        expect(screen.getByText(/không có quyền/)).toBeTruthy();
    });

    it('token hết hạn giữa chừng -> rời màn private về login', async () => {
        at('/courses');
        expect(screen.getByRole('heading', { name: 'Khóa học' })).toBeTruthy();
        act(() => clearSession('expired'));
        expect(await screen.findByText(/hết hạn/)).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'Khóa học' })).toBeNull();
    });

    it('chưa hoàn thiện hồ sơ -> màn hồ sơ', () => {
        setSession({ ...hv, needsProfile: true });
        at('/courses');
        expect(screen.getByRole('heading', { name: 'Hoàn thiện hồ sơ' })).toBeTruthy();
    });
});

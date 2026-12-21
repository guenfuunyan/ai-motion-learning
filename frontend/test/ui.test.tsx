import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { LoginForm } from '../src/features/auth/LoginForm';
import { safeFrom } from '../src/features/auth/redirect';
import { SignupForm } from '../src/features/auth/SignupForm';
import { VerifyCodeForm } from '../src/features/auth/VerifyCodeForm';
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

const UNVERIFIED = 'Tài khoản chưa xác minh. Hãy nhập mã xác minh trước khi đăng nhập.';

function signIn() {
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: hv.phonenumber } });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'abc12345' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
}

describe('đăng nhập tài khoản chưa xác minh (9995)', () => {
    beforeEach(() => clearSession('expired'));

    it('hiện câu của server và lối sang màn xác minh với số điện thoại đã nhập', async () => {
        mockApi(() => ({ code: '9995', message: UNVERIFIED }));
        at('/login');
        signIn();
        expect(await screen.findByText(UNVERIFIED)).toBeTruthy();
        fireEvent.click(screen.getByRole('link', { name: 'Nhập mã xác minh' }));
        expect(await screen.findByRole('heading', { name: 'Xác minh tài khoản' })).toBeTruthy();
        expect((screen.getByLabelText('Số điện thoại') as HTMLInputElement).value).toBe(hv.phonenumber);
    });

    it('9995 "không tồn tại" (server nói tiếng Anh) vẫn dùng câu mặc định, không có lối xác minh', async () => {
        mockApi(() => ({ code: '9995', message: 'User is not validated' }));
        render(<MemoryRouter><LoginForm /></MemoryRouter>);
        signIn();
        expect(await screen.findByText('Tài khoản không tồn tại hoặc không hợp lệ.')).toBeTruthy();
        expect(screen.queryByRole('link', { name: 'Nhập mã xác minh' })).toBeNull();
    });
});

describe('mã xác minh khi server không trả verifyCode', () => {
    it('đăng ký xong vẫn chuyển sang bước xác minh, không kèm mã', async () => {
        mockApi(() => ({ data: {} }));
        const onDone = vi.fn();
        render(<SignupForm onDone={onDone} />);
        fireEvent.click(screen.getByLabelText(/Học viên/));
        fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: hv.phonenumber } });
        fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'abc12345' } });
        fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu'), { target: { value: 'abc12345' } });
        fireEvent.click(screen.getByRole('button', { name: 'Đăng ký' }));
        await waitFor(() => expect(onDone).toHaveBeenCalledWith({ phone: hv.phonenumber, role: 'HV', code: undefined }));
    });

    it('có mã thì hiện mã, không có thì báo mã đã được gửi', () => {
        mockApi();
        render(<VerifyCodeForm initialPhone={hv.phonenumber} initialCode="123456" />);
        expect(screen.getByText('123456')).toBeTruthy();
        cleanup();
        render(<VerifyCodeForm initialPhone={hv.phonenumber} />);
        expect(screen.getByText(/Mã xác minh đã được gửi/)).toBeTruthy();
        expect(screen.queryByText(/Chưa có SMS/)).toBeNull();
        cleanup();
        render(<VerifyCodeForm />);
        expect(screen.queryByRole('status')).toBeNull();
    });

    it('"Lấy lại mã" xử lý cả hai kiểu trả lời của server', async () => {
        let reply: Record<string, unknown> = { verifyCode: '654321' };
        mockApi(() => ({ data: reply }));
        render(<VerifyCodeForm initialPhone={hv.phonenumber} />);
        fireEvent.click(screen.getByRole('button', { name: 'Lấy lại mã' }));
        expect(await screen.findByText('654321')).toBeTruthy();
        reply = {};
        fireEvent.click(screen.getByRole('button', { name: 'Lấy lại mã' }));
        expect(await screen.findByText(/Mã xác minh đã được gửi/)).toBeTruthy();
        expect(screen.queryByText('654321')).toBeNull();
    });
});

describe('quay lại trang đang mở sau khi đăng nhập', () => {
    beforeEach(() => mockApi((c) => (c.path === 'login' ? { data: { id: hv.userId, username: hv.username, token: 'tok-new', avatar: '', role: 'HV' } } : { code: '9994' })));

    it('hết phiên ở /courses -> đăng nhập lại về /courses', async () => {
        at('/courses');
        act(() => clearSession('expired'));
        signIn();
        expect(await screen.findByRole('heading', { name: 'Khóa học' })).toBeTruthy();
    });

    it('chưa đăng nhập mà mở thẳng /courses -> sau đăng nhập về /courses', async () => {
        clearSession('expired');
        at('/courses');
        signIn();
        expect(await screen.findByRole('heading', { name: 'Khóa học' })).toBeTruthy();
    });

    it('chủ động đăng xuất rồi đăng nhập thì về trang chính, không về trang cũ', async () => {
        at('/courses');
        act(() => clearSession('logout'));
        signIn();
        expect(await screen.findByRole('heading', { name: 'Bảng tin' })).toBeTruthy();
    });

    it('chỉ nhận đường dẫn nội bộ làm đích quay lại', async () => {
        expect(safeFrom({ from: '/courses?x=1#a' })).toBe('/courses?x=1#a');
        for (const bad of ['//evil.example', '/\\evil.example', 'https://evil.example', 'courses', '', 1, null]) {
            expect(safeFrom({ from: bad })).toBeUndefined();
        }
        expect(safeFrom(null)).toBeUndefined();
        render(
            <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: '//evil.example' } }]}>
                <AppRoutes />
            </MemoryRouter>,
        );
        expect(await screen.findByRole('heading', { name: 'Bảng tin' })).toBeTruthy();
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

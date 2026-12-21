import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChangePasswordForm } from '../src/features/auth/ChangePasswordForm';
import { setProfileDetails } from '../src/features/profile/api';
import { clearSession, getSession, setSession } from '../src/shared/session/session';
import { hv, mockApi } from './setup';

beforeEach(() => {
    localStorage.clear();
    setSession(hv);
});
afterEach(() => {
    cleanup();
    clearSession('logout');
    vi.unstubAllGlobals();
});

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Lưu mật khẩu mới' }));

describe('đổi mật khẩu', () => {
    it('trùng mật khẩu cũ hoặc nhập lại sai thì không gọi API', () => {
        const calls = mockApi();
        render(<ChangePasswordForm onSaved={() => {}} onCancel={() => {}} />);
        type('Mật khẩu hiện tại', 'abc12345');
        type('Mật khẩu mới', 'abc12345');
        type('Nhập lại mật khẩu mới', 'khac1234');
        save();
        expect(screen.getByText(/phải khác mật khẩu cũ/)).toBeTruthy();
        expect(screen.getByText(/không khớp/)).toBeTruthy();
        expect(calls).toHaveLength(0);
    });

    it('gửi đúng field và hiện lỗi của server', async () => {
        const calls = mockApi(() => ({ code: '1004', message: 'Mật khẩu cũ không chính xác' }));
        render(<ChangePasswordForm onSaved={() => {}} onCancel={() => {}} />);
        type('Mật khẩu hiện tại', 'abc12345');
        type('Mật khẩu mới', 'xyz67890');
        type('Nhập lại mật khẩu mới', 'xyz67890');
        save();
        await screen.findByText('Mật khẩu cũ không chính xác');
        expect(calls[0].path).toBe('change_password');
        expect(calls[0].body).toEqual({ token: 'tok-hv', password: 'abc12345', newPassword: 'xyz67890' });
    });
});

describe('đổi mật khẩu thành công', () => {
    const fill = () => {
        type('Mật khẩu hiện tại', 'abc12345');
        type('Mật khẩu mới', 'xyz67890');
        type('Nhập lại mật khẩu mới', 'xyz67890');
        save();
    };

    it('thay token mới vào session và vẫn đăng nhập', async () => {
        mockApi(() => ({ data: { token: 'tok-moi' } }));
        const onSaved = vi.fn();
        render(<ChangePasswordForm onSaved={onSaved} onCancel={() => {}} />);
        fill();
        await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
        expect(getSession()).toMatchObject({ token: 'tok-moi', userId: hv.userId, username: hv.username });
        expect(JSON.parse(localStorage.getItem('aml.session')!).token).toBe('tok-moi');
    });

    it('server không trả token thì giữ token cũ', async () => {
        mockApi(() => ({ data: {} }));
        const onSaved = vi.fn();
        render(<ChangePasswordForm onSaved={onSaved} onCancel={() => {}} />);
        fill();
        await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
        expect(getSession()?.token).toBe(hv.token);
    });
});

describe('sửa giới thiệu', () => {
    it('không bao giờ gửi username (set_user_info từ chối tên có dấu)', async () => {
        const calls = mockApi();
        await setProfileDetails({ description: '  Lớp tối thứ 3  ' });
        expect(calls[0].path).toBe('set_user_info');
        expect(calls[0].body).toEqual({ token: 'tok-hv', description: 'Lớp tối thứ 3' });
    });
});

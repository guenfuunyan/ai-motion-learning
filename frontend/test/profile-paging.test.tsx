import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { readCache, writeCache } from '../src/shared/cache/cache';
import { clearSession, setSession } from '../src/shared/session/session';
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

const at = (path: string) =>
    render(
        <MemoryRouter initialEntries={[path]}>
            <AppRoutes />
        </MemoryRouter>,
    );

describe('trang cá nhân khi bị chặn', () => {
    it('mình chặn họ: hiện Blocked, không có bài viết, không có nút đăng ký', async () => {
        const calls = mockApi(() => ({ data: { id: 'g', username: 'G', role: 'GV', isBlocked: '1', isRelated: '0' } }));
        at('/profile/g');
        expect(await screen.findByText(/bạn đã chặn người này/)).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Đăng ký khóa học' })).toBeNull();
        expect(calls.map((c) => c.path)).not.toContain('get_list_posts');
    });

    it('họ chặn mình (9994): không hiển thị cả bản cache', async () => {
        writeCache('profile:g', { id: 'g', username: 'Tên cũ', role: 'GV' });
        mockApi(() => ({ code: '9994' }));
        at('/profile/g');
        expect(await screen.findByText(/Không thể xem trang cá nhân/)).toBeTruthy();
        expect(screen.queryByText('Tên cũ')).toBeNull();
        expect(readCache('profile:g')).toBeNull();
    });
});

describe('tải thêm', () => {
    it('nối trang sau, không chèn trùng, hết dữ liệu thì ẩn nút', async () => {
        const course = (n: number) => ({ course_id: `g${n}`, username: `GV số ${n}`, description: '', avatar: '', is_enrolled: '0', is_requested: '0' });
        const calls = mockApi((c) => ({
            data: {
                total: '40',
                courses: Array.from({ length: 20 }, (_, i) => course(c.body?.index === '0' ? i : i + 19)),
            },
        }));
        at('/courses');
        fireEvent.click(await screen.findByRole('button', { name: 'Tải thêm' }));
        await screen.findByText('GV số 38');
        expect(screen.getAllByText('GV số 19')).toHaveLength(1);
        expect(calls.map((c) => c.body?.index)).toEqual(['0', '1']);
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Tải thêm' })).toBeNull());
    });
});

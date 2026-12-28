// Kiểm tra các ô cắm ghi trong NOI-CODE.md: gán component của đồng đội vào registry là hiện đúng chỗ.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { login } from '../src/features/auth/api';
import type { Integration } from '../src/integration/contracts';
import { integration } from '../src/integration/registry';
import { clearSession, setSession } from '../src/shared/session/session';
import { gv, hv, mockApi, type Call } from './setup';

const original = { ...integration };

const fakes: Partial<Integration> = {
    PostCard: ({ post, actions, extra, menu }) => (
        <article>
            <p>CARD {post.id}</p>
            {menu}
            {extra}
            {actions}
        </article>
    ),
    ExerciseForm: () => <p>FORM CỦA TRỌNG</p>,
    SubmitExerciseButton: ({ teacherId }) => <button type="button">Nộp cho {teacherId}</button>,
    EditPostButton: ({ post }) => <button type="button">Sửa {post.id}</button>,
    ChatButton: ({ userId }) => <button type="button">Chat {userId}</button>,
    BlockButton: ({ isBlocked }) => <button type="button">{isBlocked ? 'Bỏ chặn' : 'Chặn'}</button>,
};

beforeEach(() => {
    localStorage.clear();
    Object.assign(integration, fakes);
});
afterEach(() => {
    cleanup();
    Object.assign(integration, original);
    clearSession('logout');
    vi.unstubAllGlobals();
});

const at = (path: string) =>
    render(
        <MemoryRouter initialEntries={[path]}>
            <AppRoutes />
        </MemoryRouter>,
    );

const server = (teacherId: string, isBlocked = '0') => (call: Call) => {
    if (call.path === 'get_user_info') return { data: { id: teacherId, username: 'A', role: 'GV', isRelated: '1', isBlocked } };
    if (call.path === 'get_list_posts')
        return { data: { posts: [{ post_id: 'p1', can_edit: '1', can_comment: '1', author: { id: teacherId, username: 'A', role: 'GV' } }] } };
    return { code: '9994' };
};

describe('ô cắm trong integration/registry.tsx', () => {
    it('route mới hiện trên điều hướng kèm navIcon, homePath đổi được', () => {
        mockApi(() => ({ code: '9994' }));
        setSession(hv);
        integration.homePath = '/feed';
        integration.routes = [{ path: '/feed', element: <p>BẢNG TIN</p>, navLabel: 'Bảng tin', navIcon: <i data-testid="icon" /> }];
        at('/khong-ton-tai');
        expect(screen.getByText('BẢNG TIN')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Bảng tin' })).toBeTruthy();
        expect(screen.getByTestId('icon')).toBeTruthy();
    });

    it('HV xem trang GV: PostCard kèm actions, nút nộp bài, chat, chặn', async () => {
        mockApi(server('g1'));
        setSession(hv);
        at('/profile/g1');
        expect(await screen.findByText('CARD p1')).toBeTruthy();
        expect(screen.getByRole('button', { name: /Thích/ })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Nộp cho g1' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Chat g1' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Chặn' })).toBeTruthy();
    });

    it('đang chặn: ẩn chat, nút chặn nhận isBlocked', async () => {
        mockApi(server('g1', '1'));
        setSession(hv);
        at('/profile/g1');
        expect(await screen.findByRole('button', { name: 'Bỏ chặn' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Chat g1' })).toBeNull();
    });

    it('GV xem trang của mình: có nút sửa bài', async () => {
        mockApi(server(gv.userId));
        setSession(gv);
        at('/profile');
        expect(await screen.findByRole('button', { name: 'Sửa p1', hidden: true })).toBeTruthy();
    });

    it('màn bài tập dùng ExerciseForm được cắm', async () => {
        mockApi(() => ({ code: '9994' }));
        setSession(gv);
        at('/exercises');
        fireEvent.click(screen.getAllByRole('button', { name: /Tạo bài tập/ })[0]);
        expect(await screen.findByText('FORM CỦA TRỌNG')).toBeTruthy();
    });

    it('getDeviceToken được gửi làm devtoken khi đăng nhập', async () => {
        const calls = mockApi(() => ({ data: { id: 'u', token: 't', username: 'U', avatar: '', role: 'HV' } }));
        integration.getDeviceToken = () => 'fcm-token';
        await login('0987654321', 'abc12345');
        expect(calls[0].body?.devtoken).toBe('fcm-token');
    });
});

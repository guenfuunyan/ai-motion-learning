import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PostItem } from '../src/features/interactions/PostItem';
import type { PostSummary } from '../src/shared/api/types';
import { clearSession, setSession } from '../src/shared/session/session';
import { gv, hv, mockApi } from './setup';

const submission: PostSummary = {
    id: 'sub-1',
    described: '#khoahoc_gv #baitap_ex Bài làm của An',
    videos: [],
    author: { id: hv.userId, name: 'An', avatar: '', role: 'HV' },
    likeCount: 0,
    commentCount: 0,
    isLiked: false,
    isBlocked: false,
    canComment: true,
    canEdit: true,
    banned: false,
    exerciseId: 'ex-1',
    created: '2026-12-20T10:00:00.000Z',
};

beforeEach(() => localStorage.clear());
afterEach(() => {
    cleanup();
    clearSession('logout');
    vi.unstubAllGlobals();
});

const show = (post: PostSummary) => render(<MemoryRouter><PostItem post={post} /></MemoryRouter>);

describe('sửa / xóa bài (slide 29)', () => {
    it('server báo canEdit thì có nút Sửa và Xóa, kể cả GV trên bài nộp của HV', () => {
        mockApi();
        setSession(gv);
        show(submission);
        // Hai nút nằm trong menu "…" (popover), đóng sẵn
        expect(screen.getByRole('button', { name: 'Tùy chọn bài viết' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Sửa bài', hidden: true })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Xóa', hidden: true })).toBeTruthy();
    });

    it('canEdit = false thì không có nút nào', () => {
        mockApi();
        setSession(hv);
        show({ ...submission, canEdit: false });
        expect(screen.queryByRole('button', { name: 'Tùy chọn bài viết' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Sửa bài', hidden: true })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Xóa', hidden: true })).toBeNull();
    });

    it('xóa phải xác nhận, gọi DELETE delete_post kèm token và bài biến khỏi danh sách', async () => {
        const calls = mockApi(() => ({ data: { message: 'Post deleted successfully' } }));
        setSession(hv);
        show(submission);

        fireEvent.click(screen.getByRole('button', { name: 'Xóa', hidden: true }));
        expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(0);
        screen.getByRole('dialog', { hidden: true }).setAttribute('open', ''); // jsdom chưa có showModal
        fireEvent.click(await screen.findByRole('button', { name: 'Xóa bài nộp' }));

        await waitFor(() => expect(screen.queryByText(/Bài làm của An/)).toBeNull());
        const del = calls.find((c) => c.method === 'DELETE')!;
        expect(del.path).toBe('delete_post/sub-1');
        expect(del.headers.authorization).toBe(`Bearer ${hv.token}`);
    });
});

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PAGE_SIZE, SYSTEM_BOT_ID } from '../src/config';
import { PostItem } from '../src/features/interactions/PostItem';
import { emitRealtimeEvent } from '../src/features/realtime';
import type { PostSummary } from '../src/shared/api/types';
import { clearSession, setSession } from '../src/shared/session/session';
import { gv, hv, mockApi } from './setup';

const original: PostSummary = {
    id: 'post-1', described: 'Post one', videos: [], author: { id: gv.userId, name: gv.username, avatar: '' },
    likeCount: 0, commentCount: PAGE_SIZE + 2, isLiked: false, isBlocked: false, canComment: true,
    canEdit: false, banned: false, exerciseId: '', created: '',
};

function rawPost(likes: number, liked: boolean, comments = original.commentCount) {
    return { id: original.id, described: original.described, author: original.author,
        like: String(likes), is_liked: liked ? '1' : '0', comment: String(comments), can_comment: '1' };
}

function openPost() {
    setSession(hv);
    return render(<MemoryRouter><PostItem post={original} /></MemoryRouter>);
}

afterEach(() => {
    cleanup();
    clearSession('logout');
    vi.unstubAllGlobals();
});

describe('Realtime post interactions', () => {
    it('uses a canonical snapshot after reconnect, without rereading on the first connection', async () => {
        const calls = mockApi(() => ({ data: rawPost(3, true) }));
        openPost();
        act(() => emitRealtimeEvent('connected'));
        expect(calls).toHaveLength(0);
        act(() => emitRealtimeEvent('reconnected'));
        expect((await screen.findByRole('button', { name: 'Thích 3' })).getAttribute('aria-pressed')).toBe('true');
        expect(calls).toHaveLength(1);
    });
    it('refreshes only the affected post and preserves viewer-specific Like state through a local toggle', async () => {
        let likes = 1;
        let liked = false;
        const calls = mockApi(({ path }) => {
            if (path === 'like_post') { likes++; liked = true; }
            return { data: path === 'like_post' ? { like: `${likes}`, is_liked: '1' } : rawPost(likes, liked) };
        });
        const view = openPost();
        act(() => emitRealtimeEvent('post_updated', { postId: 'other', type: 'like' }));
        expect(calls).toHaveLength(0);

        act(() => {
            emitRealtimeEvent('post_updated', { postId: original.id, type: 'like' });
            emitRealtimeEvent('post_updated', { postId: original.id, type: 'like' });
        });
        expect((await screen.findByRole('button', { name: 'Thích 1' })).getAttribute('aria-pressed')).toBe('false');
        expect(calls.filter((call) => call.path === 'get_post')).toHaveLength(1);

        fireEvent.click(screen.getByRole('button', { name: 'Thích 1' }));
        await waitFor(() => expect((screen.getByRole('button', { name: 'Thích 2' }) as HTMLButtonElement).disabled).toBe(false));
        expect(screen.getByRole('button', { name: 'Thích 2' }).getAttribute('aria-pressed')).toBe('true');
        const count = calls.length;
        view.unmount();
        act(() => emitRealtimeEvent('post_updated', { postId: original.id, type: 'like' }));
        expect(calls).toHaveLength(count);
    });

    it('updates the closed count and refreshes an open comment list without duplicates, losing pages or clearing drafts', async () => {
        const comment = (i: number, isBot = false) => ({ id: String(i), comment: `comment #${i}`,
            created: new Date(i * 1000).toISOString(), poster: { id: isBot ? SYSTEM_BOT_ID : gv.userId, name: 'Author', avatar: '' } });
        let comments = [comment(100, true), ...Array.from({ length: PAGE_SIZE + 2 }, (_, i) => comment(PAGE_SIZE + 2 - i))];
        const calls = mockApi(({ path, body }) => {
            if (path === 'get_post') return { data: rawPost(0, false, comments.length - 1) };
            if (path === 'get_comment') {
                const count = Number(body?.count);
                const index = Number(body?.index);
                return { data: { data: comments.slice(index * count, (index + 1) * count), is_blocked: '0' } };
            }
            return {};
        });
        openPost();
        comments = [comment(101), ...comments];
        act(() => emitRealtimeEvent('post_updated', { postId: original.id, type: 'comment' }));
        const toggle = await screen.findByRole('button', { name: `Bình luận ${PAGE_SIZE + 3}` });
        expect(calls.some((call) => call.path === 'get_comment')).toBe(false);

        fireEvent.click(toggle);
        await screen.findByText('comment #101');
        expect(screen.queryByText('comment #100')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Xem thêm|Tải thêm/ }));
        await screen.findByText('comment #1');
        fireEvent.change(screen.getByLabelText('Viết bình luận'), { target: { value: 'draft' } });
        comments = [comment(102), ...comments];
        act(() => emitRealtimeEvent('post_updated', { postId: original.id, type: 'comment' }));
        await screen.findByText('comment #102');
        expect(screen.getAllByText('comment #101')).toHaveLength(1);
        expect(screen.getByText('comment #1')).toBeTruthy();
        expect((screen.getByLabelText('Viết bình luận') as HTMLTextAreaElement).value).toBe('draft');
        expect(calls.some((call) => call.path === 'get_comment' && call.body?.count === String(PAGE_SIZE * 2))).toBe(true);
    });

    it('drops a pending snapshot when an update arrives before its response', async () => {
        const reply = (likes: number) => new Response(JSON.stringify({ code: '1000', data: rawPost(likes, false) }));
        let finishFirst!: (value: Response) => void;
        const first = new Promise<Response>((resolve) => { finishFirst = resolve; });
        const fetch = vi.fn().mockReturnValueOnce(first).mockResolvedValueOnce(reply(2));
        vi.stubGlobal('fetch', fetch);
        openPost();

        act(() => emitRealtimeEvent('post_updated', { postId: original.id, type: 'like' }));
        await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
        act(() => emitRealtimeEvent('post_updated', { postId: original.id, type: 'like' }));
        await act(async () => { finishFirst(reply(1)); });

        expect(fetch).toHaveBeenCalledTimes(2);
        expect(await screen.findByRole('button', { name: 'Thích 2' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Thích 1' })).toBeNull();
    });

    it('preserves the oldest loaded comment when new comments move a full page boundary', async () => {
        const comment = (id: number) => ({ id: String(id), comment: `boundary #${id}`,
            created: new Date(id * 1000).toISOString(), poster: { id: gv.userId, name: 'Author', avatar: '' } });
        let comments = Array.from({ length: 3 * PAGE_SIZE }, (_, i) => comment(3 * PAGE_SIZE - i));
        const calls = mockApi(({ path, body }) => {
            if (path === 'get_post') return { data: rawPost(0, false, comments.length) };
            const page = Number(body?.index), count = Number(body?.count);
            return { data: { data: comments.slice(page * count, (page + 1) * count), is_blocked: '0' } };
        });
        openPost();
        fireEvent.click(screen.getByRole('button', { name: /Bình luận/ }));
        await screen.findByText(`boundary #${2 * PAGE_SIZE + 1}`);
        fireEvent.click(screen.getByRole('button', { name: 'Tải thêm' }));
        await screen.findByText(`boundary #${PAGE_SIZE + 1}`);
        comments = [comment(3 * PAGE_SIZE + 1), ...comments];
        act(() => emitRealtimeEvent('reconnected'));
        await screen.findByText(`boundary #${3 * PAGE_SIZE + 1}`);
        expect(screen.getByText(`boundary #${PAGE_SIZE + 1}`)).toBeTruthy();
        expect(calls.some((call) => call.path === 'get_comment' && call.body?.count === String(4 * PAGE_SIZE))).toBe(true);
    });

    it('ignores a stale blocked response after reconnect already restored the visible comment list', async () => {
        const reply = (data: unknown) => new Response(JSON.stringify({ code: '1000', data }));
        let release!: (value: Response) => void;
        const old = new Promise<Response>((resolve) => { release = resolve; });
        let reads = 0;
        vi.stubGlobal('fetch', vi.fn((url: string) => {
            if (url.endsWith('get_post')) return Promise.resolve(reply(rawPost(0, false, 1)));
            if (++reads === 1) return old;
            return Promise.resolve(reply({ data: [{ id: 'new', comment: 'fresh comment',
                poster: { id: gv.userId, name: 'Author', avatar: '' } }], is_blocked: '0' }));
        }));
        openPost();
        fireEvent.click(screen.getByRole('button', { name: /Bình luận/ }));
        await waitFor(() => expect(reads).toBe(1));
        act(() => emitRealtimeEvent('reconnected'));
        await screen.findByText('fresh comment');
        await act(async () => release(reply({ data: [], is_blocked: '1' })));
        expect(screen.getByText('fresh comment')).toBeTruthy();
        expect((screen.getByLabelText('Viết bình luận') as HTMLTextAreaElement).disabled).toBe(false);
    });
});

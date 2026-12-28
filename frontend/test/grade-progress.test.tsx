import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SYSTEM_BOT_ID } from '../src/config';
import { GradePanel } from '../src/features/grading/GradePanel';
import { GradeProgress } from '../src/features/grading/GradeProgress';
import type { PostSummary } from '../src/shared/api/types';
import { clearSession, setSession } from '../src/shared/session/session';
import { gv, hv, mockApi } from './setup';

afterEach(() => { cleanup(); clearSession('logout'); localStorage.clear(); vi.unstubAllGlobals(); });

const post: PostSummary = {
    id: 'now', described: '', videos: [], author: { id: hv.userId, name: 'An', avatar: '', role: 'HV' },
    likeCount: 0, commentCount: 0, isLiked: false, isBlocked: false, canComment: true, canEdit: false, banned: false,
    exerciseId: 'ex-1', created: '2026-12-20T10:00:00.000Z',
};
const seconds = (iso: string) => String(Date.parse(iso) / 1000);
const graded = (score: number) => ({ data: { data: [{ id: 'g', poster: { id: SYSTEM_BOT_ID }, score, comment: null }] } });

describe('tiến bộ qua các lần nộp', () => {
    it('so với lần nộp trước cho cùng bài mẫu, bỏ bài khác và bài nộp sau', async () => {
        setSession(hv);
        const scores: Record<string, number> = { now: 73, old: 45.7 };
        const calls = mockApi(({ path, body }) => {
            if (path === 'get_list_posts') return { data: { posts: [
                { post_id: 'later', exercise_id: 'ex-1', created: seconds('2026-12-21T10:00:00Z') },
                { post_id: 'now', exercise_id: 'ex-1', created: seconds('2026-12-20T10:00:00Z') },
                { post_id: 'other', exercise_id: 'ex-2', created: seconds('2026-12-19T10:00:00Z') },
                { post_id: 'old', exercise_id: 'ex-1', created: seconds('2026-12-18T10:00:00Z') },
            ] } };
            return graded(scores[String(body?.id)]);
        });
        render(<MemoryRouter><GradeProgress post={post} /></MemoryRouter>);
        const section = await screen.findByRole('region', { name: 'Tiến bộ qua các lần nộp' });
        expect(section.textContent).toContain('Tốt hơn lần trước 27,3 điểm');
        expect(within(section).getByRole('link').getAttribute('href')).toBe('/posts/old');
        expect(calls.filter(({ path }) => path === 'get_comment').map(({ body }) => body?.id).sort()).toEqual(['now', 'old']);
    });

    it('nộp lần đầu thì không hiện', async () => {
        setSession(hv);
        const calls = mockApi(() => ({ data: { posts: [] } }));
        const { container } = render(<MemoryRouter><GradeProgress post={post} /></MemoryRouter>);
        await waitFor(() => expect(calls).toHaveLength(1));
        expect(container.textContent).toBe('');
    });
});

describe('bài đã có điểm', () => {
    it('không có nút chấm lại: máy chủ giữ nguyên điểm đã chấm xong', async () => {
        setSession(gv);
        mockApi(({ path }) => (path === 'get_comment' ? graded(45.7) : { code: '9994' }));
        render(<GradePanel postId="now" allowRegrade cachedOnly={false} />);
        expect(await screen.findByText('Điểm: 45,7')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Chấm lại' })).toBeNull();
    });
});

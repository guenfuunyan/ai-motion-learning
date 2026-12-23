import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { getGradingReport } from '../src/features/grading/api';
import { GradeReport } from '../src/features/grading/GradeReport';
import { GradePanel } from '../src/features/grading/GradePanel';
import { emitRealtimeEvent } from '../src/features/realtime';
import { SYSTEM_BOT_ID } from '../src/config';
import { clearSession, setSession } from '../src/shared/session/session';
import { hv, mockApi } from './setup';

const segment = (index: number, extra = {}) => ({
    index,
    student_start_s: (index - 1) * 4,
    student_end_s: index * 4 - 0.1,
    deduction: 10 * index,
    share_percent: 20 * index,
    reason: `Lệch nhiều nhất ở đoạn ${index}: góc khuỷu tay trái: giáo viên 95°, học viên 143° (lệch 48°).`,
    joints: [],
    image_url: `http://localhost:3000/it4788/grading_images/seg-${index}.jpg`,
    ...extra,
});

const report = {
    average_score: 45.73,
    sides: [{
        side: 'left',
        label: 'Video trái',
        score: 45.73,
        raw_distance: 11.7358,
        report: {
            score_scale_degrees: 15,
            total_deduction: 54.27,
            deciding_joints: [{ label: 'góc khuỷu tay trái', share_percent: 30 }],
            segments: [segment(1), segment(2, { image_url: '' })],
        },
    }],
};

afterEach(() => {
    cleanup();
    clearSession('logout');
});

describe('báo cáo giải thích điểm', () => {
    it('hiện cách tính điểm, điểm trừ từng đoạn, lý do và ảnh so sánh', async () => {
        setSession(hv);
        const calls = mockApi(() => ({ data: report }));
        render(<GradeReport postId="post-1" />);

        expect(await screen.findByText('Cách tính điểm')).toBeTruthy();
        expect(calls.find((call) => call.path === 'get_grading_report')?.body).toMatchObject({ id: 'post-1' });
        const side = screen.getByRole('region', { name: 'Video trái' });
        expect(within(side).getByText(/Video trái: 45,73 điểm, trừ 54,27/)).toBeTruthy();
        expect(side.textContent).toContain('Chênh lệch góc trung bình 11,74°');
        expect(side.textContent).toContain('= 45,73');
        expect(within(side).getByText(/Đoạn 1 \(giây 0,0–3,9 của học viên\)/)).toBeTruthy();
        expect(side.textContent).toContain('trừ 10 điểm (20% tổng điểm trừ)');
        expect(within(side).getByText(/Đoạn 2 \(giây 4,0–7,9/)).toBeTruthy();
        expect(within(side).getByText(/góc khuỷu tay trái: giáo viên 95°/, { selector: 'li:first-child p' })).toBeTruthy();
        const images = within(side).getAllByRole('img');
        expect(images).toHaveLength(1); // đoạn 2 không có ảnh
        expect(images[0].getAttribute('src')).toBe('http://localhost:3000/it4788/grading_images/seg-1.jpg');
    });

    it('bài chấm kiểu cũ chưa có báo cáo thì không hiện gì', async () => {
        setSession(hv);
        const calls = mockApi(() => ({ code: '9994' }));
        const { container } = render(<GradeReport postId="old" />);
        await waitFor(() => expect(calls.some((call) => call.path === 'get_grading_report')).toBe(true));
        expect(container.textContent).toBe('');
    });

    it('lỗi mạng không làm hỏng phần điểm', async () => {
        setSession(hv);
        const calls = mockApi(() => ({ code: '9999', status: 500 }));
        const { container } = render(<GradeReport postId="p" />);
        await waitFor(() => expect(calls.some((call) => call.path === 'get_grading_report')).toBe(true));
        expect(container.textContent).toBe('');
    });

    it('bỏ địa chỉ ảnh không phải http(s)', async () => {
        setSession(hv);
        mockApi(() => ({ data: { ...report, sides: [{ ...report.sides[0], report: { ...report.sides[0].report, segments: [segment(1, { image_url: 'javascript:alert(1)' })] } }] } }));
        const result = await getGradingReport('p');
        expect(result?.sides[0].report.segments[0].image_url).toBeUndefined();
    });
});

describe('realtime grading refresh', () => {
    it('refreshes the current submission on its comment event, ignoring other posts and likes', async () => {
        setSession(hv);
        let finished = false;
        const calls = mockApi(({ path }) => path === 'get_comment'
            ? { data: { data: finished ? [{ id: 'score', score: 46.89, poster: { id: SYSTEM_BOT_ID } }] : [] } }
            : { code: '9994' });
        render(<GradePanel postId="submission" allowRegrade={false} cachedOnly={false} />);
        await waitFor(() => expect(calls.filter(c => c.path === 'get_comment')).toHaveLength(1));
        await act(async () => {
            emitRealtimeEvent('post_updated', { postId: 'other', type: 'comment' });
            emitRealtimeEvent('post_updated', { postId: 'submission', type: 'like' });
        });
        expect(calls.filter(c => c.path === 'get_comment')).toHaveLength(1);
        finished = true;
        await act(async () => emitRealtimeEvent('post_updated', { postId: 'submission', type: 'comment' }));
        expect(await screen.findByText('Điểm: 46.89')).toBeTruthy();
        expect(calls.filter(c => c.path === 'get_comment')).toHaveLength(2);
    });

    it('refreshes a waiting submission after reconnecting', async () => {
        setSession(hv);
        let finished = false;
        const calls = mockApi(({ path }) => path === 'get_comment'
            ? { data: { data: finished ? [{ id: 'score', score: 46.89, poster: { id: SYSTEM_BOT_ID } }] : [] } }
            : { code: '9994' });
        render(<GradePanel postId="submission" allowRegrade={false} cachedOnly={false} />);
        await waitFor(() => expect(calls.filter(c => c.path === 'get_comment')).toHaveLength(1));
        finished = true;
        await act(async () => emitRealtimeEvent('reconnected'));
        expect(await screen.findByText('Điểm: 46.89')).toBeTruthy();
    });
});

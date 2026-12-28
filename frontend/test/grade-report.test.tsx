import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { adviceFor } from '../src/features/grading/advice';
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
    joints: [
        { code: 'elbow_L', label: 'góc khuỷu tay trái', teacher_deg: 95, student_deg: 143, difference_deg: 48 },
        { code: 'shoulder_R', label: 'góc nâng cánh tay phải', teacher_deg: 111, student_deg: 90, difference_deg: 21 },
        { code: 'upper_arm_vert_R', label: 'độ nghiêng cánh tay trên phải', teacher_deg: 110, student_deg: 92, difference_deg: 18 },
    ],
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
    it('nói bằng lời thường sai ở đâu và sửa thế nào, vẫn đủ điểm trừ, số đo, công thức và ảnh', async () => {
        setSession(hv);
        const calls = mockApi(() => ({ data: report }));
        render(<GradeReport postId="post-1" />);

        expect(await screen.findByText('Điểm được tính như thế nào?')).toBeTruthy();
        expect(calls.find((call) => call.path === 'get_grading_report')?.body).toMatchObject({ id: 'post-1' });
        const side = screen.getByRole('region', { name: 'Video trái' });
        expect(side.textContent).toContain('Cần luyện nhiều nhất là đoạn 2 (giây 4 đến 8), bị trừ 20 điểm. Giống bài mẫu nhất là đoạn 1.');
        expect(side.textContent).toContain('Nên sửa trước: gập khuỷu tay lại nhiều hơn nữa');
        const first = within(side).getAllByRole('listitem')[0];
        expect(first.textContent).toContain('−10 điểm');
        expect(first.textContent).toContain('Khuỷu tay trái duỗi thẳng hơn bài mẫu nhiều. Gập khuỷu tay lại nhiều hơn nữa.');
        // góc vai và độ nghiêng cánh tay là cùng một lỗi: chỉ nói một lần
        expect(first.textContent!.match(/Cánh tay phải nâng chưa đủ cao/g)).toHaveLength(1);
        expect(first.textContent).toContain('góc khuỷu tay trái: giáo viên 95°'); // số đo vẫn còn
        const all = screen.getByRole('region', { name: 'Nhận xét bài tập' }).textContent;
        expect(all).toContain('độ lệch trung bình 11,74°');
        expect(all).toContain('= 45,73, trừ 54,27 điểm');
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

    it('lời khuyên đúng chiều với cách đo góc của engine', () => {
        const fix = (code: string, teacher_deg: number, student_deg: number) =>
            adviceFor({ code, teacher_deg, student_deg, difference_deg: Math.abs(teacher_deg - student_deg) })?.fix;
        expect(fix('knee_R', 120, 170)).toMatch(/^Khuỵu gối/); // 180 = chân thẳng
        expect(fix('forearm_vert_L', 130, 90)).toMatch(/^Đưa bàn tay lên/); // 0 = buông xuống
        expect(fix('torso_tilt', 178, 150)).toMatch(/^Giữ lưng thẳng/); // riêng thân người: 180 = đứng thẳng
        expect(fix('góc_lạ', 1, 2)).toBeUndefined();
    });

    it('bài chưa có báo cáo thì hiện nội dung thay thế', async () => {
        setSession(hv);
        mockApi(() => ({ code: '9994' }));
        render(<GradeReport postId="old" fallback={<p>chi tiết cũ</p>} />);
        expect(await screen.findByText('chi tiết cũ')).toBeTruthy();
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
        expect(await screen.findByText('Điểm: 46,89')).toBeTruthy();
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
        expect(await screen.findByText('Điểm: 46,89')).toBeTruthy();
    });
});

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { PAGE_SIZE, SYSTEM_BOT_ID } from '../src/config';
import * as videoCheck from '../src/features/exercises/videoCheck';
import { clearSession, setSession } from '../src/shared/session/session';
import { gv, hv, mockApi } from './setup';

const exercise = {
    id: 'exercise-1',
    described: 'Bài mẫu hai góc',
    author: { id: gv.userId, username: gv.username, role: gv.role },
    video: [{ url: '/left.mp4' }, { url: '/right.mp4' }],
};
const submission = {
    id: 'submission-1',
    described: 'Bài nộp của An',
    author: { id: hv.userId, username: hv.username, role: hv.role },
    exercise_id: exercise.id,
};

function open(path: string) {
    render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>);
}

afterEach(() => {
    cleanup();
    clearSession('logout');
    localStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('luồng Bảng tin và nộp bài', () => {
    it('mở bảng tin, tải đúng bài chi tiết và giữ các tương tác dùng chung', async () => {
        const calls = mockApi(({ path, body }) => {
            if (path === 'get_list_posts') return { data: { posts: [exercise] } };
            if (path === 'get_post') return body?.user_id ? { code: '1009' } : { data: exercise };
            return { code: '9994' };
        });
        setSession(hv);
        open('/');

        expect(await screen.findByRole('heading', { name: 'Bảng tin' })).toBeTruthy();
        expect((await screen.findByLabelText('Video góc phải')).getAttribute('src')).toBe('/right.mp4');
        fireEvent.click(screen.getByRole('link', { name: 'Xem bài viết' }));
        expect(await screen.findByText(exercise.described)).toBeTruthy();
        expect(screen.getByRole('button', { name: /Thích/ })).toBeTruthy();
        expect(calls.find((call) => call.path === 'get_post')?.body).toEqual({ id: exercise.id, token: hv.token });
    });

    it('kiểm tra bài mới khi quay lại bảng tin và tải lại khi người dùng chọn xem', async () => {
        let hasNew = false;
        const calls = mockApi(({ path }) => {
            if (path === 'check_new_item') {
                hasNew = true;
                return { data: { new_items: '1' } };
            }
            if (path === 'get_list_posts') return { data: { posts: hasNew ? [submission, exercise] : [exercise] } };
            return { code: '9994' };
        });
        setSession(hv);
        open('/feed');
        await screen.findByText(exercise.described);

        fireEvent.focus(window);
        fireEvent.click(await screen.findByRole('button', { name: 'Xem bài mới' }));

        expect(await screen.findByText(submission.described)).toBeTruthy();
        expect(calls.find((call) => call.path === 'check_new_item')?.body).toEqual({ last_id: exercise.id, category_id: '' });
    });

    it('hiện tiến độ, gửi hai góc đã đổi và đọc đúng kết quả sau một trang bình luận', async () => {
        vi.spyOn(videoCheck, 'validateVideo').mockResolvedValue('');
        vi.stubGlobal('URL', class extends URL {
            static createObjectURL() { return 'blob:preview'; }
            static revokeObjectURL() {}
        });
        const uploads: UploadRequest[] = [];
        class UploadRequest {
            upload: { onprogress?: (event: Pick<ProgressEvent, 'lengthComputable' | 'loaded' | 'total'>) => void; onload?: () => void } = {};
            status = 200;
            responseText = '';
            body?: FormData;
            onload?: () => void;
            open() {}
            send(body: FormData) { this.body = body; uploads.push(this); }
        }
        vi.stubGlobal('XMLHttpRequest', UploadRequest);
        const calls = mockApi(({ path, body }) => {
            if (path === 'get_post') return { data: body?.id === exercise.id ? exercise : submission };
            if (path === 'get_user_info') return { data: { id: gv.userId, username: gv.username, role: 'GV', isRelated: '1' } };
            if (path === 'get_comment' && body?.index === '0') return { data: { data: Array.from({ length: PAGE_SIZE }, (_, id) => ({ id: `${id}`, poster: { id: hv.userId } })) } };
            if (path === 'get_comment') return { data: { data: [{ id: 'grade', poster: { id: SYSTEM_BOT_ID }, score: 0, detail_mistakes: 'Left video raw distance: 0.12. Right video raw distance: 0.08.' }] } };
            return { code: '9994' };
        });
        setSession(hv);
        open(`/posts/${exercise.id}`);

        fireEvent.click(await screen.findByRole('button', { name: 'Nộp bài' }));
        screen.getByRole('dialog', { hidden: true }).setAttribute('open', '');
        const left = new File(['left'], 'left.mp4', { type: 'video/mp4' });
        const right = new File(['right'], 'right.mp4', { type: 'video/mp4' });
        fireEvent.change(screen.getByLabelText('Video góc trái', { selector: 'input' }), { target: { files: [left] } });
        fireEvent.change(screen.getByLabelText('Video góc phải', { selector: 'input' }), { target: { files: [right] } });
        await screen.findByText('right.mp4');
        fireEvent.click(screen.getByRole('button', { name: 'Đổi góc trái và phải' }));
        fireEvent.click(screen.getByRole('button', { name: 'Gửi bài nộp' }));

        expect(uploads).toHaveLength(1);
        const upload = uploads[0];
        expect(upload.body?.get('token')).toBe(hv.token);
        expect(upload.body?.get('exercise_id')).toBe(exercise.id);
        expect(upload.body?.get('course_id')).toBe(gv.userId);
        expect((upload.body?.get('left_video') as File).name).toBe('right.mp4');
        expect((upload.body?.get('right_video') as File).name).toBe('left.mp4');

        act(() => upload.upload.onprogress?.({ lengthComputable: true, loaded: 42, total: 100 }));
        expect(screen.getByRole('progressbar')).toHaveProperty('value', 42);
        act(() => upload.upload.onload?.());
        expect(screen.getByText('Đã gửi video. Đang chờ máy chủ xác nhận…')).toBeTruthy();
        expect(calls.some((call) => call.path === 'get_post' && call.body?.id === submission.id)).toBe(false);

        upload.responseText = JSON.stringify({ code: '1000', data: { id: submission.id } });
        act(() => upload.onload?.());
        expect(await screen.findByText('Điểm: 0')).toBeTruthy();
        const chart = within(screen.getByRole('figure'));
        expect(chart.getByText('0,12')).toBeTruthy();
        expect(chart.getByText('0,08')).toBeTruthy();
        expect(calls.filter((call) => call.path === 'get_comment').map((call) => [call.body?.id, call.body?.index])).toEqual([
            [submission.id, '0'], [submission.id, '1'],
        ]);
    });

    it('giảng viên của bài tập chấm lại được và không hiện lại kết quả lỗi cũ', async () => {
        const calls = mockApi(({ path, body }) => {
            if (path === 'get_post') return { data: body?.id === exercise.id ? exercise : submission };
            if (path === 'get_comment') return { data: { data: [{ id: 'failed', poster: { id: SYSTEM_BOT_ID }, score: null, comment: 'AI đang bận' }] } };
            return { data: {} };
        });
        setSession(gv);
        open(`/posts/${submission.id}`);

        expect(await screen.findByText('AI đang bận')).toBeTruthy();
        fireEvent.click(await screen.findByRole('button', { name: 'Chấm lại' }));
        await waitFor(() => expect(calls.filter((call) => call.path === 'get_comment')).toHaveLength(2));
        expect(await screen.findByText('Đang chấm điểm…')).toBeTruthy();
        expect(screen.queryByText('AI đang bận')).toBeNull();
        expect(calls.find((call) => call.path === 'regrade_post')?.body).toEqual({ id: submission.id, token: gv.token });
    });
});

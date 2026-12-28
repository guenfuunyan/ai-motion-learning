import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App';
import { API_URL, PAGE_SIZE, SYSTEM_BOT_ID } from '../src/config';
import { setBlock } from '../src/features/chat/api';
import * as videoCheck from '../src/features/exercises/videoCheck';
import { readCache } from '../src/shared/cache/cache';
import { postKeys } from '../src/shared/posts/cache';
import { clearSession, setSession } from '../src/shared/session/session';
import { gv, hv, mockApi } from './setup';

const exercise = {
    id: 'exercise-1',
    described: 'Bài mẫu hai góc',
    author: { id: gv.userId, username: gv.username, role: gv.role },
    video: [{ url: '/left.mp4', side: 'left' }, { url: '/right.mp4', side: 'right' }],
};
const submission = {
    id: 'submission-1',
    described: 'Bài nộp của An',
    author: { id: hv.userId, username: hv.username, role: hv.role },
    exercise_id: exercise.id,
};
const grade = {
    id: 'result', poster: { id: SYSTEM_BOT_ID }, score: 0, detail_mistakes: 'Left video raw distance: 0.2.',
    report_html_url: 'https://reports.example.org/v1/report.html?signature=temporary',
    report_zip_url: '/reports/video.zip',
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

    it.each([
        ['left', 'Video góc trái', 'Video góc phải'],
        ['right', 'Video góc phải', 'Video góc trái'],
    ] as const)('bài mẫu chỉ có góc %s: chỉ nộp góc đó, góc kia bị khóa', async (side, usable, locked) => {
        vi.spyOn(videoCheck, 'validateVideo').mockResolvedValue('');
        vi.stubGlobal('URL', class extends URL {
            static createObjectURL() { return 'blob:preview'; }
            static revokeObjectURL() {}
        });
        const oneAngle = { ...exercise, described: 'Bài mẫu một góc', video: [{ url: `/${side}.mp4`, side }] };
        mockApi(({ path }) => {
            if (path === 'get_post') return { data: oneAngle };
            if (path === 'get_user_info') return { data: { id: gv.userId, username: gv.username, role: 'GV', isRelated: '1' } };
            return { code: '9994' };
        });
        setSession(hv);
        open(`/posts/${exercise.id}`);

        fireEvent.click(await screen.findByRole('button', { name: 'Nộp bài' }));
        screen.getByRole('dialog', { hidden: true }).setAttribute('open', '');
        expect(screen.getByLabelText(locked, { selector: 'input' })).toHaveProperty('disabled', true);
        expect(screen.getByText('Bài mẫu không có góc này, để trống')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Đổi góc trái và phải' })).toBeNull();
        const send = screen.getByRole('button', { name: 'Gửi bài nộp' });
        expect(send).toHaveProperty('disabled', true);

        fireEvent.change(screen.getByLabelText(usable, { selector: 'input' }), { target: { files: [new File(['v'], 'mot-goc.mp4', { type: 'video/mp4' })] } });
        await screen.findByText('mot-goc.mp4');
        expect(send).toHaveProperty('disabled', false);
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
        await screen.findByText('Còn thiếu video góc phải.');
        const send = screen.getByRole('button', { name: 'Gửi bài nộp' });
        expect(send).toHaveProperty('disabled', true);
        fireEvent.click(send);
        expect(uploads).toHaveLength(0);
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

        upload.status = 503;
        upload.responseText = 'Unavailable';
        act(() => upload.onload?.());
        await screen.findByText(/Các video đã chọn vẫn được giữ/);
        expect(uploads).toHaveLength(1);
        fireEvent.click(send);
        expect(uploads).toHaveLength(2);
        expect(uploads[1].body?.get('left_video')).toBe(right);
        expect(uploads[1].body?.get('right_video')).toBe(left);
        uploads[1].responseText = JSON.stringify({ code: '1000', data: { id: submission.id } });
        act(() => uploads[1].onload?.());
        expect(await screen.findByText('Điểm: 0')).toBeTruthy();
        expect(screen.queryByRole('link', { name: /báo cáo/ })).toBeNull();
        const chart = within(await screen.findByRole('figure')); // số đo hiện sau khi biết bài chưa có báo cáo
        expect(chart.getByText('0,12')).toBeTruthy();
        expect(chart.getByText('0,08')).toBeTruthy();
        expect(calls.filter((call) => call.path === 'get_comment').map((call) => [call.body?.id, call.body?.index])).toEqual([
            [submission.id, '0'], [submission.id, '1'],
        ]);
    });

    it('học viên không có nút chấm lại ngay cả khi chính mình nộp bài lỗi', async () => {
        const calls = mockApi(({ path }) => {
            if (path === 'get_post') return { data: submission };
            if (path === 'get_comment') return { data: { data: [{ ...grade, score: null, comment: 'Lỗi chấm' }] } };
            return { code: '9994' };
        });
        setSession(hv);
        open(`/posts/${submission.id}`);
        await screen.findByText('Lỗi chấm');
        expect(screen.queryByRole('button', { name: 'Chấm lại' })).toBeNull();
        expect(screen.queryByRole('link', { name: /báo cáo/ })).toBeNull();
        expect(calls.some((c) => c.path === 'regrade_post')).toBe(false);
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
        cleanup();
        open(`/posts/${submission.id}`);
        await waitFor(() => expect(calls.filter((call) => call.path === 'get_comment')).toHaveLength(3));
        expect(await screen.findByText('Đang chấm điểm…')).toBeTruthy();
        expect(screen.queryByText('AI đang bận')).toBeNull();
    });
});

describe('báo cáo, kết quả và dữ liệu đã lưu', () => {
    const path = `/posts/${submission.id}`;
    const keys = postKeys(hv.userId, submission.id);

    it('mở báo cáo từ SystemBot, không lưu URL tạm, xem điểm 0 khi mất mạng và lấy điểm mới khi thử lại', async () => {
        let online = true;
        let score = 0;
        mockApi((call) => {
            if (!online) throw new TypeError('offline');
            if (call.path === 'get_post') return { data: submission };
            if (call.path === 'get_comment') return { data: { data: [{ ...grade, score }] } };
            return { code: '9994' };
        });
        setSession(hv);
        open(path);
        const html = await screen.findByRole('link', { name: 'Xem báo cáo HTML' });
        expect(html.getAttribute('href')).toBe(grade.report_html_url);
        expect(html.getAttribute('rel')).toContain('noreferrer');
        const zip = screen.getByRole('link', { name: 'Tải báo cáo ZIP' });
        expect(zip.getAttribute('href')).toBe(new URL(grade.report_zip_url, new URL(API_URL, location.origin)).href);
        expect(zip.hasAttribute('download')).toBe(true);
        expect(readCache(keys.grade)).toEqual({ score: 0, detail: grade.detail_mistakes });
        cleanup();
        online = false;
        open(path);
        await screen.findByText(/Đang xem bản đã lưu/);
        expect(await screen.findByText('Điểm: 0')).toBeTruthy();
        expect(screen.queryByRole('link', { name: /báo cáo/ })).toBeNull();
        expect(screen.getByRole('figure')).toBeTruthy();
        online = true;
        score = 88;
        fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
        await screen.findByText('Điểm: 88');
        expect(readCache(keys.grade)).toMatchObject({ score: 88 });
        cleanup();
        setSession(gv);
        expect(readCache(keys.detail)).toBeUndefined();
        expect(readCache(keys.grade)).toBeUndefined();
    });

    it('bỏ qua URL nguy hiểm và liên kết từ bình luận của người dùng', async () => {
        mockApi((call) => {
            if (call.path === 'get_post') return { data: submission };
            if (call.path === 'get_comment') return { data: { data: [
                { ...grade, poster: { id: hv.userId }, score: 99 },
                { ...grade, report_html_url: 'javascript:alert(1)', report_zip_url: '//example.org/a.zip' },
            ] } };
            return { code: '9994' };
        });
        setSession(hv);
        open(path);
        await screen.findByText('Điểm: 0');
        expect(screen.queryByRole('link', { name: /báo cáo/ })).toBeNull();
    });

    it('chỉ hiện liên kết có trong kết quả khi máy chủ cung cấp riêng ZIP', async () => {
        mockApi((call) => {
            if (call.path === 'get_post') return { data: submission };
            if (call.path === 'get_comment') return { data: { data: [{ ...grade, report_html_url: undefined }] } };
            return { code: '9994' };
        });
        setSession(hv);
        open(path);
        await screen.findByRole('link', { name: 'Tải báo cáo ZIP' });
        expect(screen.queryByRole('link', { name: 'Xem báo cáo HTML' })).toBeNull();
    });

    it('không dùng bản lưu nếu server báo bài đã xóa', async () => {
        let removed = false;
        mockApi((call) => {
            if (call.path === 'get_post') return removed ? { code: '9992' } : { data: submission };
            if (call.path === 'get_comment') return { data: { data: [grade] } };
            return { code: '9994' };
        });
        setSession(hv);
        open(path);
        await screen.findByText('Điểm: 0');
        cleanup();
        removed = true;
        open(path);
        await screen.findByText('Bài viết không tồn tại.');
        expect(screen.queryByText(submission.described)).toBeNull();
        expect(readCache(keys.grade)).toBeUndefined();
        expect(readCache(keys.detail)).toBeUndefined();
    });

    it('khi chỉ API điểm mất mạng, cho thử lại và xóa bản lưu nếu bị từ chối quyền', async () => {
        let state = 'online';
        mockApi((call) => {
            if (call.path === 'get_post') return { data: submission };
            if (call.path !== 'get_comment') return { code: '9994' };
            if (state === 'offline') throw new TypeError('offline');
            if (state === 'blocked') return { data: { data: [grade], is_blocked: '1' } };
            return { data: { data: [grade] } };
        });
        setSession(hv);
        open(path);
        await screen.findByText('Điểm: 0');
        cleanup();
        state = 'offline';
        open(path);
        await screen.findByText(/Đang xem kết quả đã lưu/);
        expect(screen.getByText('Điểm: 0')).toBeTruthy();
        state = 'blocked';
        fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
        await screen.findByText(/không có quyền/);
        expect(screen.queryByText('Điểm: 0')).toBeNull();
        expect(readCache(keys.grade)).toBeUndefined();
        expect(readCache(keys.detail)).toBeUndefined();
    });

    it('lưu bình luận mới, lọc điểm SystemBot và xóa khi chặn', async () => {
        const comment = { id: 'c1', comment: 'Cảm ơn thầy', poster: { id: hv.userId, name: 'An', avatar: '' } };
        let online = true;
        let savedComment = false;
        mockApi((call) => {
            if (call.path === 'get_post') return { data: submission };
            if (call.path === 'get_comment') {
                if (!online) throw new TypeError('offline');
                return { data: { data: savedComment ? [comment, grade] : [grade] } };
            }
            if (call.path === 'set_comment') {
                savedComment = true;
                return { data: { data: [comment, grade] } };
            }
            if (call.path === 'set_block') return {};
            return { code: '9994' };
        });
        setSession(hv);
        open(path);
        await screen.findByText('Điểm: 0');
        const toggle = screen.getByRole('button', { name: /Bình luận/ });
        fireEvent.click(toggle);
        await screen.findByText(/Chưa có bình luận/);
        fireEvent.change(screen.getByLabelText('Viết bình luận'), { target: { value: comment.comment } });
        fireEvent.click(screen.getByRole('button', { name: 'Gửi bình luận' }));
        await screen.findByText(comment.comment);
        expect(readCache(keys.comments)).toHaveLength(1);
        fireEvent.click(toggle);
        online = false;
        fireEvent.click(toggle);
        await screen.findByText(/Mất kết nối tới máy chủ/);
        expect(screen.getByText(comment.comment)).toBeTruthy();
        await setBlock(gv.userId, true);
        expect(readCache(keys.comments)).toBeUndefined();
        expect(readCache(keys.grade)).toBeUndefined();
        expect(readCache(keys.detail)).toBeUndefined();
    });

    it('tìm kiếm (kể cả #hashtag) chỉ gửi một request dù effect chạy hai lần như StrictMode ở bản dev', async () => {
        const calls = mockApi((call) => {
            if (call.path === 'search') return { data: { posts: [], users: [] } };
            if (call.path === 'get_saved_search') return { data: [{ id: '1', keyword: 'múa' }] };
            return { code: '9994' };
        });
        setSession(hv);
        const strict = (path: string) =>
            render(<StrictMode><MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter></StrictMode>);

        strict('/search');
        await screen.findByText('múa');
        expect(calls.filter((c) => c.path === 'get_saved_search')).toHaveLength(1);
        cleanup();

        strict('/search?q=%23yoga');
        await screen.findByText(/Không tìm thấy kết quả/);
        expect(calls.filter((c) => c.path === 'search').map((c) => c.body?.keyword)).toEqual(['#yoga']);
        fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }));
        await waitFor(() => expect(calls.filter((c) => c.path === 'search')).toHaveLength(2));
    });

    it('không làm hiện lại từ khóa vừa xóa khi tải lại lịch sử bị mất mạng', async () => {
        let online = true;
        const calls = mockApi((call) => {
            if (call.path === 'del_saved_search') { online = false; return {}; }
            if (call.path !== 'get_saved_search') return { code: '9994' };
            if (!online) throw new TypeError('offline');
            return { data: [{ id: '1', keyword: 'Múa' }, { id: '2', keyword: 'Múa' }, { id: '3', keyword: 'Yoga' }] };
        });
        setSession(hv);
        open('/search');
        fireEvent.click(await screen.findByRole('button', { name: 'Xóa “Múa” khỏi lịch sử' }));
        await screen.findByText(/Mất kết nối tới máy chủ/);
        expect(calls.filter((c) => c.path === 'del_saved_search')).toHaveLength(2);
        cleanup();
        open('/search');
        await screen.findByText(/Mất kết nối tới máy chủ/);
        expect(screen.queryByText('Múa')).toBeNull();
        expect(screen.getByText('Yoga')).toBeTruthy();
    });
});

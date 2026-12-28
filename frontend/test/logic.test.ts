import { describe, expect, it } from 'vitest';
import { validatePassword, validatePhone, validateUsername } from '../src/features/auth/validation';
import { MAX_VIDEO_MB, validateVideo } from '../src/features/exercises/videoCheck';
import { validateComment } from '../src/features/interactions/CommentInput';
import { interactionBlockReason } from '../src/features/interactions/PostInteractions';
import { mergeById } from '../src/shared/hooks/usePagedList';
import { can, isAdmin } from '../src/shared/permissions/permissions';
import { toPostSummary } from '../src/shared/posts/normalize';
import { gv, hv } from './setup';

describe('validation', () => {
    it('số điện thoại', () => {
        expect(validatePhone('0987654321')).toBe('');
        for (const bad of ['', '987654321', '09876543210', '098765432a']) expect(validatePhone(bad)).not.toBe('');
    });

    it('mật khẩu theo DTO backend (6–10, chữ và số)', () => {
        expect(validatePassword('Demo123456')).toBe('');
        // Mật khẩu demo trong docx bị backend từ chối
        expect(validatePassword('Demo@123456')).not.toBe('');
        expect(validatePassword('abc12')).not.toBe('');
        expect(validatePassword('0987654321', '0987654321')).toContain('số điện thoại');
    });

    it('tên hiển thị nhận tiếng Việt (kể cả dạng tổ hợp), không nhận ký tự đặc biệt', () => {
        expect(validateUsername('Nguyễn Văn Dũng')).toBe('');
        expect(validateUsername('Nguyễn Văn Dũng'.normalize('NFD'))).toBe('');
        expect(validateUsername('a@b')).not.toBe('');
        expect(validateUsername('0987654321', '0987654321')).not.toBe('');
    });

    it('bình luận 500 ký tự, emoji tính 1', () => {
        expect(validateComment('   ')).not.toBe('');
        expect(validateComment('😀'.repeat(500))).toBe('');
        expect(validateComment('a'.repeat(501))).not.toBe('');
    });

    it('video tối thiểu 10 giây', async () => {
        const video = new File(['x'], 'a.mp4', { type: 'video/mp4' });
        expect(await validateVideo(video, async () => 9.9)).not.toBe('');
        expect(await validateVideo(video, async () => 10)).toBe('');
        expect(await validateVideo(new File(['x'], 'a.png', { type: 'image/png' }))).not.toBe('');
    });

    it('chặn tệp trống, sai đuôi, hỏng hoặc không xác định được thời lượng', async () => {
        const video = new File(['x'], 'clip.webm', { type: 'video/webm' });
        expect(await validateVideo(new File([], 'empty.mp4'), async () => 12)).toContain('trống');
        expect(await validateVideo(new File(['x'], 'clip.wmv', { type: 'video/x-ms-wmv' }), async () => 12)).toContain('định dạng');
        for (const duration of [NaN, Infinity, 0]) {
            expect(await validateVideo(video, async () => duration)).toContain('Không đọc được');
        }
        expect(await validateVideo(video, async () => { throw new Error(); })).toContain('Không đọc được');
    });

    it('kiểm tra giới hạn dung lượng theo từng video trước khi đọc thông tin tệp', async () => {
        const limit = MAX_VIDEO_MB * 1024 * 1024;
        const file = (size: number) => Object.defineProperty(new File(['v'], 'clip.MP4'), 'size', { value: size });
        expect(await validateVideo(file(limit), async () => 10)).toBe('');
        expect(await validateVideo(file(limit + 1), async () => 10)).toContain(`${MAX_VIDEO_MB} MB`);
    });

    it('chấp nhận đuôi mà Media Server cho phép khi trình duyệt đọc được video', async () => {
        for (const ext of ['mp4', 'mov', 'm4v', 'webm', 'avi', 'mkv']) {
            expect(await validateVideo(new File(['v'], `clip.${ext}`), async () => 11)).toBe('');
        }
    });
});

describe('phân quyền', () => {
    it('đúng bảng HV/GV', () => {
        expect(can('HV', 'submitExercise')).toBe(true);
        expect(can('GV', 'submitExercise')).toBe(false);
        for (const action of ['regrade', 'approveEnrollment', 'manageExercise'] as const) {
            expect(can('GV', action)).toBe(true);
            expect(can('HV', action)).toBe(false);
        }
        expect(can('HV', 'comment') && can('GV', 'report')).toBe(true);
        expect(can(undefined, 'like')).toBe(false);
    });

    it('Admin chỉ là GV nằm trong danh sách cấu hình', () => {
        expect(isAdmin(gv, [gv.phonenumber])).toBe(true);
        expect(isAdmin(gv, [])).toBe(false);
        expect(isAdmin(hv, [hv.phonenumber])).toBe(false);
    });
});

describe('dữ liệu bài viết', () => {
    it('chuẩn hóa hai kiểu response và bỏ thumb giữ chỗ', () => {
        const post = toPostSummary({
            post_id: 'p1',
            video: [{ url: 'u', thumb: 'thumbnail_0.jpg' }],
            created: '1700000000.5',
            like: '3',
            is_liked: '1',
            can_comment: '0',
            author: { id: 'a', username: 'GV A' },
        });
        expect(post).toMatchObject({ id: 'p1', likeCount: 3, isLiked: true, canComment: false });
        expect(post.videos[0].thumb).toBe('');
        const thumbOf = (thumb: string) => toPostSummary({ video: [{ url: 'http://x/videos/1/stream', thumb }] }).videos[0].thumb;
        expect(thumbOf('http://x/videos/1/stream')).toBe('');
        expect(thumbOf('http://x/videos/2/stream?is_thumb=true')).toBe('http://x/videos/2/stream?is_thumb=true');
        expect(post.created).toBe('2023-11-14T22:13:20.500Z');
        expect(toPostSummary({ post_id: 'p2', created: '2026-06-09T15:14:33.063Z' }).created).toBe('2026-06-09T15:14:33.063Z');
        expect(interactionBlockReason(post)).toContain('khóa');
        expect(interactionBlockReason({ ...post, isBlocked: true })).toContain('Đã chặn');
    });

    it('gộp trang không chèn trùng', () => {
        expect(mergeById(['a', 'b'], ['b', 'c', 'c'], (x) => x)).toEqual(['a', 'b', 'c']);
    });
});

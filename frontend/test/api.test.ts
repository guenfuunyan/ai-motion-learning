// Backend từ chối field thừa, nên so sánh CHÍNH XÁC body của từng lời gọi với DTO.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listAccounts, listReports, setAccountStatus, toAdminAccount } from '../src/features/admin/api';
import { changeInfoAfterSignup, login, logout, signup } from '../src/features/auth/api';
import { approveEnrollment, listCourses, listEnrollmentRequests, requestCourse } from '../src/features/courses/api';
import { createExercise, submitExercise, updateExercise } from '../src/features/exercises/api';
import { addComment, getComments, likePost, reportPost } from '../src/features/interactions/api';
import { getProfile } from '../src/features/profile/api';
import { deleteSavedSearch, search } from '../src/features/search/api';
import { apiRequest } from '../src/shared/api/http';
import { readCache, writeCache } from '../src/shared/cache/cache';
import { deletePost, listPosts } from '../src/shared/posts/api';
import { postKeys } from '../src/shared/posts/cache';
import { clearSession, getEndReason, getSession, setSession } from '../src/shared/session/session';
import { gv, hv, mockApi } from './setup';

beforeEach(() => {
    localStorage.clear();
    setSession(hv);
});
afterEach(() => {
    clearSession('logout');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const keys = (body: object | undefined) => Object.keys(body ?? {}).sort();

describe('hợp đồng request', () => {
    it('auth', async () => {
        const calls = mockApi(() => ({ data: { id: 'hv-1', username: 'An', token: 't2', avatar: '', role: 'HV' } }));
        await login('0987654321', 'abc123');
        await signup('0987654321', 'abc123', 'HV');
        await changeInfoAfterSignup('An');
        await logout();
        expect(calls.map((c) => c.path)).toEqual(['login', 'signup', 'change_info_after_signup', 'logout']);
        expect(keys(calls[0].body)).toEqual(['devtoken', 'password', 'phonenumber']);
        expect(keys(calls[1].body)).toEqual(['password', 'phonenumber', 'role', 'uuid']);
        expect(keys(calls[2].body)).toEqual(['token', 'username']);
        expect(keys(calls[3].body)).toEqual(['token']);
        expect(getSession()).toBeNull();
    });

    it('khóa học', async () => {
        const calls = mockApi((c) => ({
            data: c.path === 'get_list_courses' ? { total: '0', courses: [] } : { total: 0, data: [] },
        }));
        await listCourses(1);
        await listEnrollmentRequests(0);
        await requestCourse('gv-9');
        await approveEnrollment('hv-7', false);
        expect(calls[0].body).toEqual({ token: 'tok-hv', index: '1', count: '20' });
        expect(calls[1].body).toEqual({ token: 'tok-hv', index: '0', count: '20' });
        expect(calls[2].body).toEqual({ token: 'tok-hv', course_id: 'gv-9', user_id: 'hv-1' });
        expect(calls[3].body).toEqual({ token: 'tok-hv', user_id: 'hv-7', is_accept: '0' });
    });

    it('gộp khóa học lặp theo giảng viên', async () => {
        const row = { course_id: 'g', username: 'G', description: '', avatar: '', is_enrolled: '0', is_requested: '1' };
        mockApi(() => ({ data: { total: '2', courses: [row, row] } }));
        const page = await listCourses(0);
        expect(page.items).toHaveLength(1);
        expect(page.items[0].status).toBe('pending');
        expect(page.hasMore).toBe(false);
    });

    it('tương tác và tìm kiếm', async () => {
        const calls = mockApi((c) => ({
            data:
                c.path === 'search'
                    ? { posts: [], users: [] }
                    : c.path === 'like_post'
                      ? { like: '2', is_liked: '1' }
                      : { data: [], is_blocked: '0' },
        }));
        expect(await likePost('p1')).toEqual({ count: 2, liked: true });
        await addComment('p1', 'hay');
        await getComments('p1', 2);
        await reportPost('p1', 'Spam', 'x');
        await search({ keyword: 'múa', categoryId: '', durationMin: '' }, 0);
        await deleteSavedSearch('s1');
        expect(calls[0].body).toEqual({ token: 'tok-hv', id: 'p1' });
        expect(calls[1].body).toEqual({ token: 'tok-hv', id: 'p1', comment: 'hay', index: '0', count: '20' });
        expect(calls[2].body).toEqual({ token: 'tok-hv', id: 'p1', index: '2', count: '20' });
        expect(calls[3].body).toEqual({ token: 'tok-hv', id: 'p1', subject: 'Spam', details: 'x' });
        expect(calls[4].body).toEqual({ token: 'tok-hv', keyword: 'múa', index: '0', count: '20' });
        expect(calls[5].body).toEqual({ token: 'tok-hv', search_id: 's1', all: '0' });
    });

    it('bỏ comment của SystemBot', async () => {
        mockApi(() => ({
            data: {
                is_blocked: '0',
                data: [
                    { id: 'c1', comment: null, score: '85', poster: { id: '00000000-0000-0000-0000-000000000001' } },
                    { id: 'c2', comment: 'ok', poster: { id: 'u' } },
                ],
            },
        }));
        expect((await getComments('p', 0)).items.map((c) => c.id)).toEqual(['c2']);
    });

    it('không gửi add_post khi bài tập mới không có video nào', async () => {
        setSession(gv);
        const calls = mockApi();
        await expect(createExercise({ described: '' })).rejects.toThrow('ít nhất một video');
        expect(calls).toHaveLength(0);
    });

    it('bài tập mới và bài nộp chỉ một video vẫn gửi add_post', async () => {
        setSession(gv);
        const calls = mockApi(() => ({ data: { id: 'p9' } }));
        await createExercise({ described: 'một góc', left: new File(['v'], 'a.mp4') });
        await submitExercise('e1', 'gv-1', undefined, new File(['v'], 'b.mp4'));
        expect(calls.map((c) => c.path)).toEqual(['add_post', 'add_post']);
    });

    it.each([[413, 'vượt giới hạn'], [415, 'không hỗ trợ']] as const)('hiểu lỗi tải video HTTP %i kể cả khi proxy trả HTML', async (status, message) => {
        mockApi(() => ({ status, raw: '<html></html>' }));
        await expect(apiRequest('add_post', { multipart: true })).rejects.toThrow(message);
    });

    it('chỉ xóa bản lưu của bài tập được sửa hoặc xóa thành công', async () => {
        setSession(gv);
        const first = postKeys(gv.userId, 'p1');
        const other = postKeys(gv.userId, 'p2');
        writeCache(first.detail, { id: 'p1' });
        writeCache(other.detail, { id: 'p2' });
        mockApi(() => ({ code: '1010' }));
        await expect(updateExercise('p1', { described: 'Sửa' })).rejects.toThrow();
        expect(readCache(first.detail)).toBeTruthy();
        mockApi();
        await updateExercise('p1', { described: 'Sửa' });
        expect(readCache(first.detail)).toBeUndefined();
        expect(readCache(other.detail)).toBeTruthy();
        await deletePost('p2');
        expect(readCache(other.detail)).toBeUndefined();
    });

    it('bài tập, trang cá nhân', async () => {
        setSession(gv);
        const calls = mockApi((c) => ({ data: c.path === 'get_list_posts' ? { posts: [] } : { id: 'x' } }));
        const video = new File(['v'], 'v.mp4', { type: 'video/mp4' });
        await createExercise({ described: 'bài 1', left: video, right: video });
        await updateExercise('p1', { described: '' });
        await listPosts(1, 'gv-1');
        await deletePost('p1');
        await getProfile('u2');
        expect(keys(calls[0].body)).toEqual(['course_id', 'described', 'device_master', 'left_video', 'right_video', 'token']);
        expect(keys(calls[1].body)).toEqual(['described', 'id', 'token']);
        // Không được gửi last_id cùng index
        expect(calls[2].body).toEqual({ token: 'tok-gv', index: '1', count: '20', user_id: 'gv-1' });
        expect(calls[3]).toMatchObject({ method: 'DELETE', path: 'delete_post/p1', body: undefined });
        expect(calls[3].headers.authorization).toBe('Bearer tok-gv');
        expect(calls[4].body).toEqual({ token: 'tok-gv', userId: 'u2' });
    });

    it('admin: token đi bằng header (không vào body), loại bỏ password/token, report dùng offset', async () => {
        setSession(gv);
        const calls = mockApi((c) => ({
            data: c.path === 'users' ? [{ id: '1', password: 'secret', token: 'secret', role: 'HV' }] : [],
        }));
        const accounts = await listAccounts();
        await setAccountStatus('1', 'LOCKED');
        await listReports(2);
        expect(JSON.stringify(accounts)).not.toContain('secret');
        expect(calls[0]).toMatchObject({ method: 'GET', path: 'users', body: undefined });
        expect(calls[0].headers.authorization).toBe('Bearer tok-gv');
        // toEqual: body PATCH chỉ có đúng {status}, thừa field (kể cả token) là backend trả 1004
        expect(calls[1]).toMatchObject({ method: 'PATCH', path: 'users/1' });
        expect(calls[1].body).toEqual({ status: 'LOCKED' });
        expect(calls[1].headers.authorization).toBe('Bearer tok-gv');
        expect(calls[2].body).toEqual({ token: 'tok-gv', index: '40', count: '20' });
        expect(calls[2].headers.authorization).toBeUndefined();
    });
});

describe('xác thực bằng header Authorization', () => {
    it('auth "header": gửi Bearer, không đặt token vào body (kể cả khi có body)', async () => {
        const calls = mockApi();
        await apiRequest('users', { method: 'GET', auth: 'header' });
        await apiRequest('users/1', { method: 'PATCH', auth: 'header', body: { status: 'LOCKED' } });
        await apiRequest('x', { method: 'POST', auth: 'header', body: { a: '1' } });
        await apiRequest('x', { method: 'POST', auth: 'header', multipart: true, body: { a: '1' } });
        expect(calls.map((c) => c.headers.authorization)).toEqual(Array(4).fill('Bearer tok-hv'));
        expect(calls.map((c) => c.body)).toEqual([undefined, { status: 'LOCKED' }, { a: '1' }, { a: '1' }]);
        expect(calls[1].headers['content-type']).toBe('application/json');
        expect(JSON.stringify(calls.map((c) => c.body))).not.toContain('tok-hv');
    });

    it('không gửi header khi không có phiên: báo 9998, không gọi server', async () => {
        clearSession('logout');
        const calls = mockApi();
        await expect(apiRequest('users', { method: 'GET', auth: 'header' })).rejects.toMatchObject({ code: '9998' });
        await expect(listAccounts()).rejects.toMatchObject({ code: '9998' });
        await expect(deletePost('p1')).rejects.toMatchObject({ code: '9998' });
        expect(calls).toHaveLength(0);
    });

    it('route công khai và chế độ cũ không gửi Authorization', async () => {
        const calls = mockApi();
        await apiRequest('login', { auth: false, body: { a: '1' } });
        await apiRequest('x', { method: 'GET', auth: false });
        await apiRequest('like_post', { body: { id: 'p' } });
        expect(calls.map((c) => c.headers.authorization)).toEqual([undefined, undefined, undefined]);
        // POST mặc định vẫn đặt token trong body như trước
        expect(calls[2].body).toEqual({ token: 'tok-hv', id: 'p' });
    });

    it('token truyền riêng được dùng làm Bearer', async () => {
        clearSession('logout');
        const calls = mockApi();
        await apiRequest('users', { method: 'GET', auth: 'header', token: 'tok-khac' });
        expect(calls[0].headers.authorization).toBe('Bearer tok-khac');
    });

    it('listAccounts / setAccountStatus / deletePost gửi đúng method, URL, header, body', async () => {
        setSession(gv);
        const calls = mockApi((c) => ({ data: c.path === 'users' ? [] : {} }));
        await listAccounts();
        await setAccountStatus('a/b', 'ACTIVE');
        await deletePost('p 1');
        expect(calls.map((c) => [c.method, c.path])).toEqual([
            ['GET', 'users'],
            ['PATCH', 'users/a%2Fb'],
            ['DELETE', 'delete_post/p%201'],
        ]);
        expect(calls.map((c) => c.headers.authorization)).toEqual(Array(3).fill('Bearer tok-gv'));
        expect(calls.map((c) => c.body)).toEqual([undefined, { status: 'ACTIVE' }, undefined]);
    });

    it('1009: HV gọi /users hoặc người khác xóa bài -> báo không có quyền, giữ phiên, không xóa cache', async () => {
        const cache = postKeys(hv.userId, 'p1');
        writeCache(cache.detail, { id: 'p1' });
        mockApi(() => ({ code: '1009', status: 403 }));
        await expect(listAccounts()).rejects.toThrow('không có quyền');
        await expect(setAccountStatus('1', 'LOCKED')).rejects.toMatchObject({ code: '1009' });
        await expect(deletePost('p1')).rejects.toThrow('không có quyền');
        expect(getSession()).not.toBeNull();
        expect(readCache(cache.detail)).toBeTruthy();
    });

    it('9998 / 9991 khi dùng header: kết thúc phiên đúng lý do', async () => {
        mockApi(() => ({ code: '9998', status: 401 }));
        await expect(listAccounts()).rejects.toMatchObject({ code: '9998' });
        expect(getSession()).toBeNull();
        expect(getEndReason()).toBe('expired');
        setSession(gv);
        mockApi(() => ({ code: '9991', status: 401 }));
        await expect(deletePost('p1')).rejects.toMatchObject({ code: '9991' });
        expect(getEndReason()).toBe('locked');
    });

    it('9998 trả muộn cho token cũ không đá phiên mới', async () => {
        mockApi(() => {
            setSession(gv); // đổi tài khoản khi request đang bay
            return { code: '9998', status: 401 };
        });
        await expect(listAccounts()).rejects.toMatchObject({ code: '9998' });
        expect(getSession()?.token).toBe('tok-gv');
    });

    it('toAdminAccount chỉ giữ field hiển thị, bỏ password/token/devtoken nếu backend lỡ trả', () => {
        const account = toAdminAccount({
            id: 7,
            phonenumber: '0900000000',
            username: 'A',
            avatar: '',
            role: 'HV',
            status: 'ACTIVE',
            online: 1,
            createdAt: '2026-01-01',
            password: 'mat-khau',
            token: 'jwt',
            devtoken: 'fcm',
        });
        expect(Object.keys(account).sort()).toEqual(['avatar', 'createdAt', 'id', 'online', 'phonenumber', 'role', 'status', 'username']);
        expect(JSON.stringify(account)).not.toMatch(/mat-khau|jwt|fcm/);
    });
});

describe('xử lý lỗi', () => {
    it('token hết hạn (HTTP 401): xóa session, xóa cache', async () => {
        writeCache('profile:hv-1', { a: 1 });
        mockApi(() => ({ code: '9998', status: 401 }));
        await expect(apiRequest('get_list_courses')).rejects.toMatchObject({ code: '9998' });
        expect(getSession()).toBeNull();
        expect(getEndReason()).toBe('expired');
        expect(readCache('profile:hv-1')).toBeUndefined();
    });

    it('tài khoản bị khóa là mã 9991', async () => {
        mockApi(() => ({ code: '9991', status: 401 }));
        await expect(apiRequest('x')).rejects.toThrow('khóa');
        expect(getEndReason()).toBe('locked');
    });

    it('lỗi khác không đăng xuất; 1004 hiển thị nguyên văn server', async () => {
        mockApi(() => ({ code: '1004', message: 'Mật khẩu không chính xác', status: 400 }));
        await expect(apiRequest('x')).rejects.toThrow('Mật khẩu không chính xác');
        expect(getSession()).not.toBeNull();
    });

    it('offline thì không gọi server', async () => {
        const calls = mockApi();
        vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
        await expect(apiRequest('x')).rejects.toMatchObject({ code: 'OFFLINE' });
        expect(calls).toHaveLength(0);
    });

    it('response sai định dạng, HTTP 500, mất mạng', async () => {
        mockApi(() => ({ raw: '<html>' }));
        await expect(apiRequest('x')).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
        mockApi(() => ({ raw: 'oops', status: 502 }));
        await expect(apiRequest('x')).rejects.toMatchObject({ code: 'HTTP_500' });
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('failed')));
        await expect(apiRequest('x')).rejects.toMatchObject({ code: 'NETWORK' });
    });

    it('9994 là danh sách rỗng, không phải lỗi', async () => {
        mockApi(() => ({ code: '9994' }));
        expect(await listCourses(0)).toEqual({ items: [], hasMore: false });
    });
});

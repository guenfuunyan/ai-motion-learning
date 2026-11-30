// Backend: "khóa học" = một giảng viên. course_id chính là user id của GV.
// Các API này dùng `index` là SỐ TRANG.
import { PAGE_SIZE } from '../../config';
import { apiRequest, orIfNoData } from '../../shared/api/http';
import type { Page, UserBrief } from '../../shared/api/types';
import { getSession } from '../../shared/session/session';

export type EnrollmentStatus = 'accepted' | 'pending' | 'none';

export interface Course {
    teacherId: string;
    teacherName: string;
    avatar: string;
    description: string;
    thumb: string;
    /** Ảnh bìa theo góc quay, để hiện khung hai góc. Chuỗi rỗng = không có. */
    thumbs: { left: string; right: string };
    status: EnrollmentStatus;
}

export interface EnrollmentRequest {
    studentId: string;
    name: string;
    avatar: string;
    created: string;
}

interface RawCourse {
    course_id: string;
    description: string;
    username: string;
    avatar: string;
    left_video_thumb: string;
    right_video_thumb: string;
    is_enrolled: string;
    is_requested: string;
}

const paging = (page: number) => ({ index: String(page), count: String(PAGE_SIZE) });
const hasMorePages = (page: number, received: number, total: number) =>
    received > 0 && (page + 1) * PAGE_SIZE < total;

/** Server trả một dòng cho MỖI BÀI của GV nên một khóa có thể lặp; dedupe theo teacherId. */
export async function listCourses(page: number): Promise<Page<Course>> {
    const data = await orIfNoData(
        apiRequest<{ total: string; courses: RawCourse[] }>('get_list_courses', { body: paging(page) }),
        { total: '0', courses: [] },
    );
    const byTeacher = new Map<string, Course>();
    for (const c of data.courses) {
        if (byTeacher.has(c.course_id)) continue;
        byTeacher.set(c.course_id, {
            teacherId: c.course_id,
            teacherName: c.username || 'Giảng viên',
            avatar: c.avatar,
            description: c.description,
            thumb: c.left_video_thumb || c.right_video_thumb,
            thumbs: { left: c.left_video_thumb ?? '', right: c.right_video_thumb ?? '' },
            status: c.is_enrolled === '1' ? 'accepted' : c.is_requested === '1' ? 'pending' : 'none',
        });
    }
    return { items: [...byTeacher.values()], hasMore: hasMorePages(page, data.courses.length, Number(data.total)) };
}

async function listPeople(path: string, field: 'courses' | 'students', page: number, userId?: string): Promise<Page<UserBrief>> {
    const data = await orIfNoData(
        apiRequest<Record<string, unknown>>(path, { body: { ...paging(page), user_id: userId } }),
        { total: '0', [field]: [] },
    );
    const items = data[field] as UserBrief[];
    return { items, hasMore: hasMorePages(page, items.length, Number(data.total)) };
}

/** Khóa (giảng viên) mà học viên đã tham gia. */
export const listCoursesOfStudent = (studentId: string, page: number) =>
    listPeople('get_list_courses_of_student', 'courses', page, studentId);

/** Bỏ trống teacherId = học viên của chính mình. */
export const listStudents = (page: number, teacherId?: string) =>
    listPeople('get_list_students', 'students', page, teacherId);

export async function listEnrollmentRequests(page: number, teacherId?: string): Promise<Page<EnrollmentRequest>> {
    type Raw = { request: { id: string; user_name: string; avatar: string; created: string } };
    const data = await orIfNoData(
        apiRequest<{ total: number; data: Raw[] }>('get_requested_enrollment', {
            body: { ...paging(page), user_id: teacherId },
        }),
        { total: 0, data: [] },
    );
    const items = data.data.map(({ request }) => ({
        studentId: request.id,
        name: request.user_name || 'Học viên',
        avatar: request.avatar,
        created: request.created,
    }));
    return { items, hasMore: hasMorePages(page, items.length, Number(data.total)) };
}

export async function requestCourse(teacherId: string): Promise<void> {
    await apiRequest('set_request_course', { body: { course_id: teacherId, user_id: getSession()?.userId } });
}

export async function approveEnrollment(studentId: string, accept: boolean): Promise<void> {
    await apiRequest('set_approve_enrollment', { body: { user_id: studentId, is_accept: accept ? '1' : '0' } });
}

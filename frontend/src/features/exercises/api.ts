// Backend không có API bài tập riêng: BÀI TẬP = bài viết của GV (không có exercise_id).
// Học viên nộp bằng add_post {course_id: id GV, exercise_id: id bài tập}  -> phần của Trọng/Công.
import { apiRequest } from '../../shared/api/http';
import type { Page, PostSummary } from '../../shared/api/types';
import { listPosts } from '../../shared/posts/api';
import { getDeviceId } from '../../shared/session/device';
import { getSession } from '../../shared/session/session';

export async function listExercises(teacherId: string, page: number): Promise<Page<PostSummary>> {
    const result = await listPosts(page, teacherId);
    return { ...result, items: result.items.filter((p) => !p.exerciseId) };
}

export interface ExerciseInput {
    described: string;
    left?: File;
    right?: File;
}

/** add_post bắt buộc ĐỦ HAI video (trái và phải). */
export async function createExercise(input: ExerciseInput): Promise<void> {
    await apiRequest('add_post', {
        multipart: true,
        body: {
            described: input.described,
            device_master: getDeviceId(),
            course_id: getSession()?.userId,
            left_video: input.left,
            right_video: input.right,
        },
    });
}

/** Gửi file nào thì server thay video đó. Server từ chối (1010) nếu đã có học viên nộp bài. */
export async function updateExercise(id: string, input: ExerciseInput): Promise<void> {
    await apiRequest('edit_post', {
        multipart: true,
        body: { id, described: input.described, left_video: input.left, right_video: input.right },
    });
}

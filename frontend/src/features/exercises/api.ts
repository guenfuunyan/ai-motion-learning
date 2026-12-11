// Backend không có API bài tập riêng: BÀI TẬP = bài viết của GV (không có exercise_id).
// Học viên nộp bằng add_post {course_id: id GV, exercise_id: id bài tập}.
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
export async function createExercise(input: ExerciseInput, onUploadProgress?: (percent: number) => void): Promise<void> {
    await apiRequest('add_post', {
        multipart: true,
        onUploadProgress,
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
export async function updateExercise(id: string, input: ExerciseInput, onUploadProgress?: (percent: number) => void): Promise<void> {
    await apiRequest('edit_post', {
        multipart: true,
        onUploadProgress: input.left || input.right ? onUploadProgress : undefined,
        body: { id, described: input.described, left_video: input.left, right_video: input.right },
    });
}

export async function submitExercise(
    exerciseId: string,
    teacherId: string,
    left: File,
    right: File,
    onUploadProgress?: (percent: number) => void,
): Promise<string | undefined> {
    const data = await apiRequest<{ post_id?: string; id?: string }>('add_post', {
        multipart: true,
        onUploadProgress,
        body: {
            course_id: teacherId,
            exercise_id: exerciseId,
            device_master: getDeviceId(),
            left_video: left,
            right_video: right,
        },
    });
    return data?.post_id || data?.id || undefined;
}

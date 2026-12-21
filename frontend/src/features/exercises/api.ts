// Backend không có API bài tập riêng: BÀI TẬP = bài viết của GV (không có exercise_id).
// Học viên nộp bằng add_post {course_id: id GV, exercise_id: id bài tập}.
import { Code, errorMessage, isCode, isNetworkError } from '../../shared/api/errors';
import { apiRequest } from '../../shared/api/http';
import type { Page, PostSummary } from '../../shared/api/types';
import { listPosts } from '../../shared/posts/api';
import { invalidatePosts } from '../../shared/posts/cache';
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

export function uploadErrorMessage(e: unknown) {
    if (isNetworkError(e) || isCode(e, Code.SERVER) || isCode(e, Code.EXCEPTION) || isCode(e, Code.BAD_RESPONSE)) {
        return `${errorMessage(e)} Các video đã chọn vẫn được giữ. Kiểm tra trang cá nhân ở tab khác trước khi gửi lại để tránh trùng bài.`;
    }
    return errorMessage(e);
}

/** add_post cần ít nhất một video (trái hoặc phải); đề cho phép chỉ một video. */
export async function createExercise(input: ExerciseInput, onUploadProgress?: (percent: number) => void): Promise<void> {
    if (!input.left && !input.right) throw new Error('Cần ít nhất một video, góc trái hoặc góc phải.');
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
    const userId = getSession()?.userId;
    await apiRequest('edit_post', {
        multipart: true,
        onUploadProgress: input.left || input.right ? onUploadProgress : undefined,
        body: { id, described: input.described, left_video: input.left, right_video: input.right },
    });
    invalidatePosts(userId, id);
}

export async function submitExercise(
    exerciseId: string,
    teacherId: string,
    left: File | undefined,
    right: File | undefined,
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

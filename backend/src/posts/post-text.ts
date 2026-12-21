import { ResponseCode } from '../enums/response-code.enum.ts';
import { ApiException } from '../common/exceptions/api.exception.ts';

// Đề tài: bài viết tối đa 500 từ.
export const MAX_POST_WORDS = 500;

export function assertPostWordLimit(text: string | undefined) {
    if (text && text.trim().split(/\s+/).length > MAX_POST_WORDS) {
        throw new ApiException(
            ResponseCode.INVALID_PARAMETER_VALUE,
            `Bài viết tối đa ${MAX_POST_WORDS} từ`,
        );
    }
}

// Khóa học = giáo viên (mỗi GV một khóa), bài tập = bài mẫu của GV. Dùng id nên không đổi khi đổi tên.
export const courseHashtag = (teacherId: string) => `#khoahoc_${teacherId.slice(0, 8)}`;
export const exerciseHashtag = (exerciseId: string) => `#baitap_${exerciseId.slice(0, 8)}`;

// Chèn hashtag còn thiếu vào đầu bài; đã có thì giữ nguyên để sửa bài không nhân đôi.
export function withLeadingTags(text: string, tags: string[]): string {
    const lower = text.toLowerCase();
    const missing = tags.filter((tag) => !lower.includes(tag));
    return [...missing, text.trim()].filter(Boolean).join(' ');
}

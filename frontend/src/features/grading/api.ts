import { PAGE_SIZE, SYSTEM_BOT_ID } from '../../config';
import { ApiError, Code } from '../../shared/api/errors';
import { apiRequest, orIfNoData } from '../../shared/api/http';

interface SystemComment {
    id: string;
    comment: string | null;
    score?: string | number | null;
    detail_mistakes?: string | null;
    poster?: { id: string };
}

export type GradeResult =
    | { status: 'processing' }
    | { status: 'success'; score: string | number; detail: string | null | undefined }
    | { status: 'failed'; commentId: string; message: string | null };

export async function getGrade(postId: string, previousFailure?: string, signal?: AbortSignal): Promise<GradeResult> {
    // Backend xếp comment mới nhất trước. Kết quả AI có thể bị đẩy sang trang sau.
    for (let page = 0; ; page++) {
        signal?.throwIfAborted();
        const data = await orIfNoData(
            apiRequest<{ data: SystemComment[]; is_blocked?: string }>('get_comment', {
                body: { id: postId, index: String(page), count: String(PAGE_SIZE) },
            }),
            { data: [] },
        );
        if (data.is_blocked === '1') throw new ApiError(Code.NOT_ACCESS);

        const comment = data.data.find((item) => item.poster?.id === SYSTEM_BOT_ID);
        if (comment?.score != null) return { status: 'success', score: comment.score, detail: comment.detail_mistakes };
        if (comment) {
            if (previousFailure === comment.id) return { status: 'processing' };
            return { status: 'failed', commentId: comment.id, message: comment.comment };
        }
        if (data.data.length < PAGE_SIZE) return { status: 'processing' };
    }
}

export async function regradePost(postId: string): Promise<void> {
    await apiRequest('regrade_post', { body: { id: postId } });
}

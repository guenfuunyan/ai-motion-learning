import { PAGE_SIZE, SYSTEM_BOT_ID } from '../../config';
import { apiRequest, orIfNoData } from '../../shared/api/http';
import type { Comment } from '../../shared/api/types';

interface RawComment {
    id: string;
    comment: string | null;
    created?: string;
    poster: { id: string; name: string; avatar: string };
}

interface RawComments {
    data: RawComment[];
    is_blocked: string;
}

export interface CommentPage {
    items: Comment[];
    hasMore: boolean;
    isBlocked: boolean;
}

// Bỏ comment điểm của SystemBot: phần đó do màn chấm điểm hiển thị.
function toPage(raw: RawComments, count = PAGE_SIZE): CommentPage {
    return {
        items: raw.data
            .filter((c) => c.poster?.id !== SYSTEM_BOT_ID)
            .map((c) => ({ id: c.id, text: c.comment ?? '', created: c.created ?? '', poster: c.poster })),
        hasMore: raw.data.length >= count,
        isBlocked: raw.is_blocked === '1',
    };
}

/** like_post là bật/tắt: gọi lần hai sẽ bỏ like. Server trả trạng thái cuối cùng. */
export async function likePost(postId: string) {
    const data = await apiRequest<{ like: string; is_liked: string }>('like_post', { body: { id: postId } });
    return { count: Number(data.like) || 0, liked: data.is_liked === '1' };
}

export async function getComments(postId: string, page: number, count = PAGE_SIZE): Promise<CommentPage> {
    return toPage(
        await orIfNoData(
            apiRequest<RawComments>('get_comment', {
                body: { id: postId, index: String(page), count: String(count) },
            }),
            { data: [], is_blocked: '0' },
        ), count,
    );
}

/** Trả về trang bình luận mới nhất. index và count là bắt buộc. */
export async function addComment(postId: string, comment: string): Promise<CommentPage> {
    return toPage(
        await apiRequest<RawComments>('set_comment', {
            body: { id: postId, comment, index: '0', count: String(PAGE_SIZE) },
        }),
    );
}

export async function reportPost(postId: string, subject: string, details: string): Promise<void> {
    await apiRequest('report_post', { body: { id: postId, subject, details } });
}

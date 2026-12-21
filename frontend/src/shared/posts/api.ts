// Các lời gọi bài viết mà phần của Dũng cần (bài tập, trang cá nhân, Admin).
// [NOI:TRONG-07] Nếu Trọng đã có service Newsfeed thì dùng chung một bản.
import { PAGE_SIZE } from '../../config';
import { ApiError, Code } from '../api/errors';
import { apiRequest, orIfNoData } from '../api/http';
import type { Page, PostSummary } from '../api/types';
import { getSession } from '../session/session';
import { invalidatePosts } from './cache';
import { toPostSummary, type RawPost } from './normalize';

/**
 * Chỉ phân trang bằng `index`. KHÔNG gửi kèm last_id: backend vừa lọc theo last_id vừa skip theo index
 * nên sẽ nhảy cóc bài.
 */
export async function listPosts(page: number, userId?: string, count = PAGE_SIZE): Promise<Page<PostSummary>> {
    const data = await orIfNoData(
        apiRequest<{ posts: RawPost[] }>('get_list_posts', {
            body: { index: String(page), count: String(count), user_id: userId },
        }),
        { posts: [] },
    );
    // Server có thể lọc bớt bài rỗng nên còn bài nào thì vẫn cho tải tiếp.
    return { items: data.posts.map(toPostSummary), hasMore: data.posts.length >= count };
}

export async function getPost(postId: string): Promise<PostSummary> {
    // user_id là chế độ xem thay chỉ dành cho giảng viên. Các màn này xem bằng token hiện tại.
    const data = await apiRequest<RawPost | { post: RawPost }>('get_post', {
        body: { id: postId },
    });
    const raw = data && typeof data === 'object' && ('post' in data ? data.post : data);
    if (!raw || (raw.post_id ?? raw.id) !== postId) throw new ApiError(Code.BAD_RESPONSE);
    return toPostSummary(raw);
}

export async function checkNewItems(latestPostId: string): Promise<boolean> {
    const data = await apiRequest<{ new_items: string }>('check_new_item', {
        auth: false,
        body: { last_id: latestPostId, category_id: '' },
    });
    return Number(data.new_items) > 0;
}

// [NOI:BE-02] Token đi bằng header Authorization: Bearer. Backend chỉ cho chủ bài hoặc GV xóa (người khác nhận 1009).
// FE đã nối sẵn; cần backend bản có guard (đang chờ BE Lead xác nhận), chưa chạy với backend thật.
export async function deletePost(postId: string): Promise<void> {
    const userId = getSession()?.userId;
    await apiRequest(`delete_post/${encodeURIComponent(postId)}`, { method: 'DELETE', auth: 'header' });
    invalidatePosts(userId, postId);
}

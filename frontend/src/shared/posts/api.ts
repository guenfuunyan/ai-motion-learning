// Các lời gọi bài viết mà phần của Dũng cần (bài tập, trang cá nhân, Admin).
// [NOI:TRONG-07] Nếu Trọng đã có service Newsfeed thì dùng chung một bản.
import { PAGE_SIZE } from '../../config';
import { apiRequest, orIfNoData } from '../api/http';
import type { Page, PostSummary } from '../api/types';
import { toPostSummary, type RawPost } from './normalize';

/**
 * Chỉ phân trang bằng `index`. KHÔNG gửi kèm last_id: backend vừa lọc theo last_id vừa skip theo index
 * nên sẽ nhảy cóc bài.
 */
export async function listPosts(page: number, userId?: string): Promise<Page<PostSummary>> {
    const data = await orIfNoData(
        apiRequest<{ posts: RawPost[] }>('get_list_posts', {
            body: { index: String(page), count: String(PAGE_SIZE), user_id: userId },
        }),
        { posts: [] },
    );
    // Server có thể lọc bớt bài rỗng nên còn bài nào thì vẫn cho tải tiếp.
    return { items: data.posts.map(toPostSummary), hasMore: data.posts.length >= PAGE_SIZE };
}

// [NOI:BE-02] Route này của backend không nhận token (xem phần cảnh báo bảo mật trong NOI-CODE.md).
export async function deletePost(postId: string): Promise<void> {
    await apiRequest(`delete_post/${encodeURIComponent(postId)}`, { method: 'DELETE', auth: false });
}

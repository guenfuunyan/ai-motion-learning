import { Code, isCode } from '../api/errors';
import { clearCacheByPrefix, removeCache } from '../cache/cache';

export function postKeys(userId: string, postId: string) {
    const prefix = `post:${userId}:${encodeURIComponent(postId)}:`;
    return { prefix, detail: prefix + 'detail', grade: prefix + 'grade', comments: prefix + 'comments' };
}

export function accessLost(error: unknown) {
    return isCode(error, Code.NOT_ACCESS) || isCode(error, Code.POST_NOT_FOUND) || isCode(error, Code.NO_DATA);
}

/** Khi chặn một người, cả bài và bình luận của họ có thể nằm ở nhiều trang. */
export function invalidatePosts(userId: string | undefined, postId?: string) {
    if (!userId) return;
    clearCacheByPrefix(postId ? postKeys(userId, postId).prefix : `post:${userId}:`);
    removeCache(`posts:list:${userId}`);
}

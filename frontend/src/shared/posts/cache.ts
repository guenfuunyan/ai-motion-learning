import { Code, isCode } from '../api/errors';
import { clearCacheByPrefix, clearCacheMatching, readCache, removeCache, writeCache } from '../cache/cache';
import type { PostSummary } from '../api/types';

const dirtyInteractions = new Map<string, number>();
let interactionRevision = 0;

export function getInteractionRevision(userId: string, postId: string) {
    return dirtyInteractions.get(postKeys(userId, postId).prefix);
}

export function resetInteractionRevisions() {
    dirtyInteractions.clear();
}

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

export function invalidateInteractionCache(userId: string, update: { postId: string; type: 'like' | 'comment' }) {
    const keys = postKeys(userId, update.postId);
    dirtyInteractions.delete(keys.prefix);
    dirtyInteractions.set(keys.prefix, ++interactionRevision);
    if (dirtyInteractions.size > 256) {
        const oldest = dirtyInteractions.keys().next();
        if (!oldest.done) dirtyInteractions.delete(oldest.value);
    }
    removeCache(keys.detail);
    if (update.type === 'comment') removeCache(keys.comments);
}

export function invalidateReconnectCache(userId: string) {
    const postPrefix = `post:${userId}:`;
    clearCacheMatching((key) =>
        (key.startsWith(postPrefix) && (key.endsWith(':detail') || key.endsWith(':comments'))) ||
        key === `posts:list:${userId}` || key === `conversations:${userId}` || key.startsWith(`notifications:${userId}:`),
    );
}

export function cachePostUpdate(userId: string, post: PostSummary) {
    dirtyInteractions.delete(postKeys(userId, post.id).prefix);
    if (post.isBlocked || post.banned) {
        invalidatePosts(userId, post.id);
        return;
    }
    writeCache(postKeys(userId, post.id).detail, post);
    const listKey = `posts:list:${userId}`;
    const cached = readCache<PostSummary[]>(listKey);
    if (cached?.some((item) => item.id === post.id)) {
        const { likeCount, isLiked, commentCount } = post;
        writeCache(listKey, cached.map((item) => item.id === post.id ? { ...item, likeCount, isLiked, commentCount } : item));
    }
}

// [NOI:TRONG-07] Chuẩn hóa bài viết. get_list_posts và search trả `post_id`, `author.username`,
// `video[]`; `created` lúc là giây (get_list_posts), lúc là ISO (search).
import type { PostSummary, Role } from '../api/types';

export interface RawPost {
    post_id?: string;
    id?: string;
    described?: string;
    video?: { url: string; thumb?: string; side?: 'left' | 'right' }[];
    created?: string;
    like?: string;
    comment?: string;
    is_liked?: string;
    is_blocked?: string;
    can_comment?: string;
    can_edit?: string;
    banned?: string;
    exercise_id?: string;
    author?: { id: string; username?: string; name?: string; avatar?: string; role?: Role };
}

export function toIsoDate(value: string | undefined): string {
    if (!value) return '';
    const date = /^\d+(\.\d+)?$/.test(value) ? new Date(Number(value) * 1000) : new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

export function toPostSummary(raw: RawPost): PostSummary {
    return {
        id: raw.post_id ?? raw.id ?? '',
        described: raw.described ?? '',
        videos: (raw.video ?? []).map((v) => ({
            url: v.url,
            // "thumbnail_0.jpg" là giá trị giữ chỗ; cắt ảnh bìa hỏng thì backend trả chính địa chỉ video. Cả hai không phải ảnh
            thumb: v.thumb && v.thumb !== v.url && !/^thumbnail_\d+\.jpg$/.test(v.thumb) ? v.thumb : '',
            side: v.side === 'left' || v.side === 'right' ? v.side : undefined,
        })),
        author: {
            id: raw.author?.id ?? '',
            name: raw.author?.username || raw.author?.name || 'Người dùng',
            avatar: raw.author?.avatar ?? '',
            role: raw.author?.role,
        },
        likeCount: Number(raw.like) || 0,
        commentCount: Number(raw.comment) || 0,
        isLiked: raw.is_liked === '1',
        isBlocked: raw.is_blocked === '1',
        canComment: raw.can_comment !== '0',
        canEdit: raw.can_edit === '1',
        banned: raw.banned === '1',
        exerciseId: raw.exercise_id ?? '',
        created: toIsoDate(raw.created),
    };
}

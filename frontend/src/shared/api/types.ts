export type Role = 'HV' | 'GV';
export type AccountStatus = 'ACTIVE' | 'LOCKED';

export interface UserBrief {
    id: string;
    name: string;
    avatar: string;
    role?: Role;
}

/** Dạng bài viết thống nhất cho toàn FE (backend trả mỗi API một kiểu, xem shared/posts/normalize.ts). */
export interface PostSummary {
    id: string;
    described: string;
    videos: { url: string; thumb: string }[];
    author: UserBrief;
    likeCount: number;
    commentCount: number;
    isLiked: boolean;
    isBlocked: boolean;
    canComment: boolean;
    canEdit: boolean;
    banned: boolean;
    exerciseId: string;
    created: string;
}

export interface Comment {
    id: string;
    text: string;
    created: string;
    poster: UserBrief;
}

export interface Page<T> {
    items: T[];
    hasMore: boolean;
}

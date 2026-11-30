import { apiRequest } from '../../shared/api/http';
import type { Role } from '../../shared/api/types';

export interface Profile {
    id: string;
    username: string;
    avatar: string;
    coverImage: string;
    description: string;
    role: Role;
    /** Có quan hệ GV–HV (đã được duyệt vào lớp). */
    isRelated: boolean;
    /** MÌNH đang chặn người này. Nếu họ chặn mình thì server trả 9994. */
    isBlocked: boolean;
    postCount: number;
    followCount: number;
}

export async function getProfile(userId?: string): Promise<Profile> {
    const d = await apiRequest<Record<string, string>>('get_user_info', { body: { userId } });
    return {
        id: d.id,
        username: d.username,
        avatar: d.avatar,
        coverImage: d.coverImage,
        description: d.description,
        role: d.role as Role,
        isRelated: d.isRelated === '1',
        isBlocked: d.isBlocked === '1',
        postCount: Number(d.listing) || 0,
        followCount: Number(d.followed) || 0,
    };
}

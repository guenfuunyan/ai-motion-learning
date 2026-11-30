// [NOI:BE-01] Backend chưa có API/role Admin riêng. Dùng các route đang có (xem NOI-CODE.md mục "Cảnh báo bảo mật").
import { PAGE_SIZE } from '../../config';
import { apiRequest, orIfNoData } from '../../shared/api/http';
import type { AccountStatus, Page, Role } from '../../shared/api/types';

export interface AdminAccount {
    id: string;
    phonenumber: string;
    username: string;
    avatar: string;
    role: Role;
    status: AccountStatus;
    online: boolean;
    createdAt: string;
}

export interface AdminReport {
    id: string;
    subject: string;
    details: string;
    created: string;
    reporter: { id: string; username: string | null };
    post: { id: string; content: string };
}

/**
 * GET /users trả cả password và token của mọi người. Chỉ lấy đúng các field cần hiển thị,
 * không giữ, không cache, không log phần còn lại.
 */
export function toAdminAccount(raw: Record<string, unknown>): AdminAccount {
    return {
        id: String(raw.id),
        phonenumber: String(raw.phonenumber ?? ''),
        username: String(raw.username ?? ''),
        avatar: String(raw.avatar ?? ''),
        role: raw.role as Role,
        status: raw.status as AccountStatus,
        online: !!raw.online,
        createdAt: String(raw.createdAt ?? ''),
    };
}

export async function listAccounts(): Promise<AdminAccount[]> {
    const data = await apiRequest<Record<string, unknown>[]>('users', { method: 'GET', auth: false });
    return data.map(toAdminAccount);
}

export async function setAccountStatus(userId: string, status: AccountStatus): Promise<void> {
    // Không gửi token: DTO của route này không có field token và server từ chối field thừa.
    await apiRequest(`users/${encodeURIComponent(userId)}`, { method: 'PATCH', auth: false, body: { status } });
}

/** Riêng API này `index` là VỊ TRÍ bắt đầu (offset), không phải số trang. Chỉ GV gọi được. */
export async function listReports(page: number): Promise<Page<AdminReport>> {
    const items = await orIfNoData(
        apiRequest<AdminReport[]>('get_list_reports', {
            body: { index: String(page * PAGE_SIZE), count: String(PAGE_SIZE) },
        }),
        [],
    );
    return { items, hasMore: items.length >= PAGE_SIZE };
}

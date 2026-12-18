// [NOI:BE-01] Backend chưa có role Admin riêng: dùng các route `/users*` (chỉ GV; HV nhận 1009).
// FE gửi token qua header `Authorization: Bearer`. FE đã nối sẵn; cần backend bản có guard
// (đang chờ BE Lead xác nhận), chưa chạy với backend thật. Xem NOI-CODE.md mục 9.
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
 * Backend bản mới không trả password/token trong GET /users, nhưng bản cũ có trả. Chỉ lấy đúng các
 * field cần hiển thị, không giữ, không cache, không log phần còn lại.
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
    const data = await apiRequest<Record<string, unknown>[]>('users', { method: 'GET', auth: 'header' });
    return data.map(toAdminAccount);
}

export async function setAccountStatus(userId: string, status: AccountStatus): Promise<void> {
    // Token đi bằng header, KHÔNG vào body: DTO của route này không có field token, server từ chối field thừa (1004).
    await apiRequest(`users/${encodeURIComponent(userId)}`, { method: 'PATCH', auth: 'header', body: { status } });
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

// [NOI:CONG-01] Client HTTP chung. Mọi module gọi API qua apiRequest() để dùng chung token, lỗi, offline.
//
// LƯU Ý backend: ValidationPipe bật forbidNonWhitelisted -> gửi THỪA bất kỳ field nào là lỗi 1004.
// Lỗi có thể đi kèm HTTP 200/400/401/500, nên luôn đọc `code` trong body.
import { API_URL } from '../../config';
import { clearSession, getSession } from '../session/session';
import { ApiError, Code } from './errors';

export interface RequestOptions {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: Record<string, unknown>;
    /** Gửi multipart/form-data (upload file). */
    multipart?: boolean;
    /** Tự gắn token vào body. Mặc định true với POST. */
    auth?: boolean;
    /** Dùng token khác token của session (lúc vừa xác minh, chưa có session). */
    token?: string;
    timeoutMs?: number;
}

function toFormData(fields: Record<string, unknown>) {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) {
        if (value instanceof Blob) form.append(key, value);
        else form.append(key, String(value));
    }
    return form;
}

export async function apiRequest<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
    const { method = 'POST', body, multipart = false, timeoutMs = multipart ? 180_000 : 15_000 } = options;
    const auth = options.auth ?? method === 'POST';

    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new ApiError(Code.OFFLINE);

    const token = options.token ?? (auth ? getSession()?.token : undefined);
    if (auth && !token) throw new ApiError(Code.TOKEN_INVALID);

    const fields = Object.fromEntries(
        Object.entries({ ...(auth ? { token } : {}), ...body }).filter(([, v]) => v !== undefined && v !== null),
    );
    const init: RequestInit = { method };
    if (method === 'POST' || method === 'PATCH') {
        if (multipart) init.body = toFormData(fields);
        else {
            init.headers = { 'Content-Type': 'application/json' };
            init.body = JSON.stringify(fields);
        }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let status: number;
    let text: string;
    try {
        const response = await fetch(`${API_URL}/${path}`, { ...init, signal: controller.signal });
        status = response.status;
        text = await response.text();
    } catch {
        throw new ApiError(controller.signal.aborted ? Code.TIMEOUT : Code.NETWORK);
    } finally {
        clearTimeout(timer);
    }

    let json: { code?: unknown; message?: unknown; data?: unknown } | null = null;
    try {
        json = JSON.parse(text);
    } catch {
        // xử lý bên dưới
    }
    if (!json || typeof json.code !== 'string') {
        throw new ApiError(status >= 500 ? Code.SERVER : Code.BAD_RESPONSE);
    }

    if (json.code !== Code.OK) {
        // Chỉ đá phiên khi token bị từ chối đúng là token đang dùng (bỏ qua request cũ trả về muộn).
        if (token && token === getSession()?.token) {
            if (json.code === Code.TOKEN_INVALID) clearSession('expired');
            if (json.code === Code.LOCKED) clearSession('locked');
        }
        throw new ApiError(json.code, typeof json.message === 'string' ? json.message : '');
    }
    return json.data as T;
}

/** Backend trả 9994 khi danh sách rỗng; với FE đó không phải lỗi. */
export async function orIfNoData<T>(request: Promise<T>, empty: T): Promise<T> {
    try {
        return await request;
    } catch (error) {
        if (error instanceof ApiError && error.code === Code.NO_DATA) return empty;
        throw error;
    }
}

// [NOI:CONG-01] Client HTTP chung. Mọi module gọi API qua apiRequest() để dùng chung token, lỗi, offline.
//
// LƯU Ý backend: ValidationPipe bật forbidNonWhitelisted -> gửi THỪA bất kỳ field nào là lỗi 1004.
// Lỗi có thể đi kèm HTTP 200/400/401/500, nên luôn đọc `code` trong body.
import { API_URL } from '../../config';
import { clearSession, getSession, getSessionRevision } from '../session/session';
import { ApiError, Code } from './errors';

export interface RequestOptions {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: Record<string, unknown>;
    /** Gửi multipart/form-data (upload file). */
    multipart?: boolean;
    /** Phần trăm dữ liệu đã gửi, chỉ áp dụng khi gửi FormData. */
    onUploadProgress?: (percent: number) => void;
    /**
     * true: gắn token vào body (mặc định với POST). false: không gửi token.
     * 'header': gửi `Authorization: Bearer <token>`, không đặt token vào body (route GET/PATCH/DELETE hoặc DTO không nhận field `token`).
     */
    auth?: boolean | 'header';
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

function sendUpload(
    url: string,
    method: string,
    body: FormData,
    timeoutMs: number,
    onProgress: (percent: number) => void,
    headers: Record<string, string> = {},
) {
    return new Promise<{ status: number; text: string }>((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.upload.onprogress = (event) => {
            if (event.lengthComputable && event.total > 0) {
                onProgress(Math.min(100, Math.floor(event.loaded / event.total * 100)));
            }
        };
        request.upload.onload = () => onProgress(100);
        request.onload = () => resolve({ status: request.status, text: request.responseText });
        request.onerror = request.onabort = () => reject(new ApiError(Code.NETWORK));
        request.ontimeout = () => reject(new ApiError(Code.TIMEOUT));

        try {
            request.open(method, url);
            for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value);
            request.timeout = timeoutMs;
            request.send(body);
        } catch {
            reject(new ApiError(Code.NETWORK));
        }
    });
}

async function sendRequest(url: string, init: RequestInit, timeoutMs: number) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(url, { ...init, signal: controller.signal });
        return { status: response.status, text: await response.text() };
    } catch {
        throw new ApiError(controller.signal.aborted ? Code.TIMEOUT : Code.NETWORK);
    } finally {
        clearTimeout(timer);
    }
}

export async function apiRequest<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
    const { method = 'POST', body, multipart = false, onUploadProgress, timeoutMs = multipart ? 180_000 : 15_000 } = options;
    const mode = options.auth ?? method === 'POST';
    const auth = mode !== false;
    const viaHeader = mode === 'header';

    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new ApiError(Code.OFFLINE);

    const token = options.token ?? (auth ? getSession()?.token : undefined);
    const sessionRevision = getSessionRevision();
    if (auth && !token) throw new ApiError(Code.TOKEN_INVALID);

    const fields = Object.fromEntries(
        Object.entries({ ...(auth && !viaHeader ? { token } : {}), ...body }).filter(([, v]) => v !== undefined && v !== null),
    );
    const init: RequestInit = { method };
    // Header chỉ nằm trong init của fetch/XHR: không log, không đưa vào lỗi hay cache key.
    const headers: Record<string, string> = viaHeader ? { Authorization: `Bearer ${token}` } : {};
    if (method === 'POST' || method === 'PATCH') {
        if (multipart) init.body = toFormData(fields);
        else {
            headers['Content-Type'] = 'application/json';
            init.body = JSON.stringify(fields);
        }
    }
    if (Object.keys(headers).length > 0) init.headers = headers;

    const url = `${API_URL}/${path}`;
    const { status, text } = onUploadProgress && init.body instanceof FormData
        ? await sendUpload(url, method, init.body, timeoutMs, onUploadProgress, headers)
        : await sendRequest(url, init, timeoutMs);

    if (multipart && status === 413) throw new ApiError(Code.UPLOAD_TOO_LARGE);
    if (multipart && status === 415) throw new ApiError(Code.UNSUPPORTED_MEDIA);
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
        if (token && token === getSession()?.token && sessionRevision === getSessionRevision()) {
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

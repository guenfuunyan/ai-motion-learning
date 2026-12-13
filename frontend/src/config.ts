export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000/it4788').replace(/\/+$/, '');

export const ADMIN_PHONES: string[] = (import.meta.env.VITE_ADMIN_PHONES ?? '')
    .split(',')
    .map((s: string) => s.trim())
    .filter(Boolean);

export const PAGE_SIZE = 20;

/** Tài khoản "Hệ thống" đăng comment điểm. Comment của nó thuộc phần chấm điểm, không phải bình luận. */
export const SYSTEM_BOT_ID = '00000000-0000-0000-0000-000000000001';

export const SOCKET_URL = (
    import.meta.env.VITE_SOCKET_URL ??
    new URL(API_URL, window.location.origin).origin
).replace(/\/+$/, '');
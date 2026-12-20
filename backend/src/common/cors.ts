const DEFAULT_CORS_ORIGINS = 'http://localhost:5173,http://localhost:3000';

/** Origin trình duyệt được phép gọi API: biến môi trường CORS_ORIGINS, cách nhau bằng dấu phẩy. */
export function allowedCorsOrigins(): string[] {
    return (process.env.CORS_ORIGINS || DEFAULT_CORS_ORIGINS)
        .split(',')
        .map((origin) => origin.trim().replace(/\/+$/, ''))
        .filter(Boolean);
}

/**
 * Dùng cho `enableCors` và Socket.IO. Đọc biến môi trường ở mỗi request nên không phụ thuộc
 * lúc .env được nạp. Request không có header Origin (app mobile, curl, PC chấm điểm) vẫn qua.
 */
export function corsOrigin(
    origin: string | undefined,
    callback: (error: Error | null, allow?: boolean) => void,
): void {
    const allowed = allowedCorsOrigins();
    callback(null, !origin || allowed.includes('*') || allowed.includes(origin));
}

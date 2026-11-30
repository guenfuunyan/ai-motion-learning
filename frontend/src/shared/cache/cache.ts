// [NOI:NHAN-02] Cache tối thiểu (localStorage). Thay bằng cache chung của Nhân nhưng giữ 3 hàm này.
// Key theo docx: profile:{userId}, courses:{userId}, ...
const PREFIX = 'aml.cache.';

export function readCache<T>(key: string): T | undefined {
    try {
        const raw = localStorage.getItem(PREFIX + key);
        return raw ? (JSON.parse(raw) as T) : undefined;
    } catch {
        return undefined;
    }
}

export function writeCache(key: string, value: unknown) {
    try {
        localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
        // Hết dung lượng: bỏ qua, cache chỉ để hiển thị nhanh.
    }
}

/** Gọi khi đăng xuất để không lộ dữ liệu của tài khoản trước. */
export function clearCache() {
    Object.keys(localStorage)
        .filter((k) => k.startsWith(PREFIX))
        .forEach((k) => localStorage.removeItem(k));
}

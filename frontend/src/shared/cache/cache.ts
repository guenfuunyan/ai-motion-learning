// [NOI:NHAN-02] Cache dùng chung (localStorage). Giữ 3 hàm readCache, writeCache, clearCache;
// đăng xuất hoặc đổi tài khoản tự xóa qua clearSession / setSession.
// Key đang dùng: profile:{userId}, courses:{userId}, courses:all:{userId}, reported:{userId}:{postId},
// posts:list:{userId}, conversations:{userId}, notifications:{userId}, push_settings:{userId}, blocks:{userId}.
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

export function removeCache(key: string) {
    try {
        localStorage.removeItem(PREFIX + key);
    } catch {
        // bỏ qua
    }
}

export function clearCacheByPrefix(prefix: string) {
    try {
        Object.keys(localStorage)
            .filter((k) => k.startsWith(PREFIX + prefix))
            .forEach((k) => localStorage.removeItem(k));
    } catch {
        // bỏ qua
    }
}

export function clearCacheMatching(matches: (key: string) => boolean) {
    try {
        Object.keys(localStorage)
            .filter((key) => key.startsWith(PREFIX) && matches(key.slice(PREFIX.length)))
            .forEach((key) => localStorage.removeItem(key));
    } catch {
        // bỏ qua cache không khả dụng
    }
}

/** Gọi khi đăng xuất để không lộ dữ liệu của tài khoản trước. */
export function clearCache() {
    try {
        Object.keys(localStorage)
            .filter((k) => k.startsWith(PREFIX))
            .forEach((k) => localStorage.removeItem(k));
    } catch {
        // bỏ qua
    }
}

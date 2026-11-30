// Backend bắt buộc `uuid` khi signup và `devtoken` khi login, `device_master` khi đăng bài.
const KEY = 'aml.device';

export function getDeviceId(): string {
    let id = localStorage.getItem(KEY);
    if (!id) {
        // crypto.randomUUID không có khi mở qua http:// trong mạng LAN (test trên điện thoại).
        id = globalThis.crypto?.randomUUID?.() ?? `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
        localStorage.setItem(KEY, id);
    }
    return id;
}

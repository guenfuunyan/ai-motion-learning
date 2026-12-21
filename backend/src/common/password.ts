import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';

const PREFIX = 'scrypt$';

/** Băm mật khẩu bằng scrypt có salt riêng (thư viện chuẩn của Node, không thêm dependency). */
export function hashPassword(plain: string): string {
    const salt = randomBytes(16);
    return `${PREFIX}${salt.toString('hex')}$${scryptSync(plain, salt, 32).toString('hex')}`;
}

/** Mật khẩu cũ còn lưu rõ trong DB: chưa có tiền tố scrypt. */
export function isLegacyPassword(stored: string): boolean {
    return !stored.startsWith(PREFIX);
}

export function verifyPassword(plain: string, stored: string): boolean {
    if (isLegacyPassword(stored)) {
        return stored === plain; // shortcut: so rõ cho tài khoản cũ, được băm lại ở lần đăng nhập đúng kế tiếp
    }
    const [, saltHex, keyHex] = stored.split('$');
    if (!saltHex || !keyHex) {
        return false;
    }
    const expected = Buffer.from(keyHex, 'hex');
    const actual = scryptSync(plain, Buffer.from(saltHex, 'hex'), expected.length);
    return timingSafeEqual(actual, expected);
}

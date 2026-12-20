import { hashPassword, isLegacyPassword, verifyPassword } from '../../src/common/password.ts';

describe('password', () => {
    it('băm có salt riêng và kiểm lại đúng, sai mật khẩu bị từ chối', () => {
        const a = hashPassword('Demo123456');
        const b = hashPassword('Demo123456');
        expect(a).not.toContain('Demo123456');
        expect(a).not.toEqual(b);
        expect(isLegacyPassword(a)).toBe(false);
        expect(verifyPassword('Demo123456', a)).toBe(true);
        expect(verifyPassword('demo123456', a)).toBe(false);
    });

    it('mật khẩu cũ lưu rõ vẫn đăng nhập được và được nhận ra để băm lại', () => {
        expect(isLegacyPassword('Demo123456')).toBe(true);
        expect(verifyPassword('Demo123456', 'Demo123456')).toBe(true);
        expect(verifyPassword('khac', 'Demo123456')).toBe(false);
    });

    it('chuỗi băm hỏng không làm sập mà chỉ từ chối', () => {
        expect(verifyPassword('x', 'scrypt$')).toBe(false);
        expect(verifyPassword('x', 'scrypt$abcd')).toBe(false);
    });
});

import { allowedCorsOrigins, corsOrigin } from '../../src/common/cors.ts';

describe('CORS origins (BUG-10)', () => {
    const saved = process.env.CORS_ORIGINS;
    afterEach(() => {
        if (saved === undefined) {
            delete process.env.CORS_ORIGINS;
        } else {
            process.env.CORS_ORIGINS = saved;
        }
    });

    const check = (origin: string | undefined): boolean | undefined => {
        let allowed: boolean | undefined;
        corsOrigin(origin, (_error, allow) => {
            allowed = allow;
        });
        return allowed;
    };

    it('mặc định chỉ cho localhost:5173 và localhost:3000', () => {
        delete process.env.CORS_ORIGINS;
        expect(allowedCorsOrigins()).toEqual(['http://localhost:5173', 'http://localhost:3000']);
        expect(check('http://localhost:5173')).toBe(true);
        expect(check('http://localhost:3000')).toBe(true);
        expect(check('https://evil.example')).toBe(false);
        expect(check('http://localhost:5174')).toBe(false);
    });

    it('đọc danh sách từ CORS_ORIGINS, bỏ khoảng trắng và dấu / cuối', () => {
        process.env.CORS_ORIGINS = ' https://app.example.com/ , http://192.168.1.5:5173 ,';
        expect(allowedCorsOrigins()).toEqual([
            'https://app.example.com',
            'http://192.168.1.5:5173',
        ]);
        expect(check('https://app.example.com')).toBe(true);
        expect(check('http://192.168.1.5:5173')).toBe(true);
        expect(check('http://localhost:5173')).toBe(false);
    });

    it('CORS_ORIGINS rỗng thì dùng mặc định', () => {
        process.env.CORS_ORIGINS = '';
        expect(check('http://localhost:5173')).toBe(true);
        expect(check('https://evil.example')).toBe(false);
    });

    it('request không có Origin (app mobile, curl, PC chấm điểm) vẫn qua', () => {
        delete process.env.CORS_ORIGINS;
        expect(check(undefined)).toBe(true);
    });

    it('CORS_ORIGINS=* mở cho mọi origin (chủ động bật)', () => {
        process.env.CORS_ORIGINS = '*';
        expect(check('https://anything.example')).toBe(true);
    });
});

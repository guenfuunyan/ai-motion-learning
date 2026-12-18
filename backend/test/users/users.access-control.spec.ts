import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { UsersController } from '../../src/users/users.controller.ts';
import { UsersService } from '../../src/users/users.service.ts';
import { PrismaService } from '../../src/prisma/prisma.service.ts';
import { SearchService } from '../../src/search/search.service.ts';
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter.ts';
import { TokenGuard } from '../../src/common/guards/token.guard.ts';
import { isAdminPhone } from '../../src/common/guards/admin.guard.ts';
import { SYSTEM_BOT_USER_ID } from '../../src/common/constants/system-bot.ts';

// Giá trị giả dùng riêng cho test, không phải credential thật.
const SECRET_PASSWORD = 'fixture-password-hash';
const VICTIM_TOKEN = 'fixture-victim-token';

const makeUser = (
    id: string,
    token: string | null,
    role: 'GV' | 'HV',
    phonenumber: string,
    status = 'ACTIVE',
) => ({
    id,
    phonenumber,
    password: SECRET_PASSWORD,
    username: `user-${id.slice(0, 4)}`,
    avatar: null,
    coverImage: null,
    description: null,
    role,
    token,
    height: null,
    status,
    online: false,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
});

// GV tu dang ky (signup cho chon role) KHONG phai admin.
const TEACHER = makeUser('11111111-1111-4111-8111-111111111111', 'gv-token', 'GV', '0911111111');
const STUDENT = makeUser('22222222-2222-4222-8222-222222222222', 'hv-token', 'HV', '0922222222');
const LOCKED_ADMIN = makeUser(
    '33333333-3333-4333-8333-333333333333',
    'locked-admin-token',
    'GV',
    '0933333333',
    'LOCKED',
);
const VICTIM = makeUser('44444444-4444-4444-8444-444444444444', VICTIM_TOKEN, 'HV', '0944444444');
const SYSTEM_BOT = makeUser(SYSTEM_BOT_USER_ID, 'bot-token', 'GV', '0955555555');
const ADMIN = makeUser('66666666-6666-4666-8666-666666666666', 'admin-token', 'GV', '0966666666');
const ALL_USERS = [TEACHER, STUDENT, LOCKED_ADMIN, VICTIM, SYSTEM_BOT, ADMIN];

// Allowlist co khoang trang va phan tu rong de kiem tra viec trim/bo qua.
const ADMIN_PHONES = ` , ${ADMIN.phonenumber} ,, ${LOCKED_ADMIN.phonenumber},${SYSTEM_BOT.phonenumber} `;

describe('UsersController access control (/users)', () => {
    let app: INestApplication;
    let consoleError: jest.SpyInstance;
    let adminPhones: string | undefined;
    const prisma = {
        user: {
            findFirst: jest.fn(),
            findMany: jest.fn(),
            findUnique: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn(),
        },
    };
    const search = {
        indexUser: jest.fn(),
        updateUser: jest.fn(),
        removeUser: jest.fn(),
    };
    const config = {
        get: jest.fn((key: string) => (key === 'ADMIN_PHONES' ? adminPhones : undefined)),
    };

    const resetMocks = () => {
        adminPhones = ADMIN_PHONES;
        Object.values(prisma.user).forEach((fn) => fn.mockReset());
        Object.values(search).forEach((fn) => fn.mockReset());
        prisma.user.findFirst.mockImplementation(({ where }: { where: { token: string } }) =>
            Promise.resolve(ALL_USERS.find((u) => u.token === where.token) ?? null),
        );
        prisma.user.findUnique.mockImplementation(
            ({ where }: { where: { id?: string; phonenumber?: string } }) =>
                Promise.resolve(
                    ALL_USERS.find(
                        (u) => u.id === where.id || u.phonenumber === where.phonenumber,
                    ) ?? null,
                ),
        );
        prisma.user.findMany.mockResolvedValue(ALL_USERS);
        prisma.user.create.mockImplementation(({ data }: { data: object }) =>
            Promise.resolve({
                ...makeUser(
                    '55555555-5555-4555-8555-555555555555',
                    'new-token',
                    'GV',
                    '0999999999',
                ),
                ...data,
            }),
        );
        prisma.user.update.mockImplementation(
            ({ where, data }: { where: { id: string }; data: object }) =>
                Promise.resolve({ ...ALL_USERS.find((u) => u.id === where.id), ...data }),
        );
        prisma.user.delete.mockResolvedValue(VICTIM);
    };

    const expectNoUserDataAccess = () => {
        expect(prisma.user.findMany).not.toHaveBeenCalled();
        expect(prisma.user.create).not.toHaveBeenCalled();
        expect(prisma.user.update).not.toHaveBeenCalled();
        expect(prisma.user.delete).not.toHaveBeenCalled();
    };

    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({
            controllers: [UsersController],
            providers: [
                UsersService,
                { provide: PrismaService, useValue: prisma },
                { provide: SearchService, useValue: search },
                { provide: ConfigService, useValue: config },
            ],
        }).compile();

        app = moduleRef.createNestApplication();
        // Giống backend/src/main.ts.
        app.useGlobalPipes(
            new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
        );
        app.useGlobalFilters(new HttpExceptionFilter());
        await app.init();
    });

    afterAll(async () => {
        await app.close();
    });

    beforeEach(() => {
        resetMocks();
        consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        consoleError.mockRestore();
    });

    type Route = {
        name: string;
        send: (token?: string) => request.Test;
    };

    const withBearer = (req: request.Test, token?: string) =>
        token === undefined ? req : req.set('Authorization', `Bearer ${token}`);

    const routes: Route[] = [
        {
            name: 'POST /users',
            send: (token) =>
                withBearer(request(app.getHttpServer()).post('/users'), token).send({
                    phonenumber: '0977777777',
                    password: 'abcdef',
                    role: 'GV',
                }),
        },
        {
            name: 'GET /users',
            send: (token) => withBearer(request(app.getHttpServer()).get('/users'), token),
        },
        {
            name: 'GET /users/:id',
            send: (token) =>
                withBearer(request(app.getHttpServer()).get(`/users/${VICTIM.id}`), token),
        },
        {
            name: 'PATCH /users/:id',
            send: (token) =>
                withBearer(request(app.getHttpServer()).patch(`/users/${VICTIM.id}`), token).send({
                    status: 'LOCKED',
                }),
        },
        {
            name: 'DELETE /users/:id',
            send: (token) =>
                withBearer(request(app.getHttpServer()).delete(`/users/${VICTIM.id}`), token),
        },
    ];

    describe.each(routes)('$name', ({ send }) => {
        it('khong co token -> 401 ma 9998, khong cham du lieu user', async () => {
            const res = await send();
            expect(res.status).toBe(401);
            expect(res.body.code).toBe('9998');
            expectNoUserDataAccess();
        });

        it('token sai -> 401 ma 9998', async () => {
            const res = await send('khong-ton-tai');
            expect(res.status).toBe(401);
            expect(res.body.code).toBe('9998');
            expectNoUserDataAccess();
        });

        it('token cua SystemBot (ke ca khi phone nam trong ADMIN_PHONES) -> 401 ma 9998', async () => {
            const res = await send(SYSTEM_BOT.token as string);
            expect(res.status).toBe(401);
            expect(res.body.code).toBe('9998');
            expectNoUserDataAccess();
        });

        it('admin bi LOCKED -> 401 ma 9991', async () => {
            const res = await send(LOCKED_ADMIN.token as string);
            expect(res.status).toBe(401);
            expect(res.body.code).toBe('9991');
            expectNoUserDataAccess();
        });

        it('HV khong thuoc ADMIN_PHONES -> ma 1009, khong cham du lieu user', async () => {
            const res = await send(STUDENT.token as string);
            expect(res.body.code).toBe('1009');
            expect(res.body.data).toBeUndefined();
            expectNoUserDataAccess();
        });

        it('GV khong thuoc ADMIN_PHONES (GV tu dang ky) -> ma 1009, khong cham du lieu user', async () => {
            const res = await send(TEACHER.token as string);
            expect(res.body.code).toBe('1009');
            expect(res.body.data).toBeUndefined();
            expectNoUserDataAccess();
        });

        it.each([undefined, '', '   ', ' , ,, '])(
            'ADMIN_PHONES=%p (thieu/rong) -> fail-closed, ke ca admin cung bi 1009',
            async (value) => {
                adminPhones = value;
                const res = await send(ADMIN.token as string);
                expect(res.body.code).toBe('1009');
                expectNoUserDataAccess();
            },
        );

        it('admin trong ADMIN_PHONES (Bearer) -> thanh cong ma 1000, response khong chua password/token', async () => {
            const res = await send(ADMIN.token as string);
            expect(res.status).toBeLessThan(300);
            expect(res.body.code).toBe('1000');
            const raw = JSON.stringify(res.body);
            expect(raw).not.toContain(SECRET_PASSWORD);
            expect(raw).not.toContain(VICTIM_TOKEN);
            expect(raw).not.toContain(ADMIN.token as string);
            expect(raw).not.toContain('"password"');
            expect(raw).not.toContain('"token"');
        });
    });

    describe('hop dong du lieu admin', () => {
        const asAdmin = (req: request.Test) => req.set('Authorization', `Bearer ${ADMIN.token}`);

        it('GET /users tra mang co cac field FE dung, khong co password/token, select khong doc credential', async () => {
            const res = await asAdmin(request(app.getHttpServer()).get('/users'));

            expect(Array.isArray(res.body.data)).toBe(true);
            expect(res.body.data).toHaveLength(ALL_USERS.length);
            for (const item of res.body.data) {
                expect(item).toEqual(
                    expect.objectContaining({
                        id: expect.any(String),
                        phonenumber: expect.any(String),
                        role: expect.any(String),
                        status: expect.any(String),
                        online: expect.any(Boolean),
                        createdAt: expect.any(String),
                    }),
                );
                expect(item).not.toHaveProperty('password');
                expect(item).not.toHaveProperty('token');
            }
            const args = prisma.user.findMany.mock.calls[0][0] as {
                select: Record<string, boolean>;
            };
            expect(args.select.password).toBeUndefined();
            expect(args.select.token).toBeUndefined();
        });

        it('PATCH /users/:id {status} cap nhat trang thai, response khong lo credential', async () => {
            const res = await asAdmin(
                request(app.getHttpServer()).patch(`/users/${VICTIM.id}`),
            ).send({ status: 'LOCKED' });

            expect(res.body.code).toBe('1000');
            expect(res.body.data.status).toBe('LOCKED');
            expect(prisma.user.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: VICTIM.id },
                    data: expect.objectContaining({ status: 'LOCKED' }),
                }),
            );
            expect(res.body.data).not.toHaveProperty('password');
            expect(res.body.data).not.toHaveProperty('token');
        });

        it('DELETE /users/:id xoa user khi la admin', async () => {
            const res = await asAdmin(request(app.getHttpServer()).delete(`/users/${VICTIM.id}`));

            expect(res.status).toBe(200);
            expect(res.body.code).toBe('1000');
            expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: VICTIM.id } });
        });

        it('POST /users khong token KHONG tao duoc user (leo thang quyen)', async () => {
            const res = await request(app.getHttpServer()).post('/users').send({
                phonenumber: '0988888888',
                password: 'abcdef',
                role: 'GV',
            });
            expect(res.status).toBe(401);
            expect(prisma.user.create).not.toHaveBeenCalled();
        });

        it('GV tu dang ky khong xoa/khoa/doi role duoc ai, ke ca chinh minh', async () => {
            const asTeacher = (req: request.Test) =>
                req.set('Authorization', `Bearer ${TEACHER.token}`);
            const patch = await asTeacher(
                request(app.getHttpServer()).patch(`/users/${TEACHER.id}`),
            ).send({ role: 'GV', status: 'ACTIVE' });
            const del = await asTeacher(request(app.getHttpServer()).delete(`/users/${VICTIM.id}`));
            expect(patch.body.code).toBe('1009');
            expect(del.body.code).toBe('1009');
            expectNoUserDataAccess();
        });
    });
});

describe('isAdminPhone', () => {
    it.each([
        ['0911111111', '0911111111', true],
        ['0911111111', ' 0922222222 , 0911111111 ', true],
        ['0911111111', '0922222222', false],
        ['0911111111', '', false],
        ['0911111111', ' , ,', false],
        ['0911111111', undefined, false],
        ['0911111111', null, false],
        ['0911111111', 123, false],
        ['', '0911111111', false],
        [undefined, '0911111111', false],
        // khop chinh xac, khong khop mot phan
        ['0911111111', '09111111119', false],
        ['911111111', '0911111111', false],
    ])('isAdminPhone(%p, %p) -> %p', (phone, list, expected) => {
        expect(isAdminPhone(phone, list)).toBe(expected);
    });
});

describe('TokenGuard - nguon token', () => {
    const prisma = { user: { findFirst: jest.fn() } };
    const guard = new TokenGuard(prisma as unknown as PrismaService);

    const contextOf = (req: object) =>
        ({ switchToHttp: () => ({ getRequest: () => req }) }) as unknown as Parameters<
            TokenGuard['canActivate']
        >[0];

    const expectRejected = async (req: object, code: string) => {
        await expect(guard.canActivate(contextOf(req))).rejects.toMatchObject({
            response: expect.objectContaining({ code }),
        });
    };

    beforeEach(() => {
        prisma.user.findFirst.mockReset();
        prisma.user.findFirst.mockImplementation(({ where }: { where: { token: string } }) =>
            Promise.resolve(ALL_USERS.find((u) => u.token === where.token) ?? null),
        );
    });

    it('body.token van hoat dong nhu cu', async () => {
        const req: { body: object; user?: { id: string } } = { body: { token: 'gv-token' } };
        await expect(guard.canActivate(contextOf(req))).resolves.toBe(true);
        expect(req.user?.id).toBe(TEACHER.id);
    });

    it('header Bearer duoc dung khi body khong co token', async () => {
        const req: { headers: object; user?: { id: string } } = {
            headers: { authorization: 'Bearer gv-token' },
        };
        await expect(guard.canActivate(contextOf(req))).resolves.toBe(true);
        expect(req.user?.id).toBe(TEACHER.id);
    });

    it('body.token hop le duoc uu tien hon header', async () => {
        const req: { body: object; headers: object; user?: { id: string } } = {
            body: { token: 'hv-token' },
            headers: { authorization: 'Bearer gv-token' },
        };
        await guard.canActivate(contextOf(req));
        expect(req.user?.id).toBe(STUDENT.id);
    });

    it('body.token rong/khong phai string -> fallback sang header Bearer', async () => {
        for (const bodyToken of ['', '   ', 123, null, { $ne: 'x' }]) {
            const req: { body: object; headers: object; user?: { id: string } } = {
                body: { token: bodyToken },
                headers: { authorization: 'bearer gv-token' },
            };
            await expect(guard.canActivate(contextOf(req))).resolves.toBe(true);
            expect(req.user?.id).toBe(TEACHER.id);
        }
    });

    it('thieu token hoac header sai dinh dang -> 9998', async () => {
        await expectRejected({}, '9998');
        await expectRejected({ body: {} }, '9998');
        await expectRejected({ body: { token: '' }, headers: {} }, '9998');
        await expectRejected({ headers: { authorization: 'Bearer' } }, '9998');
        await expectRejected({ headers: { authorization: 'Bearer ' } }, '9998');
        await expectRejected({ headers: { authorization: 'Basic gv-token' } }, '9998');
        await expectRejected({ headers: { authorization: 'gv-token' } }, '9998');
        await expectRejected({ headers: { authorization: 'Bearer gv-token extra' } }, '9998');
        expect(prisma.user.findFirst).not.toHaveBeenCalled();
    });

    it('token sai (body hoac Bearer) -> 9998; LOCKED -> 9991', async () => {
        await expectRejected({ body: { token: 'sai' } }, '9998');
        await expectRejected({ headers: { authorization: 'Bearer sai' } }, '9998');
        await expectRejected({ body: { token: 'locked-admin-token' } }, '9991');
        await expectRejected({ headers: { authorization: 'Bearer locked-admin-token' } }, '9991');
    });
});

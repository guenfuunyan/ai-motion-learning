import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import request from 'supertest';
import { PostsController } from '../../src/posts/posts.controller.ts';
import { PostsService } from '../../src/posts/posts.service.ts';
import { SearchHistoryService } from '../../src/posts/search-history.service.ts';
import { MediaService } from '../../src/posts/media.service';
import { EventsGateway } from '../../src/events/events.gateway.ts';
import { PrismaService } from '../../src/prisma/prisma.service.ts';
import { SearchService } from '../../src/search/search.service.ts';
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter.ts';

const makeUser = (
    id: string,
    token: string,
    role: 'GV' | 'HV',
    phonenumber: string,
    status = 'ACTIVE',
) => ({
    id,
    phonenumber,
    password: 'fixture-password',
    username: `user-${id.slice(0, 4)}`,
    avatar: null,
    role,
    token,
    status,
});

const OWNER = makeUser('11111111-1111-4111-8111-111111111111', 'owner-token', 'HV', '0911111111');
const OTHER_STUDENT = makeUser(
    '22222222-2222-4222-8222-222222222222',
    'other-token',
    'HV',
    '0922222222',
);
// GV tu dang ky khong phai admin (signup cho chon role).
const OTHER_TEACHER = makeUser(
    '33333333-3333-4333-8333-333333333333',
    'teacher-token',
    'GV',
    '0933333333',
);
const ADMIN = makeUser('55555555-5555-4555-8555-555555555555', 'admin-token', 'GV', '0955555555');
const LOCKED_OWNER = makeUser(
    '44444444-4444-4444-8444-444444444444',
    'locked-token',
    'HV',
    '0944444444',
    'LOCKED',
);
const USERS = [OWNER, OTHER_STUDENT, OTHER_TEACHER, ADMIN, LOCKED_OWNER];

const ADMIN_PHONES = ` , ${ADMIN.phonenumber} ,`;
const POST_ID = '99999999-9999-4999-8999-999999999999';
const MISSING_POST_ID = '88888888-8888-4888-8888-888888888888';
const POST = { id: POST_ID, ownerId: OWNER.id, content: 'bai cua owner', isLocked: false };

const prismaError = (code: string) =>
    new Prisma.PrismaClientKnownRequestError('fixture', { code, clientVersion: 'test' });

describe('DELETE /delete_post/:id', () => {
    let app: INestApplication;
    let consoleError: jest.SpyInstance;
    let adminPhones: string | undefined;
    const prisma = {
        user: { findFirst: jest.fn() },
        post: { findUnique: jest.fn(), delete: jest.fn() },
    };
    const search = { removePost: jest.fn() };
    const config = {
        get: jest.fn((key: string) => (key === 'ADMIN_PHONES' ? adminPhones : undefined)),
    };

    const del = (id: string, token?: string) => {
        const req = request(app.getHttpServer()).delete(`/delete_post/${id}`);
        return token === undefined ? req : req.set('Authorization', `Bearer ${token}`);
    };

    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({
            controllers: [PostsController],
            providers: [
                PostsService,
                { provide: PrismaService, useValue: prisma },
                { provide: MediaService, useValue: {} },
                { provide: EventsGateway, useValue: {} },
                { provide: SearchService, useValue: search },
                { provide: SearchHistoryService, useValue: {} },
                { provide: ConfigService, useValue: config },
            ],
        }).compile();

        app = moduleRef.createNestApplication();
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
        adminPhones = ADMIN_PHONES;
        consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        prisma.user.findFirst.mockReset();
        prisma.post.findUnique.mockReset();
        prisma.post.delete.mockReset();
        search.removePost.mockReset();
        prisma.user.findFirst.mockImplementation(({ where }: { where: { token: string } }) =>
            Promise.resolve(USERS.find((u) => u.token === where.token) ?? null),
        );
        prisma.post.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
            Promise.resolve(where.id === POST_ID ? POST : null),
        );
        prisma.post.delete.mockResolvedValue(POST);
        search.removePost.mockResolvedValue(undefined);
    });

    afterEach(() => {
        consoleError.mockRestore();
    });

    const expectNothingDeleted = () => {
        expect(prisma.post.delete).not.toHaveBeenCalled();
        expect(search.removePost).not.toHaveBeenCalled();
    };

    const expectDeleted = (res: request.Response) => {
        expect(res.status).toBe(200);
        expect(res.body).toEqual({
            code: '1000',
            message: 'OK',
            data: { message: 'Post deleted successfully' },
        });
        expect(prisma.post.delete).toHaveBeenCalledWith({ where: { id: POST_ID } });
        expect(search.removePost).toHaveBeenCalledWith(POST_ID);
    };

    it('khong co token -> 401 ma 9998, khong xoa', async () => {
        const res = await del(POST_ID);
        expect(res.status).toBe(401);
        expect(res.body.code).toBe('9998');
        expect(prisma.post.findUnique).not.toHaveBeenCalled();
        expectNothingDeleted();
    });

    it('token sai -> 401 ma 9998, khong xoa', async () => {
        const res = await del(POST_ID, 'khong-ton-tai');
        expect(res.status).toBe(401);
        expect(res.body.code).toBe('9998');
        expectNothingDeleted();
    });

    it('tai khoan bi LOCKED -> 401 ma 9991, khong xoa', async () => {
        const res = await del(POST_ID, LOCKED_OWNER.token);
        expect(res.status).toBe(401);
        expect(res.body.code).toBe('9991');
        expectNothingDeleted();
    });

    it('chu bai xoa duoc, giu message cu va go khoi search index', async () => {
        expectDeleted(await del(POST_ID, OWNER.token));
    });

    it('chu bai van xoa duoc bai cua minh khi ADMIN_PHONES rong', async () => {
        adminPhones = undefined;
        expectDeleted(await del(POST_ID, OWNER.token));
    });

    it('admin (phone thuoc ADMIN_PHONES) xoa duoc bai cua nguoi khac', async () => {
        expectDeleted(await del(POST_ID, ADMIN.token));
    });

    it('GV cua khoa xoa duoc bai nop cua HV trong khoa minh', async () => {
        prisma.post.findUnique.mockResolvedValue({ ...POST, courseId: OTHER_TEACHER.id });
        expectDeleted(await del(POST_ID, OTHER_TEACHER.token));
    });

    it('GV cua khoa khac -> 1009, khong xoa', async () => {
        prisma.post.findUnique.mockResolvedValue({ ...POST, courseId: '77777777-7777-4777-8777-777777777777' });
        const res = await del(POST_ID, OTHER_TEACHER.token);
        expect(res.body.code).toBe('1009');
        expectNothingDeleted();
    });

    it('HV khong duoc xem la GV cua khoa du courseId trung id minh -> 1009', async () => {
        prisma.post.findUnique.mockResolvedValue({ ...POST, courseId: OTHER_STUDENT.id });
        const res = await del(POST_ID, OTHER_STUDENT.token);
        expect(res.body.code).toBe('1009');
        expectNothingDeleted();
    });

    it('GV khac khong phai admin va khong phai GV cua khoa -> 1009, khong xoa', async () => {
        const res = await del(POST_ID, OTHER_TEACHER.token);
        expect(res.body.code).toBe('1009');
        expectNothingDeleted();
    });

    it('HV khac (khong phai chu bai, khong phai admin) -> 1009, khong xoa (IDOR)', async () => {
        const res = await del(POST_ID, OTHER_STUDENT.token);
        expect(res.body.code).toBe('1009');
        expectNothingDeleted();
    });

    it.each([undefined, '', '   ', ' , ,, '])(
        'ADMIN_PHONES=%p (thieu/rong) -> fail-closed, admin khong xoa duoc bai nguoi khac',
        async (value) => {
            adminPhones = value;
            const res = await del(POST_ID, ADMIN.token);
            expect(res.body.code).toBe('1009');
            expectNothingDeleted();
        },
    );

    it('bai khong ton tai -> 9992 (khong phai loi Prisma tho), khong xoa', async () => {
        const res = await del(MISSING_POST_ID, OWNER.token);
        expect(res.status).toBe(200);
        expect(res.body.code).toBe('9992');
        expectNothingDeleted();
    });

    it('bai khong ton tai: admin cung nhan 9992, khong lo thong tin quyen', async () => {
        const res = await del(MISSING_POST_ID, ADMIN.token);
        expect(res.body.code).toBe('9992');
        expectNothingDeleted();
    });

    it('id khong phai UUID (Prisma P2023) -> 9992, khong xoa', async () => {
        prisma.post.findUnique.mockRejectedValueOnce(prismaError('P2023'));
        const res = await del('khong-phai-uuid', OWNER.token);
        expect(res.body.code).toBe('9992');
        expectNothingDeleted();
    });

    it('bai vua bi request khac xoa giua kiem tra va xoa (P2025) -> 9992, khong go index lan 2', async () => {
        prisma.post.delete.mockRejectedValueOnce(prismaError('P2025'));
        const res = await del(POST_ID, OWNER.token);
        expect(res.body.code).toBe('9992');
        expect(search.removePost).not.toHaveBeenCalled();
    });

    it('loi DB khac van duoc bao loi (khong nuot)', async () => {
        prisma.post.findUnique.mockRejectedValueOnce(prismaError('P1001'));
        const res = await del(POST_ID, OWNER.token);
        expect(res.body.code).toBe('1001');
        expectNothingDeleted();
    });
});

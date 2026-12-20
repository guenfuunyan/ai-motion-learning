import { Test, TestingModule } from '@nestjs/testing';
import { PostsService } from '../../src/posts/posts.service.ts';
import { PrismaService } from '../../src/prisma/prisma.service.ts';
import { Block } from '@prisma/client';
import { ApiException } from '../../src/common/exceptions/api.exception.ts';
import { ResponseCode } from '../../src/enums/response-code.enum.ts';
import { MediaService } from '../../src/posts/media.service';
import { EventsGateway } from '../../src/events/events.gateway.ts';
import { SearchService } from '../../src/search/search.service.ts';

// Must match the constant in posts.service.ts
const SYSTEM_BOT_USER_ID = '00000000-0000-0000-0000-000000000001';

// --- Mock data ---
const mockActiveUser = {
    id: 'user-1',
    phonenumber: '0901234567',
    password: 'abc123',
    username: 'TestUser',
    avatar: 'avatar.jpg',
    coverImage: null,
    description: null,
    role: 'HV',
    token: 'valid-token',
    height: null,
    status: 'ACTIVE',
    online: false,
    createdAt: new Date(),
    updatedAt: new Date(),
};

const mockLockedUser = { ...mockActiveUser, token: 'locked-token', status: 'LOCKED' };

const mockPost = {
    id: 'post-1',
    ownerId: 'owner-1',
    content: 'Bài test',
    media: [],
    hashtags: [],
    commentIds: [],
    likeIds: [],
    courseId: null,
    exerciseId: null,
    deviceMaster: '00000000-0000-0000-0000-000000000001',
    deviceSlave: null,
    leftVideo: null,
    rightVideo: null,
    isLocked: false,
    createdAt: new Date(),
    updatedAt: new Date(),
};

const mockLockedPost = { ...mockPost, isLocked: true };

// Comment vừa tạo bởi user-1
const mockMyComment = {
    id: 'comment-my',
    postId: 'post-1',
    authorId: 'user-1',
    content: 'Bình luận của tôi',
    score: null,
    detailMistakes: null,
    createdAt: new Date('2024-01-02T10:05:00Z'),
    author: { id: 'user-1', username: 'TestUser', avatar: 'avatar.jpg' },
};

// Comment từ người dùng khác (đã có trước)
const mockOtherComment = {
    id: 'comment-other',
    postId: 'post-1',
    authorId: 'user-2',
    content: 'Bình luận của người khác',
    score: null,
    detailMistakes: null,
    createdAt: new Date('2024-01-02T10:00:00Z'),
    author: { id: 'user-2', username: 'OtherUser', avatar: 'avatar2.jpg' },
};

// Comment score (chấm điểm AI) — author là system bot, không phải người đăng bài
const mockScoreComment = {
    id: 'comment-score',
    postId: 'post-1',
    authorId: SYSTEM_BOT_USER_ID,
    content: null,
    score: '85',
    detailMistakes: '<table><tr><td>Lỗi tư thế</td></tr></table>',
    createdAt: new Date('2024-01-02T11:00:00Z'),
    author: { id: SYSTEM_BOT_USER_ID, username: 'Hệ thống', avatar: 'system_avatar.jpg' },
};

const mockPrisma = {
    $transaction: jest.fn(),
    user: { findFirst: jest.fn() },
    post: { findUnique: jest.fn() },
    block: { findFirst: jest.fn(), findMany: jest.fn() },
    comment: { create: jest.fn(), findMany: jest.fn() },
    pushSetting: { findUnique: jest.fn(), upsert: jest.fn() },
    notification: { create: jest.fn() },
};

const mockEventsGateway = {
    sendPushNotification: jest.fn(),
    publishPostUpdate: jest.fn(),
};

describe('PostsService - setComment', () => {
    let service: PostsService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                PostsService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: MediaService, useValue: { uploadFile: jest.fn() } },
                { provide: EventsGateway, useValue: mockEventsGateway },
                {
                    provide: SearchService,
                    useValue: {
                        indexPost: jest.fn(),
                        removePost: jest.fn(),
                        searchPosts: jest.fn(),
                    },
                },
            ],
        }).compile();

        service = module.get<PostsService>(PostsService);
        jest.clearAllMocks();
        mockPrisma.$transaction.mockImplementation((operation: (tx: typeof mockPrisma) => unknown) => operation(mockPrisma));

        // Default mock setups for pushSettings and notifications to prevent undefined errors
        mockPrisma.pushSetting.findUnique.mockResolvedValue({
            userId: 'owner-1',
            notificationOn: 1,
            likeComment: 1,
        });
        mockPrisma.pushSetting.upsert.mockResolvedValue({
            userId: 'owner-1',
            notificationOn: 1,
            likeComment: 1,
        });
        mockPrisma.notification.create.mockResolvedValue({
            id: 'notif-comment-1',
            userId: 'owner-1',
            type: 'comment',
            objectId: 'post-1',
            title: 'TestUser đã bình luận về bài viết của bạn',
            avatar: 'avatar.jpg',
            groupType: 2,
            isRead: false,
            createdAt: new Date(),
        });
    });

    /**
     * TC1: Bình luận thành công
     */
    it('rejects a direct SystemBot identity before writing or emitting a comment', async () => {
        mockPrisma.user.findFirst.mockResolvedValue({ ...mockActiveUser, id: SYSTEM_BOT_USER_ID });
        await expect(service.setComment('fixture-token', 'post-1', 0, 20, 'fixture'))
            .rejects.toMatchObject({ code: ResponseCode.TOKEN_INVALID });
        expect(mockPrisma.comment.create).not.toHaveBeenCalled();
        expect(mockEventsGateway.publishPostUpdate).not.toHaveBeenCalled();
        expect(mockEventsGateway.sendPushNotification).not.toHaveBeenCalled();
    });

    it('rejects invalid pagination before storing an ordinary comment', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        await expect(service.setComment('valid-token', 'post-1', -1, 20, 'fixture'))
            .rejects.toMatchObject({ code: ResponseCode.INVALID_PARAMETER_VALUE });
        expect(mockPrisma.comment.create).not.toHaveBeenCalled();
        expect(mockEventsGateway.publishPostUpdate).not.toHaveBeenCalled();
    });

    describe('[BUG-11] giới hạn độ dài bình luận (500 ký tự)', () => {
        beforeEach(() => {
            mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
            mockPrisma.post.findUnique.mockResolvedValue(mockPost);
            mockPrisma.block.findFirst.mockResolvedValue(null);
            mockPrisma.block.findMany.mockResolvedValue([]);
            mockPrisma.comment.create.mockResolvedValue(mockMyComment);
            mockPrisma.comment.findMany.mockResolvedValue([mockMyComment]);
        });

        it('501 ký tự bị từ chối INVALID_PARAMETER_VALUE và không ghi gì', async () => {
            const call = service.setComment('valid-token', 'post-1', 0, 20, 'a'.repeat(501));
            await expect(call).rejects.toMatchObject({
                code: ResponseCode.INVALID_PARAMETER_VALUE,
                message: 'Bình luận tối đa 500 ký tự',
            });
            expect(mockPrisma.comment.create).not.toHaveBeenCalled();
            expect(mockEventsGateway.publishPostUpdate).not.toHaveBeenCalled();
        });

        it('đúng 500 ký tự được chấp nhận', async () => {
            await expect(
                service.setComment('valid-token', 'post-1', 0, 20, 'a'.repeat(500)),
            ).resolves.toBeDefined();
            expect(mockPrisma.comment.create).toHaveBeenCalledTimes(1);
        });

        it('khoảng trắng hai đầu không tính; emoji tính 1 ký tự như giao diện', async () => {
            await expect(
                service.setComment('valid-token', 'post-1', 0, 20, `  ${'😀'.repeat(500)}  `),
            ).resolves.toBeDefined();
            await expect(
                service.setComment('valid-token', 'post-1', 0, 20, '😀'.repeat(501)),
            ).rejects.toMatchObject({ code: ResponseCode.INVALID_PARAMETER_VALUE });
        });
    });

    it('rolls back an ordinary comment when reading the response fails and emits nothing', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        mockPrisma.block.findFirst.mockResolvedValue(null);
        const committed: unknown[] = [];
        const create = jest.fn(async (args) => { staged.push(args); return mockMyComment; });
        let staged: unknown[] = [];
        mockPrisma.$transaction.mockImplementationOnce(async (operation) => {
            staged = [...committed];
            const result = await operation({
                block: { findMany: jest.fn().mockResolvedValue([]) },
                comment: { create, findMany: jest.fn().mockRejectedValue(new Error('response read failed')) },
            });
            committed.push(...staged);
            return result;
        });
        await expect(service.setComment('valid-token', 'post-1', 0, 20, 'fixture')).rejects.toThrow('response read failed');
        expect(create).toHaveBeenCalledTimes(1);
        expect(committed).toHaveLength(0);
        expect(mockPrisma.comment.create).not.toHaveBeenCalled();
        expect(mockEventsGateway.publishPostUpdate).not.toHaveBeenCalled();
        expect(mockEventsGateway.sendPushNotification).not.toHaveBeenCalled();
    });

    it('publishes only after the ordinary comment transaction commits', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        mockPrisma.block.findFirst.mockResolvedValue(null);
        mockPrisma.block.findMany.mockResolvedValue([]);
        mockPrisma.comment.create.mockResolvedValue(mockMyComment);
        mockPrisma.comment.findMany.mockResolvedValue([mockMyComment]);
        let committed = false;
        mockPrisma.$transaction.mockImplementationOnce(async (operation) => {
            const result = await operation(mockPrisma);
            expect(mockEventsGateway.publishPostUpdate).not.toHaveBeenCalled();
            committed = true;
            return result;
        });
        mockEventsGateway.publishPostUpdate.mockImplementationOnce(() => { expect(committed).toBe(true); });
        await service.setComment('valid-token', 'post-1', 0, 20, 'fixture');
        expect(mockEventsGateway.publishPostUpdate).toHaveBeenCalledTimes(1);
    });

    it('[TC1] Bình luận thành công', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        mockPrisma.block.findFirst.mockResolvedValue(null);
        mockPrisma.comment.create.mockResolvedValue(mockMyComment);
        mockPrisma.block.findMany.mockResolvedValue([]);
        mockPrisma.comment.findMany.mockResolvedValue([mockMyComment]);

        const result = await service.setComment(
            'valid-token',
            'post-1',
            0,
            20,
            'Bình luận của tôi',
        );

        expect(result.data).toHaveLength(1);
        expect(result.data[0]).toMatchObject({
            id: 'comment-my',
            comment: 'Bình luận của tôi',
            poster: { id: 'user-1', name: 'TestUser' },
        });
        expect(result.is_blocked).toBe('0');
        expect(mockEventsGateway.publishPostUpdate).toHaveBeenCalledWith('post-1', 'comment', 'user-1');
    });

    it('[TC1-score] Bình luận chấm điểm thành công', async () => {
        mockPrisma.user.findFirst.mockResolvedValue({ ...mockActiveUser, role: 'GV' });
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        mockPrisma.block.findFirst.mockResolvedValue(null);
        mockPrisma.comment.create.mockResolvedValue(mockScoreComment);
        mockPrisma.block.findMany.mockResolvedValue([]);
        mockPrisma.comment.findMany.mockResolvedValue([mockScoreComment]);

        const result = await service.setComment(
            'valid-token',
            'post-1',
            0,
            20,
            undefined,
            '85',
            '<table><tr><td>Lỗi tư thế</td></tr></table>',
        );

        expect(mockPrisma.comment.create).toHaveBeenCalledWith({
            // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
            data: expect.objectContaining({
                authorId: SYSTEM_BOT_USER_ID,
                score: '85',
                detailMistakes: '<table><tr><td>Lỗi tư thế</td></tr></table>',
            }),
        });

        // Response shape contains poster info — verify the comment is attributed
        // to the system bot, not the original requester.
        expect(result.data[0]).toMatchObject({
            id: 'comment-score',
            poster: {
                id: SYSTEM_BOT_USER_ID,
                name: 'Hệ thống',
                avatar: 'system_avatar.jpg',
            },
        });
        expect(mockEventsGateway.publishPostUpdate).not.toHaveBeenCalled();
    });

    it('[BUG-01] Học viên gửi score → NOT_ACCESS, không ghi comment', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser); // role HV
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);

        await expect(service.setComment('valid-token', 'post-1', 0, 20, undefined, '100'))
            .rejects.toMatchObject({ code: ResponseCode.NOT_ACCESS });
        expect(mockPrisma.comment.create).not.toHaveBeenCalled();
    });

    it.each(['abc', '-9999', '101', '1e3'])('[BUG-01] GV gửi score không hợp lệ "%s" → INVALID_PARAMETER_VALUE', async (bad) => {
        mockPrisma.user.findFirst.mockResolvedValue({ ...mockActiveUser, role: 'GV' });
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);

        await expect(service.setComment('valid-token', 'post-1', 0, 20, undefined, bad))
            .rejects.toMatchObject({ code: ResponseCode.INVALID_PARAMETER_VALUE });
        expect(mockPrisma.comment.create).not.toHaveBeenCalled();
    });

    /**
     * TC2: Mã phiên đăng nhập sai
     */
    it('[TC2] Token sai / phiên cũ → throws ApiException (TOKEN_INVALID)', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(null);

        const call = () => service.setComment('token-sai', 'post-1', 0, 20, 'Bình luận');
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.TOKEN_INVALID);
        }
    });

    /**
     * TC3: Bài viết bị khóa
     */
    it('[TC3] Bài viết bị khóa → throws ApiException (ACTION_DONE_PREVIOUSLY)', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockLockedPost);

        const call = () => service.setComment('valid-token', 'post-locked', 0, 20, 'Bình luận');
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.ACTION_DONE_PREVIOUSLY);
        }
    });

    /**
     * TC4: Tài khoản bị khóa
     */
    it('[TC4] Tài khoản bị khóa → throws ApiException (ACCOUNT_LOCKED)', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockLockedUser);

        const call = () => service.setComment('locked-token', 'post-1', 0, 20, 'Bình luận');
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.ACCOUNT_LOCKED);
        }
    });

    /**
     * TC5: CSDL không truy cập được
     */
    it('[TC5] DB lỗi khi tạo comment → throws Error', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        mockPrisma.block.findFirst.mockResolvedValue(null);
        mockPrisma.comment.create.mockRejectedValue(new Error('DB failure'));

        await expect(
            service.setComment('valid-token', 'post-1', 0, 20, 'Bình luận'),
        ).rejects.toThrow('DB failure');
    });

    /**
     * TC6: Post id không tồn tại
     */
    it('[TC6] Post id không tồn tại → throws ApiException (POST_NOT_FOUND)', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(null);

        const call = () => service.setComment('valid-token', 'post-999', 0, 20, 'Bình luận');
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.POST_NOT_FOUND);
        }
    });

    /**
     * TC8: Thành công + hệ thống có thêm comment mới
     */
    it('[TC8] Có comment mới từ người khác', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        mockPrisma.block.findFirst.mockResolvedValue(null);
        mockPrisma.comment.create.mockResolvedValue(mockMyComment);
        mockPrisma.block.findMany.mockResolvedValue([]);
        mockPrisma.comment.findMany.mockResolvedValue([mockMyComment, mockOtherComment]);

        const result = await service.setComment(
            'valid-token',
            'post-1',
            0,
            20,
            'Bình luận của tôi',
        );

        expect(result.data).toHaveLength(2);
        expect(result.data[0].id).toBe('comment-my');
        expect(result.data[1].id).toBe('comment-other');
    });

    /**
     * TC9: Comment có người bị block
     */
    it('[TC9] Comment có người bị block → filter', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        mockPrisma.block.findFirst.mockResolvedValue(null);
        mockPrisma.comment.create.mockResolvedValue(mockMyComment);
        mockPrisma.block.findMany.mockResolvedValue([
            { blockerId: 'commenter-blocked', blockedId: 'user-1' } as unknown as Block,
        ]);
        mockPrisma.comment.findMany.mockResolvedValue([]);

        const result = await service.setComment(
            'valid-token',
            'post-1',
            0,
            20,
            'Bình luận của tôi',
        );

        expect(result.data).toHaveLength(0);
        expect(mockPrisma.comment.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
                where: expect.objectContaining({
                    authorId: { notIn: ['commenter-blocked'] },
                }),
            }),
        );
    });

    /**
     * TC10: Nội dung bình luận trống
     */
    it('[TC10a] Comment là chuỗi rỗng → throws ApiException (MISSING_PARAMETER)', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);

        const call = () => service.setComment('valid-token', 'post-1', 0, 20, '   ');
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.MISSING_PARAMETER);
        }
    });

    it('[TC10b] Không truyền cả comment lẫn score → throws ApiException (MISSING_PARAMETER)', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);

        const call = () => service.setComment('valid-token', 'post-1', 0, 20);
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.MISSING_PARAMETER);
        }
    });

    it('[TC10c] Truyền cả comment lẫn score cùng lúc → throws ApiException (INVALID_PARAMETER_VALUE)', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);

        const call = () => service.setComment('valid-token', 'post-1', 0, 20, 'Bình luận', '85');
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.INVALID_PARAMETER_VALUE);
        }
    });

    /**
     * TC11: Chủ bài viết chặn người dùng
     */
    it('[TC11] Chủ bài viết chặn người dùng trước khi gửi bình luận', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        mockPrisma.block.findFirst.mockResolvedValue({
            blockerId: 'owner-1',
            blockedId: 'user-1',
        });
        mockPrisma.comment.create.mockResolvedValue(mockMyComment);
        mockPrisma.block.findMany.mockResolvedValue([]);
        mockPrisma.comment.findMany.mockResolvedValue([mockMyComment]);

        await expect(service.setComment('valid-token', 'post-1', 0, 20, 'Bình luận'))
            .rejects.toMatchObject({ code: ResponseCode.NOT_ACCESS });
        expect(mockPrisma.comment.create).not.toHaveBeenCalled();
        expect(mockEventsGateway.publishPostUpdate).not.toHaveBeenCalled();
    });

    /**
     * TC12: Commenter block user
     */
    it('[TC12] Commenter block user giữa chừng → server lọc comment đó', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        mockPrisma.block.findFirst.mockResolvedValue(null);
        mockPrisma.comment.create.mockResolvedValue(mockMyComment);
        mockPrisma.block.findMany.mockResolvedValue([
            { blockerId: 'commenter-x', blockedId: 'user-1' } as any,
        ]);
        mockPrisma.comment.findMany.mockResolvedValue([mockMyComment]);

        const result = await service.setComment('valid-token', 'post-1', 0, 20, 'Bình luận');

        expect(result.is_blocked).toBe('0');
        expect(mockPrisma.comment.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
                where: expect.objectContaining({
                    authorId: { notIn: ['commenter-x'] },
                }),
            }),
        );
    });

    /**
     * TC13: Tạo thông báo khi comment bài viết của người khác
     */
    it('[TC13] Tạo thông báo khi user-1 comment bài viết của owner-1', async () => {
        const mockPushSetting = { userId: 'owner-1', notificationOn: 1, likeComment: 1 };
        const mockCreatedNotif = {
            id: 'notif-comment-1',
            userId: 'owner-1',
            type: 'comment',
            objectId: 'post-1',
            title: 'TestUser đã bình luận về bài viết của bạn',
            avatar: 'avatar.jpg',
            groupType: 2,
            isRead: false,
            createdAt: new Date(),
        };

        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost); // ownerId is 'owner-1'
        mockPrisma.block.findFirst.mockResolvedValue(null);
        mockPrisma.comment.create.mockResolvedValue(mockMyComment);
        mockPrisma.block.findMany.mockResolvedValue([]);
        mockPrisma.comment.findMany.mockResolvedValue([mockMyComment]);
        mockPrisma.pushSetting.findUnique.mockResolvedValue(mockPushSetting);
        mockPrisma.notification.create.mockResolvedValue(mockCreatedNotif);

        await service.setComment('valid-token', 'post-1', 0, 20, 'Bình luận của tôi');

        expect(mockPrisma.notification.create).toHaveBeenCalledWith({
            data: {
                userId: 'owner-1',
                actorId: 'user-1',
                type: 'comment',
                objectId: 'post-1',
                title: 'TestUser đã bình luận về bài viết của bạn',
                avatar: 'avatar.jpg',
                groupType: 2,
                isRead: false,
            },
        });
        expect(mockEventsGateway.sendPushNotification).toHaveBeenCalledWith(
            'owner-1',
            expect.any(Object),
        );
    });
});

import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { PostsService } from '../../src/posts/posts.service.ts';
import { PrismaService } from '../../src/prisma/prisma.service.ts';
import { ApiException } from '../../src/common/exceptions/api.exception.ts';
import { ResponseCode } from '../../src/enums/response-code.enum.ts';
import { MediaService } from '../../src/posts/media.service';
import { EventsGateway } from '../../src/events/events.gateway.ts';
import { SearchService } from '../../src/search/search.service.ts';

// --- Mock data ---
const mockActiveUser = {
    id: 'user-1',
    phonenumber: '0901234567',
    password: 'abc123',
    username: 'TestUser',
    avatar: null,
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

const mockLikedPost = { ...mockPost, likeIds: ['user-1'] };
const mockLockedPost = { ...mockPost, isLocked: true };

const mockPrisma = {
    user: { findFirst: jest.fn() },
    post: { findUnique: jest.fn(), update: jest.fn() },
    block: { findFirst: jest.fn() },
    pushSetting: { findUnique: jest.fn(), upsert: jest.fn() },
    notification: { create: jest.fn() },
};

const mockEventsGateway = {
    sendPushNotification: jest.fn(),
    publishPostUpdate: jest.fn(),
};

describe('PostsService - likePost', () => {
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
        mockEventsGateway.publishPostUpdate.mockReset();
        mockPrisma.block.findFirst.mockResolvedValue(null);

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
            id: 'notif-1',
            userId: 'owner-1',
            type: 'like',
            objectId: 'post-1',
            title: 'TestUser đã thích bài viết của bạn',
            avatar: 'avatar.jpg',
            groupType: 1,
            isRead: false,
            createdAt: new Date(),
        });
    });

    /**
     * TC1a: Like thành công
     */
    it('[TC1a] Like bài viết thành công', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        mockPrisma.post.update.mockResolvedValue({ ...mockPost, likeIds: ['user-1'] });

        const result = await service.likePost('valid-token', 'post-1');

        expect(result.is_liked).toBe('1');
        expect(result.like).toBe('1');
        expect(mockPrisma.post.update).toHaveBeenCalledWith({
            where: { id: 'post-1', isLocked: false, likeIds: { equals: [] } },
            data: { likeIds: { set: ['user-1'] } },
        });
        expect(mockEventsGateway.publishPostUpdate).toHaveBeenCalledWith('post-1', 'like', 'user-1');
    });

    it('uses an upsert when concurrent interactions initialize a missing push setting', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        mockPrisma.post.update.mockResolvedValue({ ...mockPost, likeIds: ['user-1'] });
        mockPrisma.pushSetting.findUnique.mockResolvedValue(null);
        await service.likePost('valid-token', 'post-1');
        expect(mockPrisma.pushSetting.upsert).toHaveBeenCalledWith({ where: { userId: 'owner-1' }, create: { userId: 'owner-1' }, update: {} });
        expect(mockPrisma.notification.create).toHaveBeenCalledTimes(1);
    });

    it('does not publish a notification when its database insert fails', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        mockPrisma.post.update.mockResolvedValue({ ...mockPost, likeIds: ['user-1'] });
        mockPrisma.notification.create.mockRejectedValueOnce(new Error('notification insert failed'));
        await expect(service.likePost('valid-token', 'post-1')).resolves.toEqual({ like: '1', is_liked: '1' });
        expect(mockEventsGateway.sendPushNotification).not.toHaveBeenCalled();
        expect(mockEventsGateway.publishPostUpdate).toHaveBeenCalledTimes(1);
    });

    /**
     * TC1b: Unlike thành công
     */
    it('[TC1b] Unlike bài viết (bỏ like)', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockLikedPost);
        mockPrisma.post.update.mockResolvedValue({ ...mockPost, likeIds: [] });

        const result = await service.likePost('valid-token', 'post-1');

        expect(result.is_liked).toBe('0');
        expect(result.like).toBe('0');
        expect(mockPrisma.post.update).toHaveBeenCalledWith({
            where: { id: 'post-1', isLocked: false, likeIds: { equals: ['user-1'] } },
            data: { likeIds: { set: [] } },
        });
        expect(mockEventsGateway.publishPostUpdate).toHaveBeenCalledWith('post-1', 'like', 'user-1');
    });

    /**
     * TC2: Token sai
     */
    it('[TC2] Token không hợp lệ → throws ApiException (TOKEN_INVALID)', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(null);

        const call = () => service.likePost('invalid-token', 'post-1');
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

        const call = () => service.likePost('valid-token', 'post-locked');
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.ACTION_DONE_PREVIOUSLY);
        }
    });

    /**
     * TC4: Tài khoản người dùng bị khóa
     */
    it('[TC4] Tài khoản bị khóa → throws ApiException (ACCOUNT_LOCKED)', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockLockedUser);

        const call = () => service.likePost('locked-token', 'post-1');
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.ACCOUNT_LOCKED);
        }
    });

    /**
     * TC5: Lỗi DB
     */
    it('[TC5] DB lỗi khi update → throws Error', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        mockPrisma.post.update.mockRejectedValue(new Error('DB failure'));

        await expect(service.likePost('valid-token', 'post-1')).rejects.toThrow('DB failure');
        expect(mockEventsGateway.publishPostUpdate).not.toHaveBeenCalled();
    });

    it('retries a stale comparison without overwriting another account or requiring notifications', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValueOnce(mockPost)
            .mockResolvedValueOnce({ ...mockPost, likeIds: ['other'] });
        mockPrisma.post.update.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('stale', {
            code: 'P2025', clientVersion: 'test',
        })).mockResolvedValueOnce({ ...mockPost, likeIds: ['other', 'user-1'] });
        mockPrisma.pushSetting.findUnique.mockResolvedValueOnce({ notificationOn: 0, likeComment: 1 });

        await expect(service.likePost('valid-token', 'post-1')).resolves.toEqual({ like: '2', is_liked: '1' });
        expect(mockPrisma.post.update).toHaveBeenLastCalledWith({
            where: { id: 'post-1', isLocked: false, likeIds: { equals: ['other'] } },
            data: { likeIds: { set: ['other', 'user-1'] } },
        });
        expect(mockEventsGateway.publishPostUpdate).toHaveBeenCalledTimes(1);
        expect(mockEventsGateway.sendPushNotification).not.toHaveBeenCalled();
    });

    it('returns the saved result when realtime delivery fails', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        mockPrisma.post.update.mockResolvedValue({ ...mockPost, likeIds: ['user-1'] });
        mockEventsGateway.publishPostUpdate.mockRejectedValueOnce(new Error('delivery failure'));

        await expect(service.likePost('valid-token', 'post-1')).resolves.toEqual({ like: '1', is_liked: '1' });
    });

    /**
     * TC6: Post id không tồn tại
     */
    it('[TC6] Post id không tồn tại → throws ApiException (POST_NOT_FOUND)', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(null);

        const call = () => service.likePost('valid-token', 'post-999');
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.POST_NOT_FOUND);
        }
    });

    /**
     * TC8: Server trả về số like bất thường
     */
    it('[TC8] DB trả về likeIds rỗng bất thường sau khi like → backend trả về ít nhất "1"', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        mockPrisma.post.update.mockResolvedValue({ ...mockPost, likeIds: [] });

        const result = await service.likePost('valid-token', 'post-1');

        expect(result.is_liked).toBe('1');
        expect(parseInt(result.like)).toBeGreaterThanOrEqual(1);
    });

    /**
     * TC9: Server trả về sai logic
     */
    it('[TC9] Like thành công nhưng DB trả về count = 0 → backend trả về count = "1"', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockActiveUser);
        mockPrisma.post.findUnique.mockResolvedValue(mockPost);
        mockPrisma.post.update.mockResolvedValue({ ...mockPost, likeIds: [] });

        const result = await service.likePost('valid-token', 'post-1');

        expect(result.is_liked).toBe('1');
        expect(result.like).toBe('1');
    });

    /**
     * TC10: Tạo thông báo khi like bài viết của người khác
     */
    it('[TC10] Tạo thông báo khi user-1 like bài viết của owner-1', async () => {
        const mockPushSetting = { userId: 'owner-1', notificationOn: 1, likeComment: 1 };
        const mockCreatedNotif = {
            id: 'notif-1',
            userId: 'owner-1',
            type: 'like',
            objectId: 'post-1',
            title: 'TestUser đã thích bài viết của bạn',
            avatar: 'avatar.jpg',
            groupType: 1,
            isRead: false,
            createdAt: new Date(),
        };

        mockPrisma.user.findFirst.mockResolvedValue({ ...mockActiveUser, avatar: 'avatar.jpg' });
        mockPrisma.post.findUnique.mockResolvedValue(mockPost); // ownerId is 'owner-1'
        mockPrisma.post.update.mockResolvedValue({ ...mockPost, likeIds: ['user-1'] });
        mockPrisma.pushSetting.findUnique.mockResolvedValue(mockPushSetting);
        mockPrisma.notification.create.mockResolvedValue(mockCreatedNotif);

        await service.likePost('valid-token', 'post-1');

        expect(mockPrisma.notification.create).toHaveBeenCalledWith({
            data: {
                userId: 'owner-1',
                actorId: 'user-1',
                type: 'like',
                objectId: 'post-1',
                title: 'TestUser đã thích bài viết của bạn',
                avatar: 'avatar.jpg',
                groupType: 1,
                isRead: false,
            },
        });
        expect(mockEventsGateway.sendPushNotification).toHaveBeenCalledWith(
            'owner-1',
            expect.any(Object),
        );
    });
});

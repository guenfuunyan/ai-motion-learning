import { EventsGateway } from '../../src/events/events.gateway.ts';
import { SearchService } from '../../src/search/search.service.ts';
import { Test, TestingModule } from '@nestjs/testing';
import { PostsService } from '../../src/posts/posts.service.ts';
import { PrismaService } from '../../src/prisma/prisma.service.ts';
import { ResponseCode } from '../../src/enums/response-code.enum.ts';
import { User, Post, Prisma } from '@prisma/client';
import { ApiException } from '../../src/common/exceptions/api.exception.ts';
import { MediaService } from '../../src/posts/media.service';

describe('PostsService - editPost', () => {
    let service: PostsService;
    let prisma: PrismaService;
    let searchService: SearchService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                PostsService,
                { provide: EventsGateway, useValue: { emitNotification: jest.fn(), sendToUser: jest.fn() } },
                {
                    provide: SearchService,
                    useValue: {
                        indexPost: jest.fn(),
                        removePost: jest.fn(),
                        searchPosts: jest.fn(),
                    },
                },
                {
                    provide: PrismaService,
                    useValue: {
                        user: {
                            findFirst: jest.fn(),
                            findUnique: jest.fn(),
                        },
                        post: {
                            findUnique: jest.fn(),
                            count: jest.fn(),
                            update: jest.fn(),
                        },
                        comment: { deleteMany: jest.fn() },
                    },
                },
                {
                    provide: MediaService,
                    useValue: {
                        uploadFile: jest
                            .fn()
                            .mockResolvedValue('http://download-url.com/new-video'),
                        generateAndUploadThumbnail: jest
                            .fn()
                            .mockResolvedValue('http://download-url.com/new-video-thumb'),
                        getProxiedUrl: jest.fn((url) => url),
                        getVideoResponse: jest.fn(),
                    },
                },
            ],
        }).compile();

        service = module.get<PostsService>(PostsService);
        prisma = module.get<PrismaService>(PrismaService);
        searchService = module.get<SearchService>(SearchService);
    });

    const mockToken = 'valid_token';
    const mockPostId = 'post1';
    const mockUser: Partial<User> = {
        id: 'gv1',
        role: 'GV',
        status: 'ACTIVE',
        token: mockToken,
    };
    const mockPost: Partial<Post> = {
        id: mockPostId,
        ownerId: 'gv1',
        content: 'Old content',
        media: ['v1.mp4'],
        leftVideo: 'v1.mp4',
    };

    const mockFile = {
        buffer: Buffer.from('test'),
        originalname: 'test.mp4',
        mimetype: 'video/mp4',
    } as Express.Multer.File;

    it('[TC1] should edit post successfully when parameters are valid', async () => {
        jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(mockUser as User);
        jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(mockPost as Post);
        jest.spyOn(prisma.post, 'count').mockResolvedValue(0);
        jest.spyOn(prisma.post, 'update').mockResolvedValue({ id: mockPostId } as Post);

        const result = await service.editPost(mockToken, mockPostId, 'New content');
        expect(result.id).toBe(mockPostId);
        expect(searchService.indexPost).toHaveBeenCalledWith({ id: mockPostId });
    });

    it('sửa mô tả vẫn giữ hashtag khóa học và bài tập ở đầu bài, và cập nhật hashtags', async () => {
        jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(mockUser as User);
        jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(mockPost as Post);
        jest.spyOn(prisma.post, 'count').mockResolvedValue(0);
        const updateSpy = jest.spyOn(prisma.post, 'update').mockResolvedValue({ id: mockPostId } as Post);

        await service.editPost(mockToken, mockPostId, 'Nội dung mới #moi');

        expect(updateSpy).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                content: '#khoahoc_gv1 #baitap_post1 Nội dung mới #moi',
                hashtags: ['#khoahoc_gv1', '#baitap_post1', '#moi'],
            }),
        }));
    });

    it('sửa mô tả quá 500 từ → INVALID_PARAMETER_VALUE, không ghi', async () => {
        jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(mockUser as User);
        jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(mockPost as Post);
        jest.spyOn(prisma.post, 'count').mockResolvedValue(0);

        await expect(service.editPost(mockToken, mockPostId, Array(501).fill('từ').join(' ')))
            .rejects.toMatchObject({ code: ResponseCode.INVALID_PARAMETER_VALUE });
        expect(prisma.post.update).not.toHaveBeenCalled();
    });

    describe('phân quyền sửa bài (slide 29)', () => {
        const hv = { ...mockUser, id: 'hv1', role: 'HV' } as User;
        const submission = { ...mockPost, id: 'sub1', ownerId: 'hv1', courseId: 'gv1', exerciseId: 'ex1' } as Post;

        beforeEach(() => {
            jest.spyOn(prisma.post, 'count').mockResolvedValue(0);
            jest.spyOn(prisma.post, 'update').mockResolvedValue({ id: 'sub1' } as Post);
        });

        it('HV sửa được bài nộp của chính mình, hashtag khóa/bài tập được giữ', async () => {
            jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(hv);
            jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(submission);

            await service.editPost(mockToken, 'sub1', 'làm lại');

            expect(prisma.post.update).toHaveBeenCalledWith(expect.objectContaining({
                data: expect.objectContaining({ content: '#khoahoc_gv1 #baitap_ex1 làm lại' }),
            }));
        });

        it('GV sửa được bài nộp của HV trong khóa mình', async () => {
            jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(mockUser as User);
            jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(submission);

            await expect(service.editPost(mockToken, 'sub1', 'GV chỉnh lời')).resolves.toEqual({ id: 'sub1' });
            // điều kiện chống sửa chồng phải khớp chủ bài (HV), không phải người đang sửa (GV)
            expect(prisma.post.update).toHaveBeenCalledWith(expect.objectContaining({
                where: expect.objectContaining({ id: 'sub1', ownerId: 'hv1' }),
            }));
        });

        it('GV khác khóa không sửa được bài nộp của HV', async () => {
            jest.spyOn(prisma.user, 'findFirst').mockResolvedValue({ ...mockUser, id: 'gv2' } as User);
            jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(submission);

            await expect(service.editPost(mockToken, 'sub1', 'x')).rejects.toMatchObject({ code: ResponseCode.NOT_ACCESS });
            expect(prisma.post.update).not.toHaveBeenCalled();
        });

        it('HV khác không sửa được bài nộp của bạn mình', async () => {
            jest.spyOn(prisma.user, 'findFirst').mockResolvedValue({ ...hv, id: 'hv2' } as User);
            jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(submission);

            await expect(service.editPost(mockToken, 'sub1', 'x')).rejects.toMatchObject({ code: ResponseCode.NOT_ACCESS });
        });

        it('bài mẫu đã có HV nộp: vẫn sửa được mô tả', async () => {
            jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(mockUser as User);
            jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(mockPost as Post);
            jest.spyOn(prisma.post, 'count').mockResolvedValue(3);
            jest.spyOn(prisma.post, 'update').mockResolvedValue({ id: mockPostId } as Post);

            await expect(service.editPost(mockToken, mockPostId, 'mô tả mới')).resolves.toEqual({ id: mockPostId });
        });

        it('HV đổi video bài nộp → xóa comment điểm cũ và đưa về hàng chờ chấm lại', async () => {
            jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(hv);
            jest.spyOn(prisma.post, 'findUnique').mockResolvedValue({ ...submission, leftVideo: 'old.mp4', media: ['old.mp4'] } as Post);

            await service.editPost(mockToken, 'sub1', undefined, undefined, mockFile);

            expect(prisma.comment.deleteMany).toHaveBeenCalledWith({ where: { postId: 'sub1', authorId: expect.any(String) } });
            expect(prisma.post.update).toHaveBeenLastCalledWith(expect.objectContaining({
                where: { id: 'sub1' },
                data: expect.objectContaining({ gradingStatus: 'PENDING' }),
            }));
        });

        it('HV không thêm được video ở góc mà bài mẫu không có', async () => {
            jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(hv);
            jest.spyOn(prisma.post, 'findUnique')
                .mockResolvedValueOnce({ ...submission, leftVideo: 'old.mp4', media: ['old.mp4'] } as Post)
                .mockResolvedValueOnce({ id: 'ex1', leftVideo: 'mau-trai.mp4', rightVideo: null } as Post);

            await expect(service.editPost(mockToken, 'sub1', undefined, undefined, undefined, mockFile))
                .rejects.toMatchObject({ code: ResponseCode.INVALID_PARAMETER_VALUE });
            expect(prisma.post.update).not.toHaveBeenCalled();
        });

        it('HV đổi video ở góc bài mẫu có thì được, bài mẫu hai góc vẫn đổi từng góc', async () => {
            jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(hv);
            jest.spyOn(prisma.post, 'findUnique')
                .mockResolvedValueOnce({ ...submission, leftVideo: 'l.mp4', rightVideo: 'r.mp4', media: ['l.mp4', 'r.mp4'] } as Post)
                .mockResolvedValueOnce({ id: 'ex1', leftVideo: 'mau-trai.mp4', rightVideo: 'mau-phai.mp4' } as Post);

            await service.editPost(mockToken, 'sub1', undefined, undefined, mockFile);

            expect(prisma.post.update).toHaveBeenCalled();
        });

        it('chỉ sửa mô tả bài nộp thì không chấm lại', async () => {
            jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(hv);
            jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(submission);

            await service.editPost(mockToken, 'sub1', 'chỉ đổi chữ');

            expect(prisma.comment.deleteMany).not.toHaveBeenCalled();
        });
    });

    it('rejects a stale concurrent edit and never indexes a failed write', async () => {
        jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(mockUser as User);
        jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(mockPost as Post);
        jest.spyOn(prisma.post, 'count').mockResolvedValue(0);
        jest.spyOn(prisma.post, 'update').mockRejectedValue(new Prisma.PrismaClientKnownRequestError('stale fixture', { code: 'P2025', clientVersion: 'test' }));
        await expect(service.editPost(mockToken, mockPostId, 'fixture')).rejects.toMatchObject({ code: ResponseCode.ACTION_DONE_PREVIOUSLY });
        expect(prisma.post.update).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ content: mockPost.content, media: { equals: mockPost.media }, isLocked: false, ownerId: mockUser.id }) }));
        expect(searchService.indexPost).not.toHaveBeenCalled();
    });

    it('rejects edits to a locked post before writing', async () => {
        jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(mockUser as User);
        jest.spyOn(prisma.post, 'findUnique').mockResolvedValue({ ...mockPost, isLocked: true } as Post);
        await expect(service.editPost(mockToken, mockPostId, 'fixture')).rejects.toMatchObject({ code: ResponseCode.NOT_ACCESS });
        expect(prisma.post.update).not.toHaveBeenCalled();
    });

    it('[TC2] should throw ApiException (TOKEN_INVALID) when token is wrong', async () => {
        jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(null);
        const call = () => service.editPost('wrong_token', mockPostId, 'New content');
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.TOKEN_INVALID);
        }
    });

    it('[TC5] should throw ApiException (ACCOUNT_LOCKED) when account is locked', async () => {
        const lockedUser = { ...mockUser, status: 'LOCKED' };
        jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(lockedUser as User);
        const call = () => service.editPost(mockToken, mockPostId, 'New content');
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.ACCOUNT_LOCKED);
        }
    });

    it('should throw ApiException (NOT_ACCESS) when a student edits a post that is not theirs', async () => {
        const hvUser = { ...mockUser, id: 'hv9', role: 'HV' };
        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
        jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(hvUser as any);
        jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(mockPost as Post);
        const call = () => service.editPost(mockToken, mockPostId, 'New content');
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.NOT_ACCESS);
        }
    });

    it('should throw ApiException (POST_NOT_FOUND) when post does not exist', async () => {
        jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(mockUser as User);
        jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(null);
        const call = () => service.editPost(mockToken, 'non_existent', 'New content');
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.POST_NOT_FOUND);
        }
    });

    it('should throw ApiException (NOT_ACCESS) when editing post of another user', async () => {
        const otherPost = { ...mockPost, ownerId: 'other_gv' };
        jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(mockUser as User);
        jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(otherPost as Post);
        const call = () => service.editPost(mockToken, mockPostId, 'New content');
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.NOT_ACCESS);
        }
    });

    it('should throw ApiException (ACTION_DONE_PREVIOUSLY) when students have already submitted', async () => {
        jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(mockUser as User);
        jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(mockPost as Post);
        jest.spyOn(prisma.post, 'count').mockResolvedValue(1);

        const call = () => service.editPost(mockToken, mockPostId, 'New content', undefined, mockFile);
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.ACTION_DONE_PREVIOUSLY);
        }
    });

    it('[TC6/7] should throw ApiException (INVALID_PARAMETER_VALUE) when deleting video without replacement', async () => {
        jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(mockUser as User);
        jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(mockPost as Post);
        jest.spyOn(prisma.post, 'count').mockResolvedValue(0);

        const call = () => service.editPost(mockToken, mockPostId, undefined, 'L');
        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.INVALID_PARAMETER_VALUE);
        }
    });

    it('should successfully update video when indices and replacement match', async () => {
        jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(mockUser as User);
        jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(mockPost as Post);
        jest.spyOn(prisma.post, 'count').mockResolvedValue(0);
        const updateSpy = jest
            .spyOn(prisma.post, 'update')
            .mockResolvedValue({ id: mockPostId } as Post);

        await service.editPost(mockToken, mockPostId, undefined, 'L', mockFile);

        expect(updateSpy).toHaveBeenCalledWith(
            expect.objectContaining({
                // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
                data: expect.objectContaining({
                    leftVideo: 'http://download-url.com/new-video',
                }),
            }),
        );
    });

    it('should successfully update both videos when all/lr is passed in video_indices', async () => {
        jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(mockUser as User);
        jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(mockPost as Post);
        jest.spyOn(prisma.post, 'count').mockResolvedValue(0);
        const updateSpy = jest
            .spyOn(prisma.post, 'update')
            .mockResolvedValue({ id: mockPostId } as Post);

        await service.editPost(mockToken, mockPostId, undefined, 'all', mockFile, mockFile);

        expect(updateSpy).toHaveBeenCalledWith(
            expect.objectContaining({
                // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
                data: expect.objectContaining({
                    leftVideo: 'http://download-url.com/new-video',
                    rightVideo: 'http://download-url.com/new-video',
                }),
            }),
        );
    });

    it('should successfully update left video when numeric index 0 is passed', async () => {
        jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(mockUser as User);
        jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(mockPost as Post);
        jest.spyOn(prisma.post, 'count').mockResolvedValue(0);
        const updateSpy = jest
            .spyOn(prisma.post, 'update')
            .mockResolvedValue({ id: mockPostId } as Post);

        await service.editPost(mockToken, mockPostId, undefined, '0', mockFile);

        expect(updateSpy).toHaveBeenCalledWith(
            expect.objectContaining({
                // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
                data: expect.objectContaining({
                    leftVideo: 'http://download-url.com/new-video',
                }),
            }),
        );
    });

    it('should successfully update right video when numeric index 1 is passed', async () => {
        const mockPostBoth: Partial<Post> = {
            id: mockPostId,
            ownerId: 'gv1',
            content: 'Old content',
            media: ['v1.mp4', 'v2.mp4'],
            leftVideo: 'v1.mp4',
            rightVideo: 'v2.mp4',
        };
        jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(mockUser as User);
        jest.spyOn(prisma.post, 'findUnique').mockResolvedValue(mockPostBoth as Post);
        jest.spyOn(prisma.post, 'count').mockResolvedValue(0);
        const updateSpy = jest
            .spyOn(prisma.post, 'update')
            .mockResolvedValue({ id: mockPostId } as Post);

        await service.editPost(mockToken, mockPostId, undefined, '1', undefined, mockFile);

        expect(updateSpy).toHaveBeenCalledWith(
            expect.objectContaining({
                // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
                data: expect.objectContaining({
                    rightVideo: 'http://download-url.com/new-video',
                }),
            }),
        );
    });
});

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { EventsGateway } from '../../src/events/events.gateway.ts';
import { SearchService } from '../../src/search/search.service.ts';
import { Test, TestingModule } from '@nestjs/testing';
import { PostsService } from '../../src/posts/posts.service.ts';
import { PrismaService } from '../../src/prisma/prisma.service.ts';
import { ResponseCode } from '../../src/enums/response-code.enum.ts';
import { UserRole, UserStatus } from '@prisma/client';
import { ApiException } from '../../src/common/exceptions/api.exception.ts';
import { MediaService } from '../../src/posts/media.service';

const SYSTEM_BOT_USER_ID = '00000000-0000-0000-0000-000000000001';

describe('PostsService - addPost', () => {
    let service: PostsService;

    const mockTeacher = {
        id: 'teacher-id',
        role: UserRole.GV,
        status: UserStatus.ACTIVE,
        token: 'teacher-token',
    };

    const mockStudent = {
        id: 'student-id',
        role: UserRole.HV,
        status: UserStatus.ACTIVE,
        token: 'student-token',
    };

    const mockExercisePost = {
        id: 'exercise-id',
        ownerId: 'teacher-id',
        owner: {
            id: 'teacher-id',
            role: UserRole.GV,
        },
    };

    const mockCreatedPost = {
        id: 'new-post-id',
    };

    const mockPrisma = {
        $transaction: jest.fn(),
        user: {
            findFirst: jest.fn(),
            findUnique: jest.fn(),
        },
        post: {
            findUnique: jest.fn(),
            create: jest.fn(),
            count: jest.fn(),
            update: jest.fn().mockResolvedValue({}),
        },
        comment: {
            create: jest.fn().mockResolvedValue({ id: 'comment-id' }),
        },
        block: { findFirst: jest.fn() },
        enrollment: { findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
        pushSetting: { upsert: jest.fn(), findUnique: jest.fn() },
        notification: { create: jest.fn() },
    };

    const mockEventsGateway = {
        emitNotification: jest.fn(),
        sendToUser: jest.fn(),
        sendPushNotification: jest.fn(),
    };

    const mockMediaService = {
        uploadFile: jest.fn().mockResolvedValue('http://download-url.com/video'),
        generateAndUploadThumbnail: jest
            .fn()
            .mockResolvedValue('http://download-url.com/thumbnail'),
    };

    const mockFile = {
        buffer: Buffer.from('test'),
        originalname: 'test.mp4',
        mimetype: 'video/mp4',
    } as Express.Multer.File;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                PostsService,
                { provide: EventsGateway, useValue: mockEventsGateway },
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
                    useValue: mockPrisma,
                },
                {
                    provide: MediaService,
                    useValue: mockMediaService,
                },
            ],
        }).compile();

        service = module.get<PostsService>(PostsService);
        jest.clearAllMocks();
        mockPrisma.$transaction.mockImplementation((callback) => callback(mockPrisma));
        mockPrisma.post.update.mockImplementation(({ where, data }) => Promise.resolve({
            id: where.id, ownerId: 'student-id', exerciseId: 'teacher-exercise-id', isLocked: false, ...data,
        }));
        mockPrisma.block.findFirst.mockResolvedValue(null);
        mockPrisma.enrollment.findUnique.mockResolvedValue({ studentId: 'student-id', teacherId: 'teacher-id' });
        mockPrisma.enrollment.findMany.mockResolvedValue([]);
    });

    it('[TC1] Giáo viên đăng bài thành công', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockTeacher);
        mockPrisma.post.create.mockResolvedValue(mockCreatedPost);

        const result = await service.addPost(
            'teacher-token',
            mockFile,
            mockFile,
            'test content',
            'slave-1',
        );

        expect(result.id).toBe('new-post-id');
        expect(mockPrisma.post.create).toHaveBeenCalled();
    });

    describe('hashtag tự động và giới hạn 500 từ', () => {
        const created = () => (mockPrisma.post.create.mock.calls[0][0] as { data: { id: string; content: string; hashtags: string[] } }).data;

        it('GV: chèn hashtag khóa học và bài tập (theo id bài) vào đầu bài', async () => {
            mockPrisma.user.findFirst.mockResolvedValue(mockTeacher);
            mockPrisma.post.create.mockResolvedValue(mockCreatedPost);

            await service.addPost('teacher-token', mockFile, undefined, 'Bài mẫu #chaosuong');

            const { id, content, hashtags } = created();
            expect(content).toBe(`#khoahoc_teacher- #baitap_${id.slice(0, 8)} Bài mẫu #chaosuong`);
            expect(hashtags).toEqual(['#khoahoc_teacher', `#baitap_${id.slice(0, 8)}`, '#chaosuong']);
        });

        it('HV: dùng hashtag của khóa học (GV chủ bài) và bài tập đang nộp', async () => {
            mockPrisma.user.findFirst.mockResolvedValue(mockStudent);
            mockPrisma.post.findUnique.mockResolvedValue(mockExercisePost);
            mockPrisma.post.create.mockResolvedValue(mockCreatedPost);

            await service.addPost('student-token', mockFile, undefined, 'nộp bài', undefined, 'teacher-id', 'exercise-id');

            expect(created().content).toBe('#khoahoc_teacher- #baitap_exercise nộp bài');
        });

        it('không nhân đôi hashtag đã có sẵn trong mô tả', async () => {
            mockPrisma.user.findFirst.mockResolvedValue(mockStudent);
            mockPrisma.post.findUnique.mockResolvedValue(mockExercisePost);
            mockPrisma.post.create.mockResolvedValue(mockCreatedPost);

            await service.addPost('student-token', mockFile, undefined, '#KhoaHoc_teacher- nộp', undefined, 'teacher-id', 'exercise-id');

            expect(created().content).toBe('#baitap_exercise #KhoaHoc_teacher- nộp');
        });

        it('quá 500 từ → INVALID_PARAMETER_VALUE, không upload, không tạo bài', async () => {
            mockPrisma.user.findFirst.mockResolvedValue(mockTeacher);

            await expect(service.addPost('teacher-token', mockFile, undefined, Array(501).fill('từ').join(' ')))
                .rejects.toMatchObject({ code: ResponseCode.INVALID_PARAMETER_VALUE });
            expect(mockMediaService.uploadFile).not.toHaveBeenCalled();
            expect(mockPrisma.post.create).not.toHaveBeenCalled();
        });

        it('đúng 500 từ vẫn được đăng', async () => {
            mockPrisma.user.findFirst.mockResolvedValue(mockTeacher);
            mockPrisma.post.create.mockResolvedValue(mockCreatedPost);

            await service.addPost('teacher-token', mockFile, undefined, Array(500).fill('từ').join(' '));

            expect(mockPrisma.post.create).toHaveBeenCalled();
        });
    });

    it('[HV-TC1] Học viên nộp bài tập thành công', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockStudent);
        mockPrisma.post.findUnique.mockResolvedValue(mockExercisePost);
        mockPrisma.post.create.mockResolvedValue(mockCreatedPost);

        const result = await service.addPost(
            'student-token',
            mockFile,
            mockFile,
            'student submission',
            'slave-1',
            'teacher-id', // course_id
            'exercise-id', // exercise_id
        );

        expect(result.id).toBe('new-post-id');
    });

    it.each(['outside-course', 'blocked', 'locked-reference'])('denies %s before media upload or writes', async (condition) => {
        mockPrisma.user.findFirst.mockResolvedValue(mockStudent);
        mockPrisma.post.findUnique.mockResolvedValue({ ...mockExercisePost, isLocked: condition === 'locked-reference' });
        if (condition === 'outside-course') mockPrisma.enrollment.findUnique.mockResolvedValue(null);
        if (condition === 'blocked') mockPrisma.block.findFirst.mockResolvedValue({});
        await expect(service.addPost('student-token', mockFile, undefined, 'fixture', undefined, 'teacher-id', 'exercise-id'))
            .rejects.toMatchObject({ code: ResponseCode.NOT_ACCESS });
        expect(mockMediaService.uploadFile).not.toHaveBeenCalled();
        expect(mockPrisma.post.create).not.toHaveBeenCalled();
        expect(mockEventsGateway.sendToUser).not.toHaveBeenCalled();
    });

    it('[HV-TC2] Học viên thiếu exercise_id/course_id trả về MISSING_PARAMETER', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockStudent);

        const call = () =>
            service.addPost(
                'student-token',
                mockFile,
                mockFile,
                'content',
                'slave-1',
                undefined,
                undefined,
            );

        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.MISSING_PARAMETER);
        }
    });

    it('[TC2] Token không hợp lệ trả về TOKEN_INVALID', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(null);

        const call = () =>
            service.addPost('invalid-token', mockFile, mockFile, 'content', 'slave-1');

        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.TOKEN_INVALID);
        }
    });

    it('[TC4] Tài khoản bị khóa trả về ACCOUNT_LOCKED', async () => {
        mockPrisma.user.findFirst.mockResolvedValue({ ...mockTeacher, status: UserStatus.LOCKED });

        const call = () =>
            service.addPost('teacher-token', mockFile, mockFile, 'content', 'slave-1');

        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.ACCOUNT_LOCKED);
        }
    });

    it('[HV-TC3] Nộp bài vào bài tập không tồn tại trả về POST_NOT_FOUND', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockStudent);
        mockPrisma.post.findUnique.mockResolvedValue(null);

        const call = () =>
            service.addPost(
                'student-token',
                mockFile,
                mockFile,
                'content',
                'slave-1',
                'teacher-id',
                'non-existent-id',
            );

        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.POST_NOT_FOUND);
        }
    });

    it('[HV-TC4] Nộp bài vào bài của học viên khác trả về INVALID_PARAMETER_VALUE', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockStudent);
        mockPrisma.post.findUnique.mockResolvedValue({
            ...mockExercisePost,
            owner: { role: UserRole.HV },
        });

        const call = () =>
            service.addPost(
                'student-token',
                mockFile,
                mockFile,
                'content',
                'slave-1',
                'other-student-id',
                'exercise-id',
            );

        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.INVALID_PARAMETER_VALUE);
        }
    });

    it('[HV-TC5] course_id không khớp với chủ bài tập trả về INVALID_PARAMETER_VALUE', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockStudent);
        mockPrisma.post.findUnique.mockResolvedValue(mockExercisePost);

        const call = () =>
            service.addPost(
                'student-token',
                mockFile,
                mockFile,
                'content',
                'slave-1',
                'wrong-teacher-id',
                'exercise-id',
            );

        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.INVALID_PARAMETER_VALUE);
        }
    });

    it('[TC5/6] Lỗi CSDL hoặc ngoại lệ trả về Error', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockTeacher);
        mockPrisma.post.create.mockRejectedValue(new Error('DB failure'));

        await expect(
            service.addPost('teacher-token', mockFile, mockFile, 'content', 'slave-1'),
        ).rejects.toThrow('DB failure');
        expect(mockPrisma.notification.create).not.toHaveBeenCalled();
        expect(mockEventsGateway.sendPushNotification).not.toHaveBeenCalled();
        expect(mockEventsGateway.sendToUser).not.toHaveBeenCalled();
    });

    it('waits for new-post notification writes and emits only committed notifications', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockTeacher);
        mockPrisma.post.create.mockResolvedValue(mockCreatedPost);
        mockPrisma.enrollment.findMany.mockResolvedValue(['student-a', 'student-b'].map((id) => ({
            student: { id, pushSetting: { notificationOn: 1, video: 1 } },
        })));
        let resolveNotification!: (value: unknown) => void;
        let started!: () => void;
        const start = new Promise<void>((resolve) => { started = resolve; });
        mockPrisma.notification.create.mockImplementationOnce(() => {
            started();
            return new Promise((resolve) => { resolveNotification = resolve; });
        }).mockRejectedValueOnce(new Error('notification write failure'));
        let returned = false;
        const request = service.addPost('teacher-token', mockFile).then((response) => { returned = true; return response; });
        await start;
        expect(returned).toBe(false);
        expect(mockEventsGateway.sendPushNotification).not.toHaveBeenCalled();
        resolveNotification({ id: 'notification-a', type: 'new_post', objectId: mockCreatedPost.id, title: 'fixture', createdAt: new Date(), avatar: null, groupType: 1 });
        await expect(request).resolves.toEqual({ id: mockCreatedPost.id });
        expect(mockEventsGateway.sendPushNotification).toHaveBeenCalledTimes(1);
        expect(mockEventsGateway.sendPushNotification).toHaveBeenCalledWith('student-a', expect.objectContaining({ notificationId: 'notification-a' }));
    });

    it('Cho phép đăng bài chỉ có video trái', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockTeacher);
        mockPrisma.post.create.mockResolvedValue(mockCreatedPost);

        const result = await service.addPost(
            'teacher-token',
            mockFile,
            undefined,
            'content',
            'slave-1',
        );

        expect(result).toEqual({ id: 'new-post-id' });
        const data = mockPrisma.post.create.mock.calls[0][0].data;
        expect(data.leftVideo).toBe('http://download-url.com/video');
        expect(data.rightVideo).toBeNull();
        expect(data.media).toHaveLength(1);
        expect(mockMediaService.uploadFile).toHaveBeenCalledTimes(1);
    });

    it('Cho phép đăng bài chỉ có video phải', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockTeacher);
        mockPrisma.post.create.mockResolvedValue(mockCreatedPost);

        await service.addPost('teacher-token', undefined, mockFile, 'content', 'slave-1');

        const data = mockPrisma.post.create.mock.calls[0][0].data;
        expect(data.leftVideo).toBeNull();
        expect(data.rightVideo).toBe('http://download-url.com/video');
        expect(data.media).toHaveLength(1);
    });

    it('Không có video nào trả về MISSING_PARAMETER', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(mockTeacher);

        const call = () =>
            service.addPost('teacher-token', undefined, undefined, 'content', 'slave-1');

        await expect(call()).rejects.toThrow(ApiException);
        try {
            await call();
        } catch (e) {
            expect((e as ApiException).code).toBe(ResponseCode.MISSING_PARAMETER);
        }
        expect(mockPrisma.post.create).not.toHaveBeenCalled();
    });

    describe('bài nộp của học viên (GRADING_MODE)', () => {
        const mockStudent = { ...mockTeacher, id: 'student-id', role: 'HV' };
        const exercisePost = { id: 'exercise-id', ownerId: 'teacher-id', owner: { role: 'GV' } };

        beforeEach(() => {
            mockPrisma.user.findFirst.mockResolvedValue(mockStudent);
            mockPrisma.post.findUnique.mockResolvedValue(exercisePost);
            mockPrisma.post.create.mockResolvedValue({
                ...mockCreatedPost,
                exerciseId: 'exercise-id',
            });
        });

        afterEach(() => {
            delete process.env.GRADING_MODE;
        });

        it('chế độ client: đặt PENDING và báo cho client qua socket, không gọi server chấm', async () => {
            const spy = jest.spyOn(service, 'triggerPoseGrading');

            await service.addPost(
                'student-token',
                mockFile,
                undefined,
                'content',
                'slave-1',
                'teacher-id',
                'exercise-id',
                'master-1',
            );

            expect(mockPrisma.post.create.mock.calls[0][0].data.gradingStatus).toBe('PENDING');
            expect(mockEventsGateway.sendToUser).toHaveBeenCalledWith(
                'student-id',
                'grading_task',
                { post_id: 'new-post-id', exercise_id: 'exercise-id' },
            );
            expect(spy).not.toHaveBeenCalled();
        });

        it('chế độ server: đặt GRADING và chấm trên media-grading-server', async () => {
            process.env.GRADING_MODE = 'server';
            const spy = jest.spyOn(service, 'triggerPoseGrading').mockResolvedValue();

            await service.addPost(
                'student-token',
                mockFile,
                mockFile,
                'content',
                'slave-1',
                'teacher-id',
                'exercise-id',
                'master-1',
            );

            expect(mockPrisma.post.create.mock.calls[0][0].data.gradingStatus).toBe('GRADING');
            expect(spy).toHaveBeenCalledWith('new-post-id');
            expect(mockEventsGateway.sendToUser).not.toHaveBeenCalled();
        });

        describe('bài nộp phải có đúng các góc của bài mẫu', () => {
            const submit = (left?: typeof mockFile, right?: typeof mockFile) =>
                service.addPost('student-token', left, right, 'c', 's', 'teacher-id', 'exercise-id', 'm');
            const exerciseWith = (leftVideo: string | null, rightVideo: string | null) =>
                mockPrisma.post.findUnique.mockResolvedValue({ ...exercisePost, leftVideo, rightVideo });

            it.each([
                ['mẫu hai góc, HV chỉ nộp góc trái', 'L', 'R', true, false],
                ['mẫu hai góc, HV chỉ nộp góc phải', 'L', 'R', false, true],
                ['mẫu chỉ góc trái, HV nộp cả hai góc', 'L', null, true, true],
                ['mẫu chỉ góc trái, HV nộp góc phải', 'L', null, false, true],
                ['mẫu chỉ góc phải, HV nộp góc trái', null, 'R', true, false],
                ['mẫu chỉ góc phải, HV nộp cả hai góc', null, 'R', true, true],
            ])('%s: bị từ chối, không tải video, không tạo bài', async (_name, l, r, hasLeft, hasRight) => {
                exerciseWith(l, r);

                const error = await submit(hasLeft ? mockFile : undefined, hasRight ? mockFile : undefined).catch(
                    (e: unknown) => e,
                );

                expect(error).toBeInstanceOf(ApiException);
                expect((error as ApiException).code).toBe(ResponseCode.INVALID_PARAMETER_VALUE);
                expect(mockMediaService.uploadFile).not.toHaveBeenCalled();
                expect(mockPrisma.post.create).not.toHaveBeenCalled();
            });

            it.each([
                ['mẫu hai góc, HV nộp đủ hai', 'L', 'R', true, true],
                ['mẫu chỉ góc trái, HV nộp góc trái', 'L', null, true, false],
                ['mẫu chỉ góc phải, HV nộp góc phải', null, 'R', false, true],
                ['bài mẫu cũ không ghi góc nào thì không chặn', null, null, true, false],
            ])('%s: được nộp', async (_name, l, r, hasLeft, hasRight) => {
                exerciseWith(l, r);

                await submit(hasLeft ? mockFile : undefined, hasRight ? mockFile : undefined);

                expect(mockPrisma.post.create).toHaveBeenCalledTimes(1);
            });

            it('thông báo lỗi nói rõ bài mẫu cần góc nào', async () => {
                exerciseWith('L', null);

                await expect(submit(undefined, mockFile)).rejects.toThrow('chỉ có video góc trái');
            });
        });
    });

    describe('triggerPoseGrading', () => {
        let originalFetch: typeof global.fetch;

        beforeAll(() => {
            originalFetch = global.fetch;
        });

        afterAll(() => {
            global.fetch = originalFetch;
        });

        it('polls a running short job at the configured interval', async () => {
            const oldInterval = process.env.POSE_GRADING_POLL_INTERVAL_MS;
            process.env.POSE_GRADING_POLL_INTERVAL_MS = '1000';
            jest.useFakeTimers();
            const response = (data: unknown) => ({ ok: true, json: async () => data }) as Response;
            const fetchMock = jest.fn()
                .mockResolvedValueOnce(response({ job_id: 'job', status: 'queued' }))
                .mockResolvedValueOnce(response({ status: 'running' }))
                .mockResolvedValueOnce(response({ status: 'running' }))
                .mockResolvedValueOnce(response({ status: 'success', job_output: { score: 46.89, raw_distance: 11.3611 } }));
            global.fetch = fetchMock;
            try {
                const result = service['runGradingJob']('http://media', 'key', 'subject', 'a', 'b');
                await jest.advanceTimersByTimeAsync(3000);
                await expect(result).resolves.toMatchObject({ score: 46.89, rawDistance: 11.3611 });
                expect(fetchMock).toHaveBeenCalledTimes(4);
            } finally {
                jest.useRealTimers();
                if (oldInterval === undefined) delete process.env.POSE_GRADING_POLL_INTERVAL_MS;
                else process.env.POSE_GRADING_POLL_INTERVAL_MS = oldInterval;
            }
        });

        it('should trigger pose grading for left/right videos, calculate average, and create comment authored by student', async () => {
            const studentPostMock = {
                id: 'student-post-id',
                exerciseId: 'teacher-exercise-id',
                gradingStatus: 'GRADING',
                leftVideo: 'http://localhost:3000/it4788/videos/vid_student_left/stream',
                rightVideo: 'http://localhost:3000/it4788/videos/vid_student_right/stream',
                ownerId: 'student-id',
            };
            const teacherPostMock = {
                id: 'teacher-exercise-id',
                leftVideo: 'http://localhost:3000/it4788/videos/vid_teacher_left/stream',
                rightVideo: 'http://localhost:3000/it4788/videos/vid_teacher_right/stream',
                ownerId: 'teacher-id',
            };

            mockPrisma.post.findUnique
                .mockResolvedValueOnce(studentPostMock)
                .mockResolvedValueOnce(teacherPostMock);

            const mockFetch = jest.fn();
            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve({ job_id: 'job-left', status: 'queued' }),
            } as Response);
            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () =>
                    Promise.resolve({
                        status: 'success',
                        job_output: { score: 8.0, raw_distance: 0.2 },
                    }),
            } as Response);
            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve({ job_id: 'job-right', status: 'queued' }),
            } as Response);
            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () =>
                    Promise.resolve({
                        status: 'success',
                        job_output: { score: 9.0, raw_distance: 0.1 },
                    }),
            } as Response);

            global.fetch = mockFetch;

            await service.triggerPoseGrading('student-post-id');

            expect(mockFetch).toHaveBeenCalledTimes(4);

            expect(mockFetch).toHaveBeenNthCalledWith(
                1,
                expect.stringContaining('/v1/pose-grade/jobs'),
                expect.objectContaining({
                    method: 'POST',
                    body: JSON.stringify({
                        source_video_id_a: 'vid_teacher_left',
                        source_video_id_b: 'vid_student_left',
                    }),
                }),
            );

            expect(mockFetch).toHaveBeenNthCalledWith(
                3,
                expect.stringContaining('/v1/pose-grade/jobs'),
                expect.objectContaining({
                    method: 'POST',
                    body: JSON.stringify({
                        source_video_id_a: 'vid_teacher_right',
                        source_video_id_b: 'vid_student_right',
                    }),
                }),
            );

            expect(mockPrisma.comment.create).toHaveBeenCalledWith({
                data: {
                    postId: 'student-post-id',
                    authorId: SYSTEM_BOT_USER_ID,
                    score: '8.5',
                    detailMistakes: 'Video trái: khoảng cách 0.2. Video phải: khoảng cách 0.1.',
                },
            });
            expect(mockPrisma.post.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: 'student-post-id', gradingStatus: 'GRADING' },
                    data: expect.objectContaining({ gradingStatus: 'DONE' }),
                }),
            );
        }, 15000);

        it('lưu báo cáo giải thích điểm (kèm ảnh) trước khi ghi bình luận điểm', async () => {
            const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pose-report-'));
            process.env.GRADING_RESULT_DIR = directory;
            const job = '44444444-4444-4444-8444-444444444444';
            mockPrisma.post.findUnique
                .mockResolvedValueOnce({
                    id: 'student-post-id',
                    exerciseId: 'teacher-exercise-id',
                    gradingStatus: 'GRADING',
                    leftVideo: 'http://localhost:3000/it4788/videos/vid_student_left/stream',
                    rightVideo: null,
                    ownerId: 'student-id',
                })
                .mockResolvedValueOnce({
                    id: 'teacher-exercise-id',
                    leftVideo: 'http://localhost:3000/it4788/videos/vid_teacher_left/stream',
                    rightVideo: null,
                    ownerId: 'teacher-id',
                });
            const mockFetch = jest.fn();
            mockFetch
                .mockResolvedValueOnce({
                    ok: true,
                    json: () => Promise.resolve({ job_id: job, status: 'queued' }),
                } as Response)
                .mockResolvedValueOnce({
                    ok: true,
                    json: () =>
                        Promise.resolve({
                            status: 'success',
                            job_output: {
                                score: 45.7,
                                raw_distance: 11.7,
                                report: { segments: [{ index: 1, image: 'seg-1.jpg' }] },
                            },
                        }),
                } as Response)
                .mockResolvedValueOnce({
                    ok: true,
                    arrayBuffer: () => Promise.resolve(new Uint8Array([0xff, 0xd8]).buffer),
                } as Response);
            global.fetch = mockFetch;
            let reportExistedWhenScoreWasWritten = false;
            mockPrisma.comment.create.mockImplementationOnce(() => {
                reportExistedWhenScoreWasWritten = fs.existsSync(
                    path.join(directory, 'reports', 'student-post-id.json'),
                );
                return Promise.resolve({});
            });

            try {
                await service.triggerPoseGrading('student-post-id');

                expect(mockFetch).toHaveBeenNthCalledWith(
                    3,
                    expect.stringContaining(`/v1/jobs/${job}/report/seg-1.jpg`),
                    expect.anything(),
                );
                expect(reportExistedWhenScoreWasWritten).toBe(true);
                const saved = JSON.parse(
                    fs.readFileSync(path.join(directory, 'reports', 'student-post-id.json'), 'utf-8'),
                ) as { sides: { side: string; report: { segments: { image: string }[] } }[] };
                expect(saved.sides[0].side).toBe('left');
                expect(fs.existsSync(path.join(directory, 'images', saved.sides[0].report.segments[0].image))).toBe(true);
                expect(mockPrisma.post.update).toHaveBeenCalledWith(
                    expect.objectContaining({ data: expect.objectContaining({ gradingStatus: 'DONE' }) }),
                );
            } finally {
                fs.rmSync(directory, { recursive: true, force: true });
                delete process.env.GRADING_RESULT_DIR;
            }
        }, 15000);

        it('chỉ chấm phía có đủ video ở cả HV và GV (HV nộp 1 video)', async () => {
            mockPrisma.post.findUnique
                .mockResolvedValueOnce({
                    id: 'student-post-id',
                    exerciseId: 'teacher-exercise-id',
                    gradingStatus: 'GRADING',
                    leftVideo: 'http://localhost:3000/it4788/videos/vid_student_left/stream',
                    rightVideo: null,
                    ownerId: 'student-id',
                })
                .mockResolvedValueOnce({
                    id: 'teacher-exercise-id',
                    leftVideo: 'http://localhost:3000/it4788/videos/vid_teacher_left/stream',
                    rightVideo: 'http://localhost:3000/it4788/videos/vid_teacher_right/stream',
                    ownerId: 'teacher-id',
                });

            const mockFetch = jest.fn();
            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve({ job_id: 'job-left', status: 'queued' }),
            } as Response);
            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () =>
                    Promise.resolve({
                        status: 'success',
                        job_output: { score: 70, raw_distance: 0.3 },
                    }),
            } as Response);
            global.fetch = mockFetch;

            await service.triggerPoseGrading('student-post-id');

            expect(mockFetch).toHaveBeenCalledTimes(2);
            expect(mockPrisma.comment.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    score: '70',
                    detailMistakes: 'Video trái: khoảng cách 0.3.',
                }),
            });
        }, 15000);

        it('báo lỗi tiếng Việt và đặt FAILED khi không có cặp video khớp', async () => {
            mockPrisma.post.findUnique
                .mockResolvedValueOnce({
                    id: 'student-post-id',
                    exerciseId: 'teacher-exercise-id',
                    gradingStatus: 'GRADING',
                    leftVideo: null,
                    rightVideo: 'http://localhost:3000/it4788/videos/vid_student_right/stream',
                    ownerId: 'student-id',
                })
                .mockResolvedValueOnce({
                    id: 'teacher-exercise-id',
                    leftVideo: 'http://localhost:3000/it4788/videos/vid_teacher_left/stream',
                    rightVideo: null,
                    ownerId: 'teacher-id',
                });
            const mockFetch = jest.fn();
            global.fetch = mockFetch;

            await service.triggerPoseGrading('student-post-id');

            expect(mockFetch).not.toHaveBeenCalled();
            expect(mockPrisma.post.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.objectContaining({ gradingStatus: 'FAILED' }),
                }),
            );
            expect(mockPrisma.comment.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    authorId: SYSTEM_BOT_USER_ID,
                    content: expect.stringContaining('video mẫu'),
                }),
            });
        }, 15000);

        /* eslint-disable @typescript-eslint/no-unsafe-assignment */
        describe('thông báo kết quả chấm (BUG-07)', () => {
            const savedPollInterval = process.env.POSE_GRADING_POLL_INTERVAL_MS;
            beforeAll(() => {
                process.env.POSE_GRADING_POLL_INTERVAL_MS = '5';
            });
            afterAll(() => {
                if (savedPollInterval === undefined) {
                    delete process.env.POSE_GRADING_POLL_INTERVAL_MS;
                } else {
                    process.env.POSE_GRADING_POLL_INTERVAL_MS = savedPollInterval;
                }
            });
            const videoOn = { notificationOn: 1, video: 1 };
            const videoOff = { notificationOn: 1, video: 0 };

            const studentPost = (rightVideo: string | null) => ({
                id: 'student-post-id',
                exerciseId: 'teacher-exercise-id',
                gradingStatus: 'GRADING',
                leftVideo: 'http://localhost:3000/it4788/videos/vid_student_left/stream',
                rightVideo,
                ownerId: 'student-id',
            });
            const teacherPost = {
                id: 'teacher-exercise-id',
                leftVideo: 'http://localhost:3000/it4788/videos/vid_teacher_left/stream',
                rightVideo: null,
                ownerId: 'teacher-id',
            };
            const stored = (type: string) => ({
                id: 'notif-1',
                type,
                objectId: 'student-post-id',
                title: 'tiêu đề',
                avatar: null,
                groupType: 1,
                createdAt: new Date('2026-12-20T10:00:00.000Z'),
            });

            const mockSuccessfulGrading = () => {
                const mockFetch = jest.fn();
                mockFetch.mockResolvedValueOnce({
                    ok: true,
                    json: () => Promise.resolve({ job_id: 'job-left', status: 'queued' }),
                } as Response);
                mockFetch.mockResolvedValueOnce({
                    ok: true,
                    json: () =>
                        Promise.resolve({
                            status: 'success',
                            job_output: { score: 70, raw_distance: 0.3 },
                        }),
                } as Response);
                global.fetch = mockFetch;
            };

            it('chấm xong (DONE): báo cho chủ bài nộp theo cài đặt video', async () => {
                mockPrisma.post.findUnique
                    .mockResolvedValueOnce(studentPost(null))
                    .mockResolvedValueOnce(teacherPost);
                mockSuccessfulGrading();
                mockPrisma.pushSetting.findUnique.mockResolvedValue(videoOn);
                mockPrisma.notification.create.mockResolvedValue(stored('post_graded'));

                await service.triggerPoseGrading('student-post-id');

                expect(mockPrisma.notification.create).toHaveBeenCalledWith({
                    data: expect.objectContaining({
                        userId: 'student-id',
                        type: 'post_graded',
                        objectId: 'student-post-id',
                    }),
                });
                expect(mockEventsGateway.sendPushNotification).toHaveBeenCalledWith(
                    'student-id',
                    expect.objectContaining({ type: 'post_graded', object_id: 'student-post-id' }),
                );
                expect(mockEventsGateway.sendToUser).toHaveBeenCalledWith('student-id', 'post_updated', {
                    postId: 'student-post-id', type: 'comment',
                });
                expect(mockPrisma.post.update.mock.invocationCallOrder[0])
                    .toBeLessThan(mockEventsGateway.sendToUser.mock.invocationCallOrder[0]);
            }, 15000);

            it('chủ bài tắt thông báo video: vẫn chấm xong nhưng không tạo thông báo', async () => {
                mockPrisma.post.findUnique
                    .mockResolvedValueOnce(studentPost(null))
                    .mockResolvedValueOnce(teacherPost);
                mockSuccessfulGrading();
                mockPrisma.pushSetting.findUnique.mockResolvedValue(videoOff);

                await service.triggerPoseGrading('student-post-id');

                expect(mockPrisma.post.update).toHaveBeenCalledWith(
                    expect.objectContaining({
                        data: expect.objectContaining({ gradingStatus: 'DONE' }),
                    }),
                );
                expect(mockPrisma.notification.create).not.toHaveBeenCalled();
                expect(mockEventsGateway.sendPushNotification).not.toHaveBeenCalled();
                expect(mockEventsGateway.sendToUser).toHaveBeenCalledWith('student-id', 'post_updated', {
                    postId: 'student-post-id', type: 'comment',
                });
            }, 15000);

            it('tạo thông báo lỗi không làm hỏng việc chấm (DONE vẫn được lưu)', async () => {
                mockPrisma.post.findUnique
                    .mockResolvedValueOnce(studentPost(null))
                    .mockResolvedValueOnce(teacherPost);
                mockSuccessfulGrading();
                mockPrisma.pushSetting.findUnique.mockResolvedValue(videoOn);
                mockPrisma.notification.create.mockRejectedValue(new Error('db down'));

                await expect(
                    service.triggerPoseGrading('student-post-id'),
                ).resolves.toBeUndefined();

                expect(mockPrisma.post.update).toHaveBeenCalledTimes(1);
                expect(mockPrisma.post.update).toHaveBeenCalledWith(
                    expect.objectContaining({
                        data: expect.objectContaining({ gradingStatus: 'DONE' }),
                    }),
                );
                expect(mockPrisma.post.update).not.toHaveBeenCalledWith(
                    expect.objectContaining({
                        data: expect.objectContaining({ gradingStatus: 'FAILED' }),
                    }),
                );
            }, 15000);

            it('chấm lỗi (FAILED): báo cho chủ bài nộp', async () => {
                mockPrisma.post.findUnique
                    .mockResolvedValueOnce(studentPost(null))
                    .mockResolvedValueOnce({ ...teacherPost, leftVideo: null });
                mockPrisma.post.update.mockResolvedValueOnce({
                    id: 'student-post-id',
                    ownerId: 'student-id',
                });
                mockPrisma.pushSetting.findUnique.mockResolvedValue(videoOn);
                mockPrisma.notification.create.mockResolvedValue(stored('post_grading_failed'));

                await service.triggerPoseGrading('student-post-id');

                expect(mockPrisma.notification.create).toHaveBeenCalledWith({
                    data: expect.objectContaining({
                        userId: 'student-id',
                        type: 'post_grading_failed',
                        objectId: 'student-post-id',
                    }),
                });
                expect(mockEventsGateway.sendPushNotification).toHaveBeenCalledTimes(1);
            });
        });
        /* eslint-enable @typescript-eslint/no-unsafe-assignment */
    });
});

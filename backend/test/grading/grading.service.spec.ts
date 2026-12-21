import { Test, TestingModule } from '@nestjs/testing';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { GradingService, SYSTEM_BOT_USER_ID } from '../../src/grading/grading.service.ts';
import { PrismaService } from '../../src/prisma/prisma.service.ts';
import { MediaService } from '../../src/posts/media.service';
import { EventsGateway } from '../../src/events/events.gateway.ts';
import { ApiException } from '../../src/common/exceptions/api.exception.ts';
import { ResponseCode } from '../../src/enums/response-code.enum.ts';

const poseFrames = Array.from({ length: 4 }, () =>
    Array.from({ length: 22 }, (_, i) => [i, i + 1, i + 2]),
);

describe('GradingService', () => {
    let service: GradingService;
    let tmpDir: string;

    const student = { id: 'student-id', role: 'HV', status: 'ACTIVE', token: 'st' };
    const teacher = { id: 'teacher-id', role: 'GV', status: 'ACTIVE', token: 'tt' };

    const prisma = {
        user: { findFirst: jest.fn(), findUnique: jest.fn() },
        post: {
            findUnique: jest.fn(),
            findMany: jest.fn(),
            count: jest.fn(),
            update: jest.fn(),
            updateMany: jest.fn(),
        },
        block: { findFirst: jest.fn() },
        enrollment: { findUnique: jest.fn() },
        comment: { create: jest.fn(), deleteMany: jest.fn() },
        pushSetting: { findUnique: jest.fn(), upsert: jest.fn() },
        notification: { create: jest.fn() },
    };
    const events = { sendToUser: jest.fn(), sendPushNotification: jest.fn() };
    const media = {
        getProxiedUrl: jest.fn((url: string) => `proxied:${url}`),
        apiUrl: jest.fn((route: string) => `http://api/it4788/${route}`),
    };

    const code = async (promise: Promise<unknown>): Promise<ResponseCode> => {
        try {
            await promise;
        } catch (e) {
            return (e as ApiException).code;
        }
        throw new Error('expected rejection');
    };

    beforeEach(async () => {
        jest.resetAllMocks();
        media.getProxiedUrl.mockImplementation((url: string) => `proxied:${url}`);
        media.apiUrl.mockImplementation((route: string) => `http://api/it4788/${route}`);
        tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'grading-'));
        process.env.GRADING_RESULT_DIR = tmpDir;

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                GradingService,
                { provide: PrismaService, useValue: prisma },
                { provide: MediaService, useValue: media },
                { provide: EventsGateway, useValue: events },
            ],
        }).compile();
        service = module.get(GradingService);
    });

    afterEach(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        delete process.env.GRADING_RESULT_DIR;
    });

    describe('getGradingTasks', () => {
        it('chỉ HV được lấy danh sách chờ chấm', async () => {
            prisma.user.findFirst.mockResolvedValue(teacher);
            expect(await code(service.getGradingTasks('tt'))).toBe(ResponseCode.NOT_ACCESS);
        });

        it('token sai trả về TOKEN_INVALID', async () => {
            prisma.user.findFirst.mockResolvedValue(null);
            expect(await code(service.getGradingTasks('x'))).toBe(ResponseCode.TOKEN_INVALID);
        });

        it('trả về các bài PENDING/FAILED của chính HV', async () => {
            prisma.user.findFirst.mockResolvedValue(student);
            prisma.post.findMany.mockResolvedValue([
                {
                    id: 'p1',
                    exerciseId: 'e1',
                    courseId: 'teacher-id',
                    leftVideo: 'L',
                    rightVideo: null,
                    gradingStatus: 'PENDING',
                    gradingError: null,
                    createdAt: new Date('2026-06-01T00:00:00Z'),
                },
            ]);
            prisma.post.count.mockResolvedValue(1);

            const result = await service.getGradingTasks('st', '0', '10');

            expect(prisma.post.findMany.mock.calls[0][0].where).toMatchObject({
                ownerId: 'student-id',
                gradingStatus: { in: ['PENDING', 'FAILED'] },
            });
            expect(result.tasks[0]).toMatchObject({
                post_id: 'p1',
                left_video: 'proxied:L',
                right_video: '',
            });
        });

        it('hết dữ liệu trả về NO_DATA', async () => {
            prisma.user.findFirst.mockResolvedValue(student);
            prisma.post.findMany.mockResolvedValue([]);
            prisma.post.count.mockResolvedValue(0);
            expect(await code(service.getGradingTasks('st'))).toBe(ResponseCode.NO_DATA);
        });
    });

    describe('setTeacherPose / getTeacherPose', () => {
        it('HV không được tải pose lên', async () => {
            prisma.user.findFirst.mockResolvedValue(student);
            expect(await code(service.setTeacherPose('st', 'e1', JSON.stringify(poseFrames)))).toBe(
                ResponseCode.NOT_ACCESS,
            );
        });

        it('GV không phải chủ bài bị từ chối', async () => {
            prisma.user.findFirst.mockResolvedValue(teacher);
            prisma.post.findUnique.mockResolvedValue({ id: 'e1', ownerId: 'other' });
            expect(await code(service.setTeacherPose('tt', 'e1', JSON.stringify(poseFrames)))).toBe(
                ResponseCode.NOT_ACCESS,
            );
        });

        it('GV lưu pose hợp lệ (qua JSON string)', async () => {
            prisma.user.findFirst.mockResolvedValue(teacher);
            prisma.post.findUnique.mockResolvedValue({ id: 'e1', ownerId: 'teacher-id' });

            const result = await service.setTeacherPose('tt', 'e1', JSON.stringify(poseFrames));

            expect(result).toEqual({ id: 'e1', frames: '4', joints: '22' });
            expect(prisma.post.update.mock.calls[0][0].data.timeSeriesPoses.frames).toHaveLength(4);
        });

        it('GV lưu pose hợp lệ (qua file)', async () => {
            prisma.user.findFirst.mockResolvedValue(teacher);
            prisma.post.findUnique.mockResolvedValue({ id: 'e1', ownerId: 'teacher-id' });
            const file = { buffer: Buffer.from(JSON.stringify(poseFrames)) } as Express.Multer.File;

            await service.setTeacherPose('tt', 'e1', undefined, file);

            expect(prisma.post.update).toHaveBeenCalled();
        });

        it('thiếu dữ liệu pose trả về MISSING_PARAMETER', async () => {
            prisma.user.findFirst.mockResolvedValue(teacher);
            prisma.post.findUnique.mockResolvedValue({ id: 'e1', ownerId: 'teacher-id' });
            expect(await code(service.setTeacherPose('tt', 'e1'))).toBe(
                ResponseCode.MISSING_PARAMETER,
            );
        });

        const exercise = (overrides: object = {}) => ({
            id: 'e1',
            ownerId: 'teacher-id',
            isLocked: false,
            owner: { role: 'GV' },
            timeSeriesPoses: { frames: poseFrames },
            leftVideo: 'L',
            rightVideo: 'R',
            updatedAt: new Date('2026-06-01T00:00:00Z'),
            ...overrides,
        });

        it('HV đã đăng ký khóa học tải được pose của GV', async () => {
            prisma.user.findFirst.mockResolvedValue(student);
            prisma.post.findUnique.mockResolvedValue(exercise());
            prisma.block.findFirst.mockResolvedValue(null);
            prisma.enrollment.findUnique.mockResolvedValue({ id: 'en1' });

            const result = await service.getTeacherPose('st', 'e1');

            expect(result.time_series_poses).toEqual({ frames: poseFrames });
            expect(result.left_video).toBe('proxied:L');
        });

        it('HV chưa đăng ký khóa học bị từ chối', async () => {
            prisma.user.findFirst.mockResolvedValue(student);
            prisma.post.findUnique.mockResolvedValue(exercise());
            prisma.block.findFirst.mockResolvedValue(null);
            prisma.enrollment.findUnique.mockResolvedValue(null);
            expect(await code(service.getTeacherPose('st', 'e1'))).toBe(ResponseCode.NOT_ACCESS);
        });

        it('HV bị chặn bị từ chối', async () => {
            prisma.user.findFirst.mockResolvedValue(student);
            prisma.post.findUnique.mockResolvedValue(exercise());
            prisma.block.findFirst.mockResolvedValue({ blockerId: 'teacher-id' });
            expect(await code(service.getTeacherPose('st', 'e1'))).toBe(ResponseCode.NOT_ACCESS);
        });

        it('chưa có pose trả về NO_DATA', async () => {
            prisma.user.findFirst.mockResolvedValue(teacher);
            prisma.post.findUnique.mockResolvedValue(exercise({ timeSeriesPoses: null }));
            expect(await code(service.getTeacherPose('tt', 'e1'))).toBe(ResponseCode.NO_DATA);
        });
    });

    describe('submitGradingResult', () => {
        const submission = (overrides: object = {}) => ({
            id: 'p1',
            ownerId: 'student-id',
            exerciseId: 'e1',
            courseId: 'teacher-id',
            gradingStatus: 'PENDING',
            ...overrides,
        });
        const zip = { buffer: Buffer.from([0x50, 0x4b, 3, 4, 0, 0]) } as Express.Multer.File;

        const savedMode = process.env.GRADING_MODE;
        beforeEach(() => {
            process.env.GRADING_MODE = 'client';
            prisma.user.findFirst.mockResolvedValue(student);
            prisma.post.findUnique.mockResolvedValue(submission());
            prisma.post.updateMany.mockResolvedValue({ count: 1 });
        });
        afterAll(() => {
            if (savedMode === undefined) delete process.env.GRADING_MODE;
            else process.env.GRADING_MODE = savedMode;
        });

        it('chế độ server: học viên không được tự gửi điểm', async () => {
            process.env.GRADING_MODE = 'server';
            expect(await code(service.submitGradingResult('st', 'p1', { score: '100' }))).toBe(
                ResponseCode.NOT_ACCESS,
            );
            expect(prisma.post.updateMany).not.toHaveBeenCalled();
        });

        it('chỉ chủ bài được gửi kết quả', async () => {
            prisma.post.findUnique.mockResolvedValue(submission({ ownerId: 'other' }));
            expect(await code(service.submitGradingResult('st', 'p1', { score: '80' }))).toBe(
                ResponseCode.NOT_ACCESS,
            );
        });

        it('bài đã chấm xong trả về ACTION_DONE_PREVIOUSLY', async () => {
            prisma.post.findUnique.mockResolvedValue(submission({ gradingStatus: 'DONE' }));
            expect(await code(service.submitGradingResult('st', 'p1', { score: '80' }))).toBe(
                ResponseCode.ACTION_DONE_PREVIOUSLY,
            );
        });

        it.each(['', 'abc', '-1', '101'])('điểm không hợp lệ "%s" bị từ chối', async (score) => {
            const result = await code(service.submitGradingResult('st', 'p1', { score }));
            expect([
                ResponseCode.MISSING_PARAMETER,
                ResponseCode.INVALID_PARAMETER_VALUE,
            ]).toContain(result);
            expect(prisma.comment.create).not.toHaveBeenCalled();
        });

        it('lưu điểm, tạo comment hệ thống và báo qua socket', async () => {
            const result = await service.submitGradingResult(
                'st',
                'p1',
                { score: '86.456', detail_mistakes: 'Tay trái lệch ở giây 3' },
                zip,
            );

            expect(result).toEqual({ id: 'p1', grading_status: 'DONE', has_result_file: '1' });
            expect(prisma.comment.create).toHaveBeenCalledWith({
                data: {
                    postId: 'p1',
                    authorId: SYSTEM_BOT_USER_ID,
                    score: '86.46',
                    detailMistakes: 'Tay trái lệch ở giây 3',
                },
            });
            expect(events.sendToUser).toHaveBeenCalledWith('student-id', 'grading_done', {
                post_id: 'p1',
                score: '86.456',
            });
            expect(fs.existsSync(path.join(tmpDir, 'p1.zip'))).toBe(true);
        });

        it('file không phải zip bị từ chối và không ghi gì', async () => {
            const notZip = { buffer: Buffer.from('hello world') } as Express.Multer.File;
            expect(
                await code(service.submitGradingResult('st', 'p1', { score: '80' }, notZip)),
            ).toBe(ResponseCode.INVALID_PARAMETER_VALUE);
            expect(prisma.post.updateMany).not.toHaveBeenCalled();
        });

        it('hai request song song: request thua không tạo comment thứ hai', async () => {
            prisma.post.updateMany.mockResolvedValue({ count: 0 });
            expect(await code(service.submitGradingResult('st', 'p1', { score: '80' }))).toBe(
                ResponseCode.ACTION_DONE_PREVIOUSLY,
            );
            expect(prisma.comment.create).not.toHaveBeenCalled();
        });

        it('status=failed đặt FAILED để chấm lại, không tạo comment điểm', async () => {
            const result = await service.submitGradingResult('st', 'p1', {
                status: 'failed',
                error: 'GVHMR hết bộ nhớ GPU',
            });

            expect(result.grading_status).toBe('FAILED');
            expect(prisma.post.update).toHaveBeenCalledWith({
                where: { id: 'p1' },
                data: { gradingStatus: 'FAILED', gradingError: 'GVHMR hết bộ nhớ GPU' },
            });
            expect(prisma.comment.create).not.toHaveBeenCalled();
        });

        /* eslint-disable @typescript-eslint/no-unsafe-assignment */
        describe('thông báo kết quả chấm (BUG-07)', () => {
            const createdAt = new Date('2026-12-20T10:00:00.000Z');
            const stored = (type: string, title: string) => ({
                id: 'n1',
                type,
                objectId: 'p1',
                title,
                avatar: null,
                groupType: 1,
                createdAt,
            });

            it('chấm xong: tạo thông báo cho chủ bài và đẩy qua socket', async () => {
                prisma.pushSetting.findUnique.mockResolvedValue({ notificationOn: 1, video: 1 });
                prisma.notification.create.mockResolvedValue(
                    stored('post_graded', 'Bài nộp của bạn đã được chấm điểm'),
                );

                const result = await service.submitGradingResult('st', 'p1', { score: '80' });

                expect(result.grading_status).toBe('DONE');
                expect(prisma.notification.create).toHaveBeenCalledWith({
                    data: {
                        userId: 'student-id',
                        type: 'post_graded',
                        objectId: 'p1',
                        title: 'Bài nộp của bạn đã được chấm điểm',
                        groupType: 1,
                        isRead: false,
                    },
                });
                expect(events.sendPushNotification).toHaveBeenCalledWith(
                    'student-id',
                    expect.objectContaining({
                        type: 'post_graded',
                        object_id: 'p1',
                        notificationId: 'n1',
                        read: '0',
                    }),
                );
            });

            it('chấm lỗi (status=failed): tạo thông báo lỗi cho chủ bài', async () => {
                prisma.pushSetting.findUnique.mockResolvedValue({ notificationOn: 1, video: 1 });
                prisma.notification.create.mockResolvedValue(
                    stored('post_grading_failed', 'Chấm điểm bài nộp của bạn không thành công'),
                );

                await service.submitGradingResult('st', 'p1', { status: 'failed', error: 'lỗi' });

                expect(prisma.notification.create).toHaveBeenCalledWith({
                    data: expect.objectContaining({
                        userId: 'student-id',
                        type: 'post_grading_failed',
                        objectId: 'p1',
                    }),
                });
                expect(events.sendPushNotification).toHaveBeenCalledTimes(2);
            });

            it('chấm xong: giáo viên của khóa cũng nhận thông báo kèm tên HV và điểm', async () => {
                prisma.pushSetting.findUnique.mockResolvedValue({ notificationOn: 1, video: 1 });
                prisma.user.findUnique.mockResolvedValue({ username: 'Lê Minh Dương' });
                prisma.notification.create.mockResolvedValue(stored('post_graded', 'x'));

                await service.submitGradingResult('st', 'p1', { score: '80.456' });

                expect(prisma.notification.create).toHaveBeenCalledTimes(2);
                expect(prisma.notification.create).toHaveBeenLastCalledWith({
                    data: {
                        userId: 'teacher-id',
                        type: 'post_graded',
                        objectId: 'p1',
                        title: 'Lê Minh Dương đã nộp bài, AI chấm 80.46 điểm',
                        groupType: 1,
                        isRead: false,
                    },
                });
                expect(events.sendPushNotification).toHaveBeenLastCalledWith(
                    'teacher-id',
                    expect.objectContaining({ type: 'post_graded', object_id: 'p1' }),
                );
            });

            it('giáo viên tắt thông báo video: chỉ HV nhận', async () => {
                prisma.pushSetting.findUnique.mockImplementation(({ where }: { where: { userId: string } }) =>
                    Promise.resolve({ notificationOn: 1, video: where.userId === 'teacher-id' ? 0 : 1 }),
                );
                prisma.notification.create.mockResolvedValue(stored('post_graded', 'x'));

                await service.submitGradingResult('st', 'p1', { score: '80' });

                expect(prisma.notification.create).toHaveBeenCalledTimes(1);
                expect(prisma.notification.create).toHaveBeenCalledWith({
                    data: expect.objectContaining({ userId: 'student-id' }),
                });
            });

            it.each([
                ['tắt thông báo video', { notificationOn: 1, video: 0 }],
                ['tắt toàn bộ thông báo', { notificationOn: 0, video: 1 }],
            ])('%s: không tạo thông báo nhưng vẫn lưu điểm', async (_name, setting) => {
                prisma.pushSetting.findUnique.mockResolvedValue(setting);

                const result = await service.submitGradingResult('st', 'p1', { score: '80' });

                expect(result.grading_status).toBe('DONE');
                expect(prisma.notification.create).not.toHaveBeenCalled();
                expect(events.sendPushNotification).not.toHaveBeenCalled();
            });

            it('chưa có cài đặt thông báo thì tạo mặc định (bật) rồi gửi', async () => {
                prisma.pushSetting.findUnique.mockResolvedValue(null);
                prisma.pushSetting.upsert.mockResolvedValue({ notificationOn: 1, video: 1 });
                prisma.notification.create.mockResolvedValue(
                    stored('post_graded', 'Bài nộp của bạn đã được chấm điểm'),
                );

                await service.submitGradingResult('st', 'p1', { score: '80' });

                expect(prisma.pushSetting.upsert).toHaveBeenCalledWith({
                    where: { userId: 'student-id' },
                    create: { userId: 'student-id' },
                    update: {},
                });
                expect(prisma.notification.create).toHaveBeenCalledTimes(2);
            });

            it('tạo thông báo lỗi không làm hỏng việc chấm điểm', async () => {
                prisma.pushSetting.findUnique.mockResolvedValue({ notificationOn: 1, video: 1 });
                prisma.notification.create.mockRejectedValue(new Error('db down'));

                const result = await service.submitGradingResult('st', 'p1', { score: '80' });

                expect(result).toEqual({ id: 'p1', grading_status: 'DONE', has_result_file: '0' });
                expect(events.sendPushNotification).not.toHaveBeenCalled();
            });
        });
        /* eslint-enable @typescript-eslint/no-unsafe-assignment */
    });

    describe('getGradingReport / getReportImage', () => {
        const IMAGE = '22222222-2222-4222-8222-222222222222.jpg';
        const post = {
            id: 'p1',
            ownerId: 'student-id',
            exerciseId: 'e1',
            courseId: 'teacher-id',
        };

        const saveReport = () => {
            fs.mkdirSync(path.join(tmpDir, 'reports'), { recursive: true });
            fs.mkdirSync(path.join(tmpDir, 'images'), { recursive: true });
            fs.writeFileSync(path.join(tmpDir, 'images', IMAGE), Buffer.from([0xff, 0xd8]));
            fs.writeFileSync(
                path.join(tmpDir, 'reports', 'p1.json'),
                JSON.stringify({
                    version: 1,
                    average_score: 45.7,
                    sides: [
                        {
                            side: 'left',
                            label: 'Video trái',
                            score: 45.7,
                            raw_distance: 11.7,
                            report: { segments: [{ index: 1, image: IMAGE }, { index: 2, image: null }] },
                        },
                    ],
                }),
            );
        };

        it('chủ bài xem được báo cáo, ảnh có đường dẫn đầy đủ', async () => {
            saveReport();
            prisma.user.findFirst.mockResolvedValue(student);
            prisma.post.findUnique.mockResolvedValue(post);

            const report = await service.getGradingReport('st', 'p1');

            const segments = report.sides[0].report.segments;
            expect(segments[0].image_url).toBe(`http://api/it4788/grading_images/${IMAGE}`);
            expect(segments[1].image_url).toBe('');
            expect(report.average_score).toBe(45.7);
        });

        it('GV của khóa học xem được báo cáo', async () => {
            saveReport();
            prisma.user.findFirst.mockResolvedValue(teacher);
            prisma.block.findFirst.mockResolvedValue(null);
            prisma.post.findUnique.mockResolvedValue(post);

            const report = await service.getGradingReport('tt', 'p1');
            expect(report.sides).toHaveLength(1);
        });

        it('người lạ không xem được báo cáo', async () => {
            saveReport();
            prisma.user.findFirst.mockResolvedValue({ ...student, id: 'stranger' });
            prisma.post.findUnique.mockResolvedValue(post);
            expect(await code(service.getGradingReport('st', 'p1'))).toBe(ResponseCode.NOT_ACCESS);
        });

        it('bài chưa có báo cáo (chấm kiểu cũ) trả NO_DATA', async () => {
            prisma.user.findFirst.mockResolvedValue(student);
            prisma.post.findUnique.mockResolvedValue(post);
            expect(await code(service.getGradingReport('st', 'p1'))).toBe(ResponseCode.NO_DATA);
        });

        it('trả ảnh jpeg khi tên đúng, 404 khi sai tên hoặc không có', async () => {
            saveReport();
            const file = service.getReportImage(IMAGE);
            expect(file.getHeaders().type).toBe('image/jpeg');
            const chunks: Buffer[] = [];
            for await (const chunk of file.getStream()) {
                chunks.push(Buffer.from(chunk as Buffer));
            }
            expect([...Buffer.concat(chunks)]).toEqual([0xff, 0xd8]);
            expect(() => service.getReportImage('../reports/p1.json')).toThrow('Image not found');
            expect(() =>
                service.getReportImage('33333333-3333-4333-8333-333333333333.jpg'),
            ).toThrow('Image not found');
        });
    });

    describe('getGradingResult', () => {
        it('người lạ không tải được file kết quả', async () => {
            prisma.user.findFirst.mockResolvedValue({ ...student, id: 'stranger' });
            prisma.post.findUnique.mockResolvedValue({
                id: 'p1',
                ownerId: 'student-id',
                exerciseId: 'e1',
                courseId: 'teacher-id',
                gradingResultFile: 'p1.zip',
            });
            expect(await code(service.getGradingResult('st', 'p1'))).toBe(ResponseCode.NOT_ACCESS);
        });

        it('GV của khóa học tải được file kết quả', async () => {
            fs.writeFileSync(path.join(tmpDir, 'p1.zip'), Buffer.from([0x50, 0x4b, 3, 4]));
            prisma.user.findFirst.mockResolvedValue(teacher);
            prisma.block.findFirst.mockResolvedValue(null);
            prisma.post.findUnique.mockResolvedValue({
                id: 'p1',
                ownerId: 'student-id',
                exerciseId: 'e1',
                courseId: 'teacher-id',
                gradingResultFile: 'p1.zip',
            });

            const file = await service.getGradingResult('tt', 'p1');
            expect(file.getHeaders().type).toBe('application/zip');
            const chunks: Buffer[] = [];
            for await (const chunk of file.getStream()) {
                chunks.push(Buffer.from(chunk as Buffer));
            }
            expect(Buffer.concat(chunks).subarray(0, 2).toString()).toBe('PK');
        });

        it('chưa có file trả về NO_DATA', async () => {
            prisma.user.findFirst.mockResolvedValue(student);
            prisma.post.findUnique.mockResolvedValue({
                id: 'p1',
                ownerId: 'student-id',
                gradingResultFile: null,
            });
            expect(await code(service.getGradingResult('st', 'p1'))).toBe(ResponseCode.NO_DATA);
        });
    });
});

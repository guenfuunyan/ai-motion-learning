import { Test, TestingModule } from '@nestjs/testing';
import { PostsService } from '../../src/posts/posts.service.ts';
import { PrismaService } from '../../src/prisma/prisma.service.ts';
import { ResponseCode } from '../../src/enums/response-code.enum.ts';
import { MediaService } from '../../src/posts/media.service';
import { EventsGateway } from '../../src/events/events.gateway.ts';
import { SearchService } from '../../src/search/search.service.ts';

const teacher = { id: 'gv-1', role: 'GV', token: 't-gv' };
const otherTeacher = { id: 'gv-2', role: 'GV', token: 't-gv2' };
const student = { id: 'hv-1', role: 'HV', token: 't-hv' };
const submission = { id: 'sub-1', ownerId: 'hv-1', exerciseId: 'ex-1' };
const exercise = { id: 'ex-1', ownerId: 'gv-1', exerciseId: null };
const normalPost = { id: 'p-1', ownerId: 'gv-1', exerciseId: null };

const mockPrisma = {
    $transaction: jest.fn(),
    user: { findFirst: jest.fn() },
    post: { findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    comment: { deleteMany: jest.fn() },
};

describe('PostsService - regradePost', () => {
    let service: PostsService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                PostsService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: MediaService, useValue: { uploadFile: jest.fn() } },
                { provide: EventsGateway, useValue: { sendToUser: jest.fn() } },
                { provide: SearchService, useValue: {} },
            ],
        }).compile();
        service = module.get(PostsService);
        jest.clearAllMocks();
        mockPrisma.$transaction.mockImplementation((callback) => callback(mockPrisma));
        // client mode: regrade only queues the post, no media server call (env may say "server")
        process.env.GRADING_MODE = 'client';
        mockPrisma.post.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
            Promise.resolve([submission, exercise, normalPost].find((p) => p.id === where.id) ?? null),
        );
    });

    const touchedNothing = () => {
        expect(mockPrisma.comment.deleteMany).not.toHaveBeenCalled();
        expect(mockPrisma.post.update).not.toHaveBeenCalled();
    };

    it('học viên không được chấm lại', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(student);
        await expect(service.regradePost('t-hv', 'sub-1')).rejects.toMatchObject({ code: ResponseCode.NOT_ACCESS });
        touchedNothing();
    });

    it('GV khác (không phải chủ bài mẫu) không được chấm lại', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(otherTeacher);
        await expect(service.regradePost('t-gv2', 'sub-1')).rejects.toMatchObject({ code: ResponseCode.NOT_ACCESS });
        touchedNothing();
    });

    it('bài không phải bài nộp → INVALID_PARAMETER_VALUE, không đổi trạng thái', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(teacher);
        await expect(service.regradePost('t-gv', 'p-1')).rejects.toMatchObject({
            code: ResponseCode.INVALID_PARAMETER_VALUE,
        });
        touchedNothing();
    });

    it('chủ bài mẫu chấm lại bài nộp thành công', async () => {
        mockPrisma.user.findFirst.mockResolvedValue(teacher);
        await expect(service.regradePost('t-gv', 'sub-1')).resolves.toEqual({});
        expect(mockPrisma.comment.deleteMany).toHaveBeenCalledTimes(1);
        expect(mockPrisma.post.update).toHaveBeenCalledTimes(1);
    });

    it('server mode atomically claims a submission only once for concurrent requests', async () => {
        process.env.GRADING_MODE = 'server';
        mockPrisma.user.findFirst.mockResolvedValue(teacher);
        mockPrisma.post.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
        const trigger = jest.spyOn(service, 'triggerPoseGrading').mockResolvedValue(undefined);
        await Promise.all([service.regradePost('t-gv', 'sub-1'), service.regradePost('t-gv', 'sub-1')]);
        expect(trigger).toHaveBeenCalledTimes(1);
        expect(mockPrisma.comment.deleteMany).toHaveBeenCalledTimes(1);
        expect(mockPrisma.post.updateMany).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'sub-1', isLocked: false, gradingStatus: { in: ['NONE', 'PENDING', 'FAILED'] } },
        }));
    });
});

import { notifyServerGradingResult } from '../../src/grading/grading-notification.ts';
import type { PrismaService } from '../../src/prisma/prisma.service.ts';
import type { EventsGateway } from '../../src/events/events.gateway.ts';

describe('server grading realtime update', () => {
    const post = { id: 'submission', ownerId: 'student', courseId: 'teacher', exerciseId: 'exercise', isLocked: false };

    function dependencies(teacher: { id: string } | null) {
        const prisma = {
            user: { findFirst: jest.fn().mockResolvedValue(teacher), findUnique: jest.fn().mockResolvedValue({ username: 'Student' }) },
            pushSetting: { findUnique: jest.fn().mockResolvedValue({ notificationOn: 0, video: 0 }) },
        };
        const gateway = { sendToUser: jest.fn().mockResolvedValue(undefined), sendPushNotification: jest.fn() };
        return { prisma, gateway, run: (locked = false) => notifyServerGradingResult(
            prisma as unknown as PrismaService, gateway as unknown as EventsGateway,
            { ...post, isLocked: locked }, 'DONE', '46.89',
        ) };
    }

    it('updates only the owner and an authorized course teacher, even if push notifications are disabled', async () => {
        const { prisma, gateway, run } = dependencies({ id: 'teacher' });
        await run();
        expect(prisma.user.findFirst).toHaveBeenCalledWith({ where: {
            id: 'teacher', role: 'GV', status: 'ACTIVE',
            blocks: { none: { blockedId: 'student' } },
            blockedBy: { none: { blockerId: 'student' } },
        }, select: { id: true } });
        expect(gateway.sendToUser.mock.calls).toEqual([
            ['student', 'post_updated', { postId: 'submission', type: 'comment' }],
            ['teacher', 'post_updated', { postId: 'submission', type: 'comment' }],
        ]);
        expect(gateway.sendPushNotification).not.toHaveBeenCalled();
    });

    it('does not notify a teacher who fails the authorization query', async () => {
        const { gateway, run } = dependencies(null);
        await run();
        expect(gateway.sendToUser).toHaveBeenCalledTimes(1);
        expect(gateway.sendToUser).toHaveBeenCalledWith('student', 'post_updated', { postId: 'submission', type: 'comment' });
    });

    it('does not publish a locked post', async () => {
        const { gateway, run } = dependencies({ id: 'teacher' });
        await run(true);
        expect(gateway.sendToUser).not.toHaveBeenCalled();
    });
});

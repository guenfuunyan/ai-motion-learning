import { Logger } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.ts';
import type { EventsGateway } from '../events/events.gateway.ts';
import { GRADING_STATUS } from './grading-mode.ts';
import type { Post } from '@prisma/client';

const logger = new Logger('GradingNotification');

/** The server has committed the grading state and system comment before calling this. */
export async function notifyServerGradingResult(
    prisma: PrismaService,
    eventsGateway: EventsGateway | undefined,
    post: Pick<Post, 'id' | 'ownerId' | 'courseId' | 'exerciseId' | 'isLocked'>,
    outcome: typeof GRADING_STATUS.DONE | typeof GRADING_STATUS.FAILED,
    score?: string,
): Promise<void> {
    if (post.isLocked) return;
    let teacherId: string | null = null;
    try {
        if (post.exerciseId && post.courseId && post.courseId !== post.ownerId) {
            const teacher = await prisma.user.findFirst({
                where: {
                    id: post.courseId,
                    role: 'GV',
                    status: 'ACTIVE',
                    blocks: { none: { blockedId: post.ownerId } },
                    blockedBy: { none: { blockerId: post.ownerId } },
                },
                select: { id: true },
            });
            teacherId = teacher?.id ?? null;
        }
    } catch (error) {
        logger.warn(`Could not authorize teacher grading update (${post.id}): ${String(error)}`);
    }

    try {
        const recipients = teacherId ? [post.ownerId, teacherId] : [post.ownerId];
        await Promise.all(recipients.map((id) => eventsGateway?.sendToUser(id, 'post_updated', {
            postId: post.id,
            type: 'comment',
        })));
    } catch (error) {
        logger.warn(`Could not publish grading update (${post.id}): ${String(error)}`);
    }

    await notifyGradingResult(prisma, eventsGateway, { ...post, courseId: teacherId }, outcome, score);
}

/** Tạo thông báo cho một người theo cài đặt `video` của họ rồi đẩy qua socket. */
async function pushToUser(
    prisma: PrismaService,
    eventsGateway: EventsGateway | undefined,
    userId: string,
    type: string,
    objectId: string,
    title: string,
): Promise<void> {
    const where = { userId };
    const setting =
        (await prisma.pushSetting.findUnique({ where })) ??
        (await prisma.pushSetting.upsert({ where, create: where, update: {} }));
    if (setting.notificationOn !== 1 || setting.video !== 1) {
        return;
    }

    const notification = await prisma.notification.create({
        data: { ...where, type, objectId, title, groupType: 1, isRead: false },
    });

    eventsGateway?.sendPushNotification(userId, {
        type: notification.type,
        object_id: notification.objectId,
        title: notification.title,
        notificationId: notification.id,
        created: notification.createdAt.toISOString(),
        avatar: notification.avatar ?? 'app_icon',
        group: notification.groupType.toString(),
        read: '0',
    });
}

/**
 * Báo cho chủ bài nộp (HV) và giáo viên của khóa (`courseId`) biết bài đã chấm xong (DONE, kèm điểm)
 * hoặc chấm lỗi (FAILED), theo cài đặt `video` của từng người.
 * Không bao giờ ném lỗi: thông báo hỏng không được làm hỏng việc chấm điểm.
 */
export async function notifyGradingResult(
    prisma: PrismaService,
    eventsGateway: EventsGateway | undefined,
    post: { id: string; ownerId: string; courseId?: string | null },
    outcome: typeof GRADING_STATUS.DONE | typeof GRADING_STATUS.FAILED,
    score?: string,
): Promise<void> {
    try {
        const done = outcome === GRADING_STATUS.DONE;
        const type = done ? 'post_graded' : 'post_grading_failed';
        await pushToUser(
            prisma,
            eventsGateway,
            post.ownerId,
            type,
            post.id,
            done ? 'Bài nộp của bạn đã được chấm điểm' : 'Chấm điểm bài nộp của bạn không thành công',
        );

        if (post.courseId && post.courseId !== post.ownerId) {
            const student = await prisma.user.findUnique({
                where: { id: post.ownerId },
                select: { username: true },
            });
            const name = student?.username || 'Học viên';
            await pushToUser(
                prisma,
                eventsGateway,
                post.courseId,
                type,
                post.id,
                done
                    ? score
                        ? `${name} đã nộp bài, AI chấm ${score} điểm`
                        : `Bài nộp của ${name} đã được chấm điểm`
                    : `Chấm điểm bài nộp của ${name} không thành công`,
            );
        }
    } catch {
        logger.warn(`Could not create or publish grading notification (${outcome}) for ${post.id}`);
    }
}

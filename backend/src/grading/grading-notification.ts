import { Logger } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.ts';
import type { EventsGateway } from '../events/events.gateway.ts';
import { GRADING_STATUS } from './grading-mode.ts';

const logger = new Logger('GradingNotification');

/**
 * Báo cho chủ bài nộp biết bài đã chấm xong (DONE) hoặc chấm lỗi (FAILED), theo cài đặt `video` của họ.
 * Không bao giờ ném lỗi: thông báo hỏng không được làm hỏng việc chấm điểm.
 */
export async function notifyGradingResult(
    prisma: PrismaService,
    eventsGateway: EventsGateway | undefined,
    post: { id: string; ownerId: string },
    outcome: typeof GRADING_STATUS.DONE | typeof GRADING_STATUS.FAILED,
): Promise<void> {
    try {
        const where = { userId: post.ownerId };
        const setting =
            (await prisma.pushSetting.findUnique({ where })) ??
            (await prisma.pushSetting.upsert({ where, create: where, update: {} }));
        if (setting.notificationOn !== 1 || setting.video !== 1) {
            return;
        }

        const done = outcome === GRADING_STATUS.DONE;
        const notification = await prisma.notification.create({
            data: {
                ...where,
                type: done ? 'post_graded' : 'post_grading_failed',
                objectId: post.id,
                title: done
                    ? 'Bài nộp của bạn đã được chấm điểm'
                    : 'Chấm điểm bài nộp của bạn không thành công',
                groupType: 1,
                isRead: false,
            },
        });

        eventsGateway?.sendPushNotification(post.ownerId, {
            type: notification.type,
            object_id: notification.objectId,
            title: notification.title,
            notificationId: notification.id,
            created: notification.createdAt.toISOString(),
            avatar: notification.avatar ?? 'app_icon',
            group: notification.groupType.toString(),
            read: '0',
        });
    } catch {
        logger.warn(`Could not create or publish grading notification (${outcome}) for ${post.id}`);
    }
}

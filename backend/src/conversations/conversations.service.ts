import { Injectable, Inject, forwardRef } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.ts';
import { User, Conversation, Message, Prisma } from '@prisma/client';
import { EventsGateway } from '../events/events.gateway.ts';
import { UserStatus } from '../enums/users.enum.ts';
import { IConversationQuery, IConversationCommand } from './conversations.interfaces.ts';
import { ApiException } from '../common/exceptions/api.exception.ts';
import { ResponseCode } from '../enums/response-code.enum.ts';

// Thông báo "đã gửi tin nhắn" được tạo ngay sau khi lưu tin; quá khoảng này thì không coi là của tin đó.
const MESSAGE_NOTIFICATION_WINDOW_MS = 10_000;

@Injectable()
export class ConversationsService implements IConversationQuery, IConversationCommand {
    constructor(
        private readonly prisma: PrismaService,
        @Inject(forwardRef(() => EventsGateway))
        private readonly eventsGateway: EventsGateway,
    ) {}

    async getListConversation(user: User, index: number, count: number) {
        const conversations = await this.prisma.conversation.findMany({
            where: {
                OR: [{ partnerAId: user.id }, { partnerBId: user.id }],
                isDeleted: false,
            },
            include: {
                partnerA: true,
                partnerB: true,
            },
            orderBy: {
                createdAt: 'desc',
            },
            skip: index,
            take: count,
        });

        const numNewMessageCount = await this.prisma.message.groupBy({
            by: ['conversationId'],
            where: {
                receiverId: user.id,
                isRead: false,
                isDeleted: false,
            },
            _count: { _all: true },
        });
        const unreadByConversation = new Map(numNewMessageCount.map((item) => [item.conversationId, item._count._all]));

        const data = await Promise.all(
            conversations.map(async (conv) => {
                const partner = conv.partnerAId === user.id ? conv.partnerB : conv.partnerA;

                const lastMessage = await this.prisma.message.findFirst({
                    where: { conversationId: conv.id, isDeleted: false },
                    orderBy: { createdAt: 'desc' },
                });

                return {
                    id: conv.id,
                    partner: {
                        id: partner?.id ?? '',
                        username: partner?.username ?? '',
                        avatar: partner?.avatar ?? '',
                    },
                    lastmessage: lastMessage
                        ? {
                              message: lastMessage.content ?? '',
                              created: lastMessage.createdAt.toISOString(),
                              unread: lastMessage.isRead ? '0' : '1',
                              senderId: lastMessage.senderId,
                          }
                        : null,
                    created: conv.createdAt.toISOString(),
                    numNewMessage: (unreadByConversation.get(conv.id) ?? 0).toString(),
                };
            }),
        );

        return {
            data,
            numNewMessage: numNewMessageCount.length.toString(),
        };
    }

    async getConversation(
        user: User,
        index: number,
        count: number,
        partnerId?: string,
        conversationId?: string,
        latest = false,
    ) {
        let conversation: (Conversation & { partnerA: User; partnerB: User }) | null = null;

        if (conversationId) {
            conversation = await this.prisma.conversation.findUnique({
                where: { id: conversationId },
                include: { partnerA: true, partnerB: true },
            });
            if (conversation?.isDeleted) {
                conversation = null;
            }
        } else if (partnerId) {
            conversation = await this.prisma.conversation.findFirst({
                where: {
                    OR: [
                        { partnerAId: user.id, partnerBId: partnerId },
                        { partnerAId: partnerId, partnerBId: user.id },
                    ],
                    isDeleted: false,
                },
                include: { partnerA: true, partnerB: true },
            });
        }

        if (!conversation) {
            throw new ApiException(ResponseCode.NO_DATA, 'Conversation not found');
        }

        if (conversation.partnerAId !== user.id && conversation.partnerBId !== user.id) {
            throw new ApiException(ResponseCode.NO_DATA, 'Conversation not found');
        }

        const partner =
            conversation.partnerAId === user.id ? conversation.partnerB : conversation.partnerA;

        let isBlocked = false;
        if (partner) {
            const block = await this.prisma.block.findFirst({
                where: {
                    OR: [
                        { blockerId: user.id, blockedId: partner.id },
                        { blockerId: partner.id, blockedId: user.id },
                    ],
                },
            });
            isBlocked = !!block;
        }

        const messages = await this.prisma.message.findMany({
            where: { conversationId: conversation.id, isDeleted: false },
            orderBy: latest
                ? [{ createdAt: 'desc' }, { id: 'desc' }]
                : { createdAt: 'asc' },
            skip: index,
            take: count,
            include: { sender: true, receiver: true },
        });

        return {
            conversation: {
                id: conversation.id,
                partner: {
                    id: partner?.id ?? '',
                    username: partner?.username ?? '',
                    avatar: partner?.avatar ?? '',
                },
                isBlocked: isBlocked ? '1' : '0',
            },
            data: messages.map((m) => ({
                messageId: m.id,
                message: m.content ?? '',
                unread: m.isRead ? '0' : '1',
                created: m.createdAt.toISOString(),
                sender: {
                    id: m.sender?.id ?? '',
                    username: m.sender?.username ?? '',
                    avatar: m.sender?.avatar ?? '',
                },
            })),
        };
    }

    async setReadMessage(user: User, partnerId?: string, conversationId?: string) {
        const conversation = await this.findConversation(user, partnerId, conversationId);

        if (!conversation) {
            throw new ApiException(ResponseCode.NO_DATA, 'Conversation not found');
        }

        await this.prisma.message.updateMany({
            where: {
                conversationId: conversation.id,
                receiverId: user.id,
                isRead: false,
            },
            data: { isRead: true },
        });

        return {};
    }

    async deleteMessage(user: User, messageId: string) {
        if (user.status === UserStatus.LOCKED) {
            throw new ApiException(ResponseCode.ACCOUNT_LOCKED, 'Account is locked');
        }
        const message = await this.prisma.message.findUnique({
            where: { id: messageId },
        });

        if (!message) {
            throw new ApiException(ResponseCode.NO_DATA, 'Message not found');
        }

        if (message.senderId !== user.id) {
            throw new ApiException(
                ResponseCode.NOT_ACCESS,
                'You can only delete your own messages',
            );
        }

        const receiverId = message.senderId === user.id ? message.receiverId : message.senderId;
        const receiver = await this.prisma.user.findUnique({ where: { id: receiverId } });

        await this.prisma.message.update({
            where: { id: messageId },
            data: { isDeleted: true, content: '' },
        });

        await this.removeMessageNotification(message);

        const payload = {
            sender: {
                id: user.id,
                name: user.username ?? '',
                avatar: user.avatar ?? '',
            },
            receiver: {
                id: receiver?.id ?? receiverId,
                name: receiver?.username ?? '',
                avatar: receiver?.avatar ?? '',
            },
            message_id: messageId,
            content: '',
            created: message.createdAt.toISOString(),
        };
        this.eventsGateway.emitDeleteMessage(receiverId, payload);
        // Người xóa cũng nhận sự kiện để các tab/thiết bị của họ tải lại "tin cuối" của danh sách hội thoại.
        this.eventsGateway.emitDeleteMessage(user.id, payload);

        return {};
    }

    /**
     * Thông báo tin nhắn không lưu id tin nên tìm theo thời điểm: thông báo đầu tiên của người gửi trong
     * hội thoại, tạo từ lúc lưu tin đến trước tin kế tiếp của cùng người gửi. Lỗi ở đây không làm hỏng việc xóa tin.
     */
    private async removeMessageNotification(message: Message): Promise<void> {
        try {
            const next = await this.prisma.message.findFirst({
                where: {
                    conversationId: message.conversationId,
                    senderId: message.senderId,
                    createdAt: { gt: message.createdAt },
                },
                orderBy: { createdAt: 'asc' },
                select: { createdAt: true },
            });
            const windowEnd = new Date(
                message.createdAt.getTime() + MESSAGE_NOTIFICATION_WINDOW_MS,
            );
            const notification = await this.prisma.notification.findFirst({
                where: {
                    userId: message.receiverId,
                    actorId: message.senderId,
                    type: 'message',
                    objectId: message.conversationId,
                    createdAt: {
                        gte: message.createdAt,
                        lt: next && next.createdAt < windowEnd ? next.createdAt : windowEnd,
                    },
                },
                orderBy: { createdAt: 'asc' },
                select: { id: true },
            });
            if (notification) {
                await this.prisma.notification.delete({ where: { id: notification.id } });
            }
        } catch (error) {
            console.error('Lỗi khi xóa thông báo của tin nhắn đã xóa', error);
        }
    }

    async deleteConversation(user: User, partnerId?: string, conversationId?: string) {
        await this.runSerializableTransaction(async (tx) => {
            const conversation = await this.findConversation(user, partnerId, conversationId, tx);
            if (!conversation) {
                throw new ApiException(ResponseCode.NO_DATA, 'Conversation not found');
            }
            await tx.conversation.update({
                where: { id: conversation.id },
                data: { isDeleted: true },
            });
            await tx.message.updateMany({
                where: { conversationId: conversation.id },
                data: { isDeleted: true },
            });
        });

        return {};
    }

    async setSendMessage(
        user: User,
        messageContent: string,
        partnerId?: string,
        conversationId?: string,
    ) {
        if (user.status === UserStatus.LOCKED) {
            throw new ApiException(ResponseCode.ACCOUNT_LOCKED, 'Account is locked');
        }
        const { savedMessage, receiver, receiverId, savedConversationId } = await this.runSerializableTransaction(async (tx) => {
            let conversation = await this.findConversation(user, partnerId, conversationId, tx);

            if (!conversation && (conversationId || !partnerId)) {
                throw new ApiException(ResponseCode.NO_DATA, 'Conversation not found');
            }

            const requestedReceiverId = conversation
                ? (conversation.partnerAId === user.id ? conversation.partnerBId : conversation.partnerAId)
                : partnerId!;
            const receiver = await tx.user.findUnique({ where: { id: requestedReceiverId } });
            if (!receiver || receiver.status === UserStatus.LOCKED) {
                throw new ApiException(ResponseCode.NO_DATA, 'Partner not found');
            }
            const receiverId = receiver.id;
            const isBlocked = await tx.block.findFirst({
                where: {
                    OR: [
                        { blockerId: user.id, blockedId: receiverId },
                        { blockerId: receiverId, blockedId: user.id },
                    ],
                },
            });
            if (isBlocked) {
                throw new ApiException(ResponseCode.NOT_ACCESS, 'Cannot send message to this user');
            }

            if (!conversation) {
                const existingConversation = await tx.conversation.findFirst({
                    where: {
                        OR: [
                            { partnerAId: user.id, partnerBId: receiverId },
                            { partnerAId: receiverId, partnerBId: user.id },
                        ],
                    },
                });

                if (existingConversation) {
                    conversation = await tx.conversation.update({
                        where: { id: existingConversation.id },
                        data: { isDeleted: false },
                    });
                } else {
                    const [partnerAId, partnerBId] = [user.id, receiverId].sort();
                    conversation = await tx.conversation.create({
                        data: {
                            partnerAId,
                            partnerBId,
                        },
                    });
                }
            }

            const savedMessage = await tx.message.create({
                data: {
                    conversationId: conversation.id,
                    senderId: user.id,
                    receiverId: receiverId,
                    content: messageContent,
                    isRead: false,
                },
            });
            return { savedMessage, receiver, receiverId, savedConversationId: conversation.id };
        }, true);

        this.eventsGateway.sendNewMessage(receiverId, {
            sender: {
                id: user.id,
                name: user.username ?? '',
                avatar: user.avatar ?? '',
            },
            receiver: {
                id: receiver?.id ?? receiverId,
                name: receiver?.username ?? '',
                avatar: receiver?.avatar ?? '',
            },
            message_id: savedMessage.id,
            content: savedMessage.content ?? '',
            created: savedMessage.createdAt.toISOString(),
        });

        try {
            let pushSetting = await this.prisma.pushSetting.findUnique({
                where: { userId: receiverId },
            });
            if (!pushSetting) {
                pushSetting = await this.prisma.pushSetting.upsert({
                    where: { userId: receiverId },
                    update: {},
                    create: { userId: receiverId },
                });
            }
            const canSend = pushSetting && pushSetting.notificationOn === 1;

            if (canSend) {
                const notification = await this.prisma.notification.create({
                    data: {
                        userId: receiverId,
                        actorId: user.id,
                        type: 'message',
                        objectId: savedMessage.conversationId,
                        title: `${user.username || 'Người dùng'} đã gửi tin nhắn cho bạn`,
                        avatar: user.avatar,
                        groupType: 1,
                        isRead: false,
                    },
                });

                this.eventsGateway.sendPushNotification(receiverId, {
                    type: notification.type,
                    object_id: notification.objectId,
                    title: notification.title,
                    notificationId: notification.id,
                    created: notification.createdAt.toISOString(),
                    avatar: notification.avatar,
                    group: notification.groupType.toString(),
                    read: '0',
                });
            }
        } catch (error) {
            console.error('Lỗi khi gửi thông báo tin nhắn', error);
        }

        return {
            messageId: savedMessage.id,
            conversationId: savedConversationId,
            createdAt: savedMessage.createdAt.toISOString(),
        };
    }

    private async runSerializableTransaction<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>, retryUnique = false): Promise<T> {
        for (let attempt = 0; ; attempt++) {
            try {
                return await this.prisma.$transaction(operation, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
            } catch (error) {
                const retryable = error instanceof Prisma.PrismaClientKnownRequestError &&
                    (error.code === 'P2034' || (retryUnique && error.code === 'P2002'));
                if (!retryable || attempt >= 4) throw error;
            }
        }
    }

    private async findConversation(user: User, partnerId?: string, conversationId?: string, db: Prisma.TransactionClient = this.prisma) {
        if (conversationId) {
            return db.conversation.findFirst({
                where: {
                    id: conversationId,
                    isDeleted: false,
                    OR: [{ partnerAId: user.id }, { partnerBId: user.id }],
                },
            });
        }

        if (partnerId) {
            return db.conversation.findFirst({
                where: {
                    OR: [
                        { partnerAId: user.id, partnerBId: partnerId },
                        { partnerAId: partnerId, partnerBId: user.id },
                    ],
                    isDeleted: false,
                },
            });
        }

        return null;
    }
}

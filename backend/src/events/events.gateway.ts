import {
    WebSocketGateway,
    WebSocketServer,
    OnGatewayConnection,
    OnGatewayDisconnect,
    OnGatewayInit,
    SubscribeMessage,
    MessageBody,
    ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service.ts';
import { ConversationsService } from '../conversations/conversations.service.ts';
import { UserStatus } from '../enums/users.enum.ts';
import fetch from 'node-fetch';
import { SYSTEM_BOT_USER_ID } from '../common/constants/system-bot.ts';
import { corsOrigin } from '../common/cors.ts';

export type PostUpdateType = 'like' | 'comment';

@WebSocketGateway({
    cors: {
        origin: corsOrigin,
    },
})
export class EventsGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
    @WebSocketServer()
    server: Server;

    private logger: Logger = new Logger('EventsGateway');

    private connectedUsers = new Map<string, Set<string>>();
    private socketToUserId = new Map<string, string>();
    private socketTokens = new Map<string, string>();
    private socketLastActive = new Map<string, number>();

    constructor(
        private prisma: PrismaService,
        private moduleRef: ModuleRef,
    ) {}

    private get conversationsService(): ConversationsService {
        return this.moduleRef.get(ConversationsService, { strict: false });
    }

    afterInit(_server: Server) {
        this.logger.log('EventsGateway initialized');
    }

    async handleConnection(client: Socket, ..._args: any[]) {
        this.logger.log(`Client connected: ${client.id}`);
        const token =
            client.handshake.auth?.token || client.handshake.query.token;

        if (typeof token !== 'string' || !token) {
            client.emit('connection_error', { message: 'Not authenticated' });
            client.disconnect(true);
            return;
        }

        let user: { id: string; status: UserStatus } | null;
        try {
            user = await this.prisma.user.findFirst({
                where: { token },
                select: { id: true, status: true },
            });
        } catch {
            this.logger.warn(`Authentication lookup failed for socket ${client.id}`);
            if (client.connected) {
                client.emit('connection_error', { message: 'Authentication unavailable' });
                client.disconnect(true);
            }
            return;
        }

        if (!client.connected) return;

        if (!user || user.id === SYSTEM_BOT_USER_ID || user.status === UserStatus.LOCKED) {
            client.emit('connection_error', { message: 'Not authenticated' });
            client.disconnect(true);
            return;
        }

        const userSockets = this.connectedUsers.get(user.id) ?? new Set<string>();
        userSockets.add(client.id);
        this.connectedUsers.set(user.id, userSockets);
        this.socketToUserId.set(client.id, user.id);
        this.socketTokens.set(client.id, token);
        this.socketLastActive.set(client.id, Date.now());
        client.emit('authenticated');

        try {
            await this.prisma.user.update({
                where: { id: user.id },
                data: { online: true },
            });
        } catch {
            this.logger.warn(`Could not update online status for socket ${client.id}`);
        }
    }

    async handleDisconnect(client: Socket) {
        this.logger.log(`Client disconnected: ${client.id}`);
        const userId = this.socketToUserId.get(client.id);
        this.socketToUserId.delete(client.id);
        this.socketTokens.delete(client.id);
        this.socketLastActive.delete(client.id);

        if (userId) {
            const userSockets = this.connectedUsers.get(userId);
            userSockets?.delete(client.id);
            if (!userSockets || userSockets.size === 0) {
                this.connectedUsers.delete(userId);
                try {
                    await this.prisma.user.update({
                        where: { id: userId },
                        data: { online: false },
                    });
                } catch {
                    this.logger.warn(`Could not update offline status for socket ${client.id}`);
                }
            }
        }
    }

    @SubscribeMessage('available')
    handleAvailable(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
        if (this.socketToUserId.has(client.id)) this.socketLastActive.set(client.id, Date.now());
    }

    @SubscribeMessage('disconnect')
    handleDisconnectEvent(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
        client.disconnect();
    }

    @SubscribeMessage('joinchat')
    async handleJoinChat(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
        const conversationId = data?.conversationId || data?.data?.conversationId;
        if (conversationId) {
            const user = await this.authenticateSocket(client);
            if (!user) return;
            const userId = user.id;

            const conversation = await this.prisma.conversation.findFirst({
                where: {
                    id: conversationId,
                    isDeleted: false,
                    OR: [{ partnerAId: userId }, { partnerBId: userId }],
                },
            });
            if (!client.connected || this.socketToUserId.get(client.id) !== userId) return;

            if (!conversation) {
                client.emit('connection_error', {
                    message: 'Conversation not found or not accessible',
                });
                return;
            }
            await client.join(`room_${conversationId}`);
        }
    }

    @SubscribeMessage('send')
    async handleSend(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
        try {
            const user = await this.authenticateSocket(client);
            if (!user) return;
            await this.conversationsService.setSendMessage(
                user,
                data?.message || data?.data?.message,
                data?.partnerId || data?.data?.partnerId,
                data?.conversationId || data?.data?.conversationId,
            );
        } catch (error: any) {
            client.emit('connection_error', { message: error.message || 'Cannot send message' });
        }
    }

    @SubscribeMessage('deletemessage')
    async handleDeleteMessage(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
        const messageId = data?.messageId || data?.data?.messageId;
        if (!messageId) {
            return;
        }

        try {
            const user = await this.authenticateSocket(client);
            if (!user) return;
            await this.conversationsService.deleteMessage(user, messageId);
        } catch (error: any) {
            client.emit('connection_error', { message: error.message || 'Cannot delete message' });
        }
    }

    @SubscribeMessage('reconnecting')
    async handleReconnecting(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
        const token = this.socketTokens.get(client.id);
        if (data?.token !== undefined && data.token !== token) {
            client.emit('reconnect_attempt');
            return;
        }
        const user = await this.authenticateSocket(client);
        if (user) this.socketLastActive.set(client.id, Date.now());
    }

    private async authenticateSocket(client: Socket) {
        const userId = this.socketToUserId.get(client.id);
        const token = this.socketTokens.get(client.id);
        try {
            const user = token && userId ? await this.prisma.user.findFirst({ where: { id: userId, token } }) : null;
            if (!client.connected || this.socketToUserId.get(client.id) !== userId) return null;
            if (user && user.status === UserStatus.ACTIVE) return user;
        } catch {
            this.logger.warn(`Authentication lookup failed for socket ${client.id}`);
        }
        client.emit('connection_error', { message: 'Not authenticated' });
        client.disconnect(true);
        return null;
    }

    // Đăng nhập ở máy khác: báo ngay cho các socket còn giữ token cũ để máy đó tự đăng xuất.
    public notifyLoggedInElsewhere(userId: string, currentToken: string) {
        for (const socketId of this.connectedUsers.get(userId) ?? []) {
            if (this.socketTokens.get(socketId) !== currentToken) {
                this.server.to(socketId).emit('logged_in_elsewhere', {});
            }
        }
    }

    public async sendToUser(userId: string, event: string, data: any) {
        const socketIds = this.connectedUsers.get(userId);
        if (socketIds && socketIds.size > 0) {
            try {
                const user = await this.prisma.user.findFirst({ where: { id: userId }, select: { token: true, status: true } });
                if (!user?.token || user.status !== UserStatus.ACTIVE) return;
                for (const socketId of this.connectedUsers.get(userId) ?? []) {
                    if (this.socketToUserId.get(socketId) === userId && this.socketTokens.get(socketId) === user.token) {
                        this.server.to(socketId).emit(event, data);
                    }
                }
            } catch {
                this.logger.warn(`Could not authorize socket event ${event}`);
            }
        } else {
            this.logger.warn(`User ${userId} is not connected, cannot send event ${event}`);
        }
    }

    public sendNewMessage(receiverId: string, messagePayload: any) {
        this.sendToUser(receiverId, 'onmessage', messagePayload);
    }

    async publishPostUpdate(postId: string, type: PostUpdateType, actorId: string): Promise<void> {
        const connectedIds = [...this.connectedUsers.keys()];
        if (!connectedIds.length) return;

        const post = await this.prisma.post.findUnique({
            where: { id: postId, isLocked: false, owner: { status: { not: UserStatus.LOCKED } } },
            select: { ownerId: true },
        });
        if (!post) return;

        // Comments by blocked accounts are hidden by get_comment. Likes expose only an aggregate.
        const visibleAccounts = type === 'comment' ? [post.ownerId, actorId] : [post.ownerId];
        const viewers = await this.prisma.user.findMany({
            where: {
                id: { in: connectedIds }, status: { not: UserStatus.LOCKED }, token: { not: null },
                blocks: { none: { blockedId: { in: visibleAccounts } } },
                blockedBy: { none: { blockerId: { in: visibleAccounts } } },
            },
            select: { id: true, token: true },
        });

        for (const viewer of viewers) {
            for (const socketId of this.connectedUsers.get(viewer.id) ?? []) {
                const socket = this.server.sockets.sockets.get(socketId);
                if (socket?.connected && this.socketToUserId.get(socketId) === viewer.id &&
                    (socket.handshake.auth?.token || socket.handshake.query.token) === viewer.token) {
                    socket.emit('post_updated', { postId, type });
                }
            }
        }
    }

    public emitDeleteMessage(receiverId: string, payload: any) {
        this.sendToUser(receiverId, 'deletemessage', payload);
    }

    public sendPushNotification(receiverId: string, notificationPayload: any) {
        this.sendToUser(receiverId, 'push_notification', notificationPayload);
        void this.sendFcmPush(receiverId, notificationPayload);
    }

    private async sendFcmPush(receiverId: string, notificationPayload: any) {
        const serverKey =
            process.env.FCM_SERVER_KEY ||
            process.env.FIREBASE_SERVER_KEY ||
            process.env.FCM_LEGACY_SERVER_KEY;
        if (!serverKey) {
            return;
        }

        try {
            const devices = await this.prisma.device.findMany({
                where: { userId: receiverId },
                select: { devToken: true },
            });
            const tokens = devices
                .map((device: { devToken: string }) => device.devToken)
                .filter((token: string) => token && token.trim().length > 0);
            if (tokens.length === 0) {
                return;
            }

            const response = await fetch('https://fcm.googleapis.com/fcm/send', {
                method: 'POST',
                headers: {
                    Authorization: `key=${serverKey}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    registration_ids: Array.from(new Set(tokens)),
                    notification: {
                        title: notificationPayload.title || 'Thông báo',
                        body: notificationPayload.title || '',
                    },
                    data: Object.fromEntries(
                        Object.entries(notificationPayload).map(([key, value]) => [
                            key,
                            value === null || value === undefined
                                ? ''
                                : typeof value === 'string' ||
                                    typeof value === 'number' ||
                                    typeof value === 'boolean'
                                  ? String(value)
                                  : '',
                        ]),
                    ),
                }),
            });

            if (!response.ok) {
                this.logger.warn(`FCM request failed with HTTP ${response.status}`);
            }
        } catch (error) {
            this.logger.warn(`Could not send FCM push notification: ${String(error)}`);
        }
    }
}

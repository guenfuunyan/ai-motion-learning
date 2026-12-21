import type { ModuleRef } from '@nestjs/core';
import type { Server, Socket } from 'socket.io';
import { EventsGateway } from '../../src/events/events.gateway';
import type { PrismaService } from '../../src/prisma/prisma.service';

it('delivers a comment update to both tabs of an eligible third-party viewer and rechecks current access', async () => {
    const post = jest.fn().mockResolvedValue({ ownerId: 'owner' });
    const users = jest.fn().mockResolvedValue([{ id: 'viewer', token: 'test-token' }]);
    const prisma = {
        post: { findUnique: post },
        user: {
            findFirst: jest.fn().mockImplementation(({ where }) => ({ id: where.token.split(':')[0], status: 'ACTIVE' })),
            update: jest.fn(), findMany: users,
        },
    };
    const gateway = new EventsGateway(prisma as unknown as PrismaService, {} as ModuleRef);
    const socket = (id: string, token: string) => ({ id, connected: true, handshake: { auth: { token }, query: {} }, emit: jest.fn() });
    const eligible = [socket('one', 'viewer:token'), socket('two', 'viewer:token')];
    const blocked = socket('blocked', 'blocked:token');
    const revoked = socket('revoked', 'viewer:old-token');
    const sockets = [...eligible, blocked, revoked];
    gateway.server = { sockets: { sockets: new Map(sockets.map((client) => [client.id, client])) } } as unknown as Server;
    for (const client of sockets) {
        await gateway.handleConnection(client as unknown as Socket);
        expect(client.emit).toHaveBeenCalledWith('authenticated');
        client.emit.mockClear();
    }
    users.mockResolvedValue([{ id: 'viewer', token: 'viewer:token' }]);

    await gateway.publishPostUpdate('post', 'comment', 'actor');

    expect(post).toHaveBeenCalledWith({
        where: { id: 'post', isLocked: false, owner: { status: { not: 'LOCKED' } } }, select: { ownerId: true },
    });
    expect(users).toHaveBeenCalledWith(expect.objectContaining({ where: {
        id: { in: ['viewer', 'blocked'] }, status: { not: 'LOCKED' }, token: { not: null },
        blocks: { none: { blockedId: { in: ['owner', 'actor'] } } },
        blockedBy: { none: { blockerId: { in: ['owner', 'actor'] } } },
    } }));
    for (const client of eligible) expect(client.emit).toHaveBeenCalledWith('post_updated', { postId: 'post', type: 'comment' });
    expect(blocked.emit).not.toHaveBeenCalled();
    expect(revoked.emit).not.toHaveBeenCalled();

    eligible.forEach((client) => client.emit.mockClear());
    users.mockResolvedValueOnce([]);
    await gateway.publishPostUpdate('post', 'comment', 'actor');
    for (const client of eligible) expect(client.emit).not.toHaveBeenCalled();
});

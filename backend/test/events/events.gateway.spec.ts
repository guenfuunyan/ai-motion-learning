import { Logger } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { Server, Socket } from 'socket.io';
import { EventsGateway } from '../../src/events/events.gateway';
import { PrismaService } from '../../src/prisma/prisma.service';

const account = { id: 'demo-user', status: 'ACTIVE', token: 'test-token' };

function socket(id: string) {
    return {
        id,
        connected: true,
        handshake: { auth: { token: 'test-token' }, query: {} },
        emit: jest.fn(),
        disconnect: jest.fn(),
        join: jest.fn(),
    };
}

describe('EventsGateway socket lifecycle', () => {
    const findFirst = jest.fn();
    const update = jest.fn();
    const findConversation = jest.fn();
    const send = jest.fn();
    let gateway: EventsGateway;

    beforeEach(() => {
        jest.resetAllMocks();
        jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
        jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        findFirst.mockResolvedValue(account);
        update.mockResolvedValue(undefined);
        gateway = new EventsGateway(
            {
                user: { findFirst, update },
                conversation: { findFirst: findConversation },
            } as unknown as PrismaService,
            {} as ModuleRef,
        );
        gateway.server = { to: send.mockReturnValue({ emit: jest.fn() }) } as unknown as Server;
    });

    afterEach(() => jest.restoreAllMocks());

    it('does not track a socket that closed while authentication was pending', async () => {
        let finishLookup!: (user: typeof account) => void;
        findFirst.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    finishLookup = resolve;
                }),
        );
        const client = socket('closed');
        const connecting = gateway.handleConnection(client as unknown as Socket);

        client.connected = false;
        await gateway.handleDisconnect(client as unknown as Socket);
        finishLookup(account);
        await connecting;
        await gateway.sendToUser(account.id, 'test', {});

        expect(update).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
        expect(client.emit).not.toHaveBeenCalledWith('authenticated');
    });

    it('rejects the connection locally when the auth lookup fails and accepts a later connection', async () => {
        findFirst.mockRejectedValueOnce(new Error('test connection failure'));
        const failing = socket('failing');

        await expect(
            gateway.handleConnection(failing as unknown as Socket),
        ).resolves.toBeUndefined();
        expect(failing.emit).toHaveBeenCalledWith('connection_error', {
            message: 'Authentication unavailable',
        });
        expect(failing.disconnect).toHaveBeenCalledWith(true);
        expect(failing.emit).not.toHaveBeenCalledWith('authenticated');
        expect(update).not.toHaveBeenCalled();

        await gateway.handleConnection(socket('next') as unknown as Socket);
        await gateway.sendToUser(account.id, 'test', {});
        expect(send).toHaveBeenCalledTimes(1);
        expect(send).toHaveBeenCalledWith('next');
    });

    it('keeps the remaining socket registered until the last disconnect', async () => {
        const first = socket('first') as unknown as Socket;
        const second = socket('second') as unknown as Socket;
        await gateway.handleConnection(first);
        await gateway.handleConnection(second);
        update.mockClear();

        await gateway.handleDisconnect(first);
        expect(update).not.toHaveBeenCalled();
        await gateway.sendToUser(account.id, 'test', {});
        expect(send).toHaveBeenCalledTimes(1);
        expect(send).toHaveBeenCalledWith('second');

        await gateway.handleDisconnect(second);
        expect(update).toHaveBeenCalledWith({ where: { id: account.id }, data: { online: false } });
        send.mockClear();
        await gateway.sendToUser(account.id, 'test', {});
        expect(send).not.toHaveBeenCalled();
    });

    it('does not join a room when the socket closed while authorization was pending', async () => {
        let finishLookup!: (conversation: { id: string }) => void;
        findConversation.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    finishLookup = resolve;
                }),
        );
        const client = socket('leaving');
        const connection = client as unknown as Socket;
        await gateway.handleConnection(connection);
        const joining = gateway.handleJoinChat({ conversationId: 'room' }, connection);
        await Promise.resolve();
        await Promise.resolve();

        client.connected = false;
        await gateway.handleDisconnect(connection);
        finishLookup({ id: 'room' });
        await joining;

        expect(client.join).not.toHaveBeenCalled();
    });

    it('rejects a revoked socket before entering a chat or invoking a write', async () => {
        const client = socket('revoked');
        const connection = client as unknown as Socket;
        await gateway.handleConnection(connection);
        findFirst.mockResolvedValue(null);
        await gateway.handleJoinChat({ conversationId: 'room' }, connection);
        await gateway.handleSend({ message: 'fixture' }, connection);
        await gateway.handleDeleteMessage({ messageId: 'fixture' }, connection);
        expect(findConversation).not.toHaveBeenCalled();
        expect(client.join).not.toHaveBeenCalled();
        expect(client.disconnect).toHaveBeenCalledWith(true);
    });

    it('does not rebind a connected socket to a different token', async () => {
        const client = socket('bound');
        await gateway.handleConnection(client as unknown as Socket);
        findFirst.mockClear();
        await gateway.handleReconnecting({ token: 'different-token' }, client as unknown as Socket);
        expect(findFirst).not.toHaveBeenCalled();
        expect(client.emit).toHaveBeenCalledWith('reconnect_attempt');
        await gateway.sendToUser(account.id, 'test', {});
        expect(send).toHaveBeenCalledWith('bound');
    });

    it('rejects the reserved SystemBot identity during connection', async () => {
        findFirst.mockResolvedValue({ ...account, id: '00000000-0000-0000-0000-000000000001' });
        const client = socket('system');
        await gateway.handleConnection(client as unknown as Socket);
        expect(client.disconnect).toHaveBeenCalledWith(true);
        expect(client.emit).not.toHaveBeenCalledWith('authenticated');
        expect(update).not.toHaveBeenCalled();
    });

    it.each([{ ...account, token: 'rotated-token' }, { ...account, status: 'LOCKED' }])(
        'does not publish to a revoked or locked account', async (current) => {
            const client = socket('recipient');
            await gateway.handleConnection(client as unknown as Socket);
            findFirst.mockResolvedValue(current);
            await gateway.sendToUser(account.id, 'test', {});
            expect(send).not.toHaveBeenCalled();
        },
    );
});

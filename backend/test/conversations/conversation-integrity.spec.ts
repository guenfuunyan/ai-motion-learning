import { Prisma, User } from '@prisma/client';
import { ConversationsService } from '../../src/conversations/conversations.service';
import { EventsGateway } from '../../src/events/events.gateway';
import { PrismaService } from '../../src/prisma/prisma.service';

type ConversationFixture = { id: string; partnerAId: string; partnerBId: string; isDeleted: boolean };
type MessageFixture = { id: string; conversationId: string; senderId: string; receiverId: string; content: string; isDeleted: boolean; createdAt: Date };
type State = { conversations: ConversationFixture[]; messages: MessageFixture[] };

const a = { id: 'a', status: 'ACTIVE', username: 'A' } as User;
const b = { id: 'b', status: 'ACTIVE', username: 'B' } as User;
const existing = { id: 'conversation', partnerAId: 'a', partnerBId: 'b', isDeleted: false };
const oldMessage = { id: 'old', conversationId: 'conversation', senderId: 'a', receiverId: 'b', content: 'fixture', isDeleted: false, createdAt: new Date() };

/** Transaction double with independent snapshots, commit/rollback and simulated serializable conflicts. */
function fixture(initial: State = { conversations: [], messages: [] }) {
    let state = structuredClone(initial);
    let revision = 0;
    let nextId = 0;
    const failures = { createMessage: false, deleteMessages: false };
    const events = { sendNewMessage: jest.fn(), sendPushNotification: jest.fn() };
    const transaction = jest.fn(async (operation: (tx: unknown) => Promise<unknown>) => {
        const snapshot = structuredClone(state);
        const startRevision = revision;
        const tx = {
            user: { findUnique: async ({ where }: { where: { id: string } }) => where.id === a.id ? a : b },
            block: { findFirst: async () => null },
            conversation: {
                findFirst: async ({ where }: { where: { id?: string; isDeleted?: boolean; OR: Partial<ConversationFixture>[] } }) =>
                    snapshot.conversations.find((c) => (!where.id || c.id === where.id) &&
                        (where.isDeleted === undefined || c.isDeleted === where.isDeleted) &&
                        where.OR.some((condition) => Object.entries(condition).every(([key, value]) => c[key as keyof ConversationFixture] === value))) ?? null,
                create: async ({ data }: { data: Pick<ConversationFixture, 'partnerAId' | 'partnerBId'> }) => {
                    const c = { id: `conversation-${++nextId}`, ...data, isDeleted: false };
                    snapshot.conversations.push(c);
                    return c;
                },
                update: async ({ where, data }: { where: { id: string }; data: { isDeleted: boolean } }) => {
                    const c = snapshot.conversations.find((row) => row.id === where.id)!;
                    Object.assign(c, data);
                    return c;
                },
            },
            message: {
                create: async ({ data }: { data: Omit<MessageFixture, 'id' | 'createdAt' | 'isDeleted'> }) => {
                    if (failures.createMessage) throw new Error('message write failed');
                    const message = { id: `message-${++nextId}`, ...data, isDeleted: false, createdAt: new Date() };
                    snapshot.messages.push(message);
                    return message;
                },
                updateMany: async ({ where }: { where: { conversationId: string } }) => {
                    if (failures.deleteMessages) throw new Error('message update failed');
                    snapshot.messages.filter((m) => m.conversationId === where.conversationId).forEach((m) => { m.isDeleted = true; });
                },
            },
        };
        const result = await operation(tx);
        if (revision !== startRevision) {
            throw new Prisma.PrismaClientKnownRequestError('serialization fixture', { code: 'P2034', clientVersion: 'test' });
        }
        state = snapshot;
        revision++;
        return result;
    });
    events.sendNewMessage.mockImplementation((_receiver, payload) => {
        expect(state.messages.some((m) => m.id === payload.message_id)).toBe(true);
    });
    const prisma = { $transaction: transaction, pushSetting: { findUnique: jest.fn().mockResolvedValue({ notificationOn: 0 }) } };
    const service = new ConversationsService(prisma as unknown as PrismaService, events as unknown as EventsGateway);
    return { service, transaction, events, failures, state: () => state };
}

describe('conversation transaction integrity (isolated transaction double)', () => {
    it('rolls back a newly created conversation when message creation fails', async () => {
        const f = fixture();
        f.failures.createMessage = true;
        await expect(f.service.setSendMessage(a, 'first', b.id)).rejects.toThrow('message write failed');
        expect(f.state()).toEqual({ conversations: [], messages: [] });
        expect(f.events.sendNewMessage).not.toHaveBeenCalled();
        expect(f.events.sendPushNotification).not.toHaveBeenCalled();
    });

    it('rolls back reopening a deleted conversation when a message fails', async () => {
        const f = fixture({ conversations: [{ ...existing, isDeleted: true }], messages: [] });
        f.failures.createMessage = true;
        await expect(f.service.setSendMessage(a, 'first', b.id)).rejects.toThrow('message write failed');
        expect(f.state().conversations[0].isDeleted).toBe(true);
        expect(f.events.sendNewMessage).not.toHaveBeenCalled();
    });

    it('rolls back conversation deletion when message update fails', async () => {
        const f = fixture({ conversations: [existing], messages: [oldMessage] });
        f.failures.deleteMessages = true;
        await expect(f.service.deleteConversation(a, undefined, existing.id)).rejects.toThrow('message update failed');
        expect(f.state().conversations[0].isDeleted).toBe(false);
        expect(f.state().messages[0].isDeleted).toBe(false);
    });

    it('retries a concurrent first send and commits both messages in one conversation', async () => {
        const f = fixture();
        const results = await Promise.all([f.service.setSendMessage(a, 'one', b.id), f.service.setSendMessage(b, 'two', a.id)]);
        expect(f.transaction).toHaveBeenCalledTimes(3);
        expect(f.state().conversations).toHaveLength(1);
        expect(f.state().conversations[0]).toMatchObject({ partnerAId: 'a', partnerBId: 'b' });
        expect(f.state().messages).toHaveLength(2);
        expect(results[0].conversationId).toBe(results[1].conversationId);
        expect(f.events.sendNewMessage).toHaveBeenCalledTimes(2);
        expect(f.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'Serializable' });
    });
});

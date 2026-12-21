
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import {
    startRealtimeManager,
    subscribeRealtimeEvent,
    type RealtimeArgs,
} from '../src/features/realtime';

import {
    clearSession,
    setSession,
    updateSession,
    type Session,
} from '../src/shared/session/session';

import { hv, gv } from './setup';

function createMockConnection() {
    const connections: {
        session: Session;
        disconnect: ReturnType<typeof vi.fn>;
        emit: (...args: RealtimeArgs) => void;
    }[] = [];

    const factory = vi.fn(
        (
            session: Session,
            onEvent: (...args: RealtimeArgs) => void,
        ) => {
            const connection = {
                session,
                disconnect: vi.fn(),
                emit: onEvent,
            };

            connections.push(connection);

            return connection;
        },
    );

    return { factory, connections };
}

let stopManager: (() => void) | undefined;

beforeEach(() => {
    clearSession('logout');
    localStorage.clear();
});

afterEach(() => {
    stopManager?.();
    stopManager = undefined;

    clearSession('logout');
    vi.restoreAllMocks();
});

describe('CONG-03 - Realtime Session Manager', () => {

    it('does not connect without session', () => {
        const { factory } = createMockConnection();

        stopManager = startRealtimeManager(factory);

        expect(factory).not.toHaveBeenCalled();
    });

    it('creates connection after login', () => {
        const { factory, connections } =
            createMockConnection();

        stopManager = startRealtimeManager(factory);

        setSession(hv);

        expect(factory).toHaveBeenCalledTimes(1);
        expect(connections[0].session.userId)
            .toBe(hv.userId);
    });

    it('connects when session already exists', () => {
        const { factory } = createMockConnection();

        setSession(hv);

        stopManager = startRealtimeManager(factory);

        expect(factory).toHaveBeenCalledTimes(1);
    });

    it('disconnects after logout', () => {
        const { factory, connections } =
            createMockConnection();

        setSession(hv);

        stopManager = startRealtimeManager(factory);

        clearSession('logout');

        expect(connections[0].disconnect)
            .toHaveBeenCalledTimes(1);
    });

    it('does not reconnect after profile update', () => {
        const { factory, connections } =
            createMockConnection();

        setSession(hv);

        stopManager = startRealtimeManager(factory);

        updateSession({
            username: 'Hoc vien cap nhat',
        });

        expect(factory).toHaveBeenCalledTimes(1);

        expect(connections[0].disconnect)
            .not.toHaveBeenCalled();
    });

    it('reconnects after switching account', () => {
        const { factory, connections } =
            createMockConnection();

        setSession(hv);

        stopManager = startRealtimeManager(factory);

        setSession(gv);

        expect(factory).toHaveBeenCalledTimes(2);

        expect(connections[0].disconnect)
            .toHaveBeenCalledTimes(1);

        expect(connections[1].session.userId)
            .toBe(gv.userId);
    });

    it('reconnects when token changes', () => {
        const { factory, connections } =
            createMockConnection();

        setSession(hv);

        stopManager = startRealtimeManager(factory);

        updateSession({
            token: 'mock-new-token',
        });

        expect(factory).toHaveBeenCalledTimes(2);

        expect(connections[0].disconnect)
            .toHaveBeenCalledTimes(1);

        expect(connections[1].session.token)
            .toBe('mock-new-token');
    });

    it('forwards events from active connection', () => {
        const { factory, connections } =
            createMockConnection();

        const handler = vi.fn();

        const unsubscribe = subscribeRealtimeEvent(
            'push_notification',
            handler,
        );

        try {
            setSession(hv);

            stopManager =
                startRealtimeManager(factory);

            connections[0].emit('push_notification');

            expect(handler).toHaveBeenCalledTimes(1);
        } finally {
            unsubscribe();
        }
    });

    it('ignores events from previous session', () => {
        const { factory, connections } =
            createMockConnection();

        const handler = vi.fn();

        const unsubscribe = subscribeRealtimeEvent(
            'onmessage',
            handler,
        );

        try {
            setSession(hv);

            stopManager =
                startRealtimeManager(factory);

            setSession(gv);

            connections[0].emit('onmessage');

            expect(handler).not.toHaveBeenCalled();

            connections[1].emit('onmessage');

            expect(handler).toHaveBeenCalledTimes(1);
        } finally {
            unsubscribe();
        }
    });

    it('cleans up connection when manager stops', () => {
        const { factory, connections } =
            createMockConnection();

        setSession(hv);

        stopManager = startRealtimeManager(factory);

        stopManager();

        expect(connections[0].disconnect)
            .toHaveBeenCalledTimes(1);

        setSession(gv);

        expect(factory).toHaveBeenCalledTimes(1);

        // Cleanup repeated must not disconnect twice.
        stopManager();

        expect(connections[0].disconnect)
            .toHaveBeenCalledTimes(1);
    });
});

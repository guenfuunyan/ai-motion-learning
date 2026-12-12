
import {
    getSession,
    subscribeSession,
    type Session,
} from '../../shared/session/session';

import {
    emitRealtimeEvent,
    type RealtimeEvent,
} from './events';

export interface RealtimeConnection {
    disconnect(): void;
}

export type RealtimeConnectionFactory = (
    session: Session,
    onEvent: (event: RealtimeEvent) => void,
) => RealtimeConnection;

/**
 * CONG-03:
 * Quan ly vong doi ket noi theo session.
 */
export function startRealtimeManager(
    createConnection: RealtimeConnectionFactory,
): () => void {
    let connection: RealtimeConnection | null = null;
    let activeSession: Session | null = null;
    let generation = 0;
    let stopped = false;

    function disconnect(): void {
        generation++;

        const previousConnection = connection;

        connection = null;
        activeSession = null;

        previousConnection?.disconnect();
    }

    function syncSession(session: Session | null): void {
        if (stopped) return;

        if (!session) {
            disconnect();
            return;
        }

        // Khong ket noi lai khi chi thay doi profile.
        if (
            connection &&
            activeSession?.userId === session.userId &&
            activeSession?.token === session.token
        ) {
            activeSession = session;
            return;
        }

        // Dong ket noi cua phien cu.
        disconnect();

        const currentGeneration = generation;

        try {
            activeSession = session;

            connection = createConnection(
                session,
                (event) => {
                    if (
                        stopped ||
                        generation !== currentGeneration
                    ) {
                        return;
                    }

                    emitRealtimeEvent(event);
                },
            );
        } catch {
            activeSession = null;
            connection = null;
            generation++;

            console.error(
                '[Realtime] Cannot initialize connection',
            );
        }
    }

    // Theo doi thay doi session.
    const unsubscribe = subscribeSession(syncSession);

    // Xu ly session da ton tai khi tai lai trang.
    syncSession(getSession());

    // Ham cleanup.
    return () => {
        if (stopped) return;

        stopped = true;

        unsubscribe();
        disconnect();
    };
}

import {
    getSession,
    subscribeSession,
    type Session,
} from '../../shared/session/session';

import {
    emitRealtimeEvent,
    type RealtimeArgs,
} from './events';
import { invalidateInteractionCache, invalidateReconnectCache, resetInteractionRevisions } from '../../shared/posts/cache';

export interface RealtimeConnection {
    disconnect(): void;
}

export type RealtimeConnectionFactory = (
    session: Session,
    onEvent: (...args: RealtimeArgs) => void,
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
            resetInteractionRevisions();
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
        resetInteractionRevisions();
        disconnect();

        const currentGeneration = generation;
        let interrupted = false;

        try {
            activeSession = session;

            connection = createConnection(
                session,
                (...args) => {
                    if (
                        stopped ||
                        generation !== currentGeneration
                    ) {
                        return;
                    }

                    if (args[0] === 'post_updated') {
                        invalidateInteractionCache(session.userId, args[1]);
                    }
                    if (args[0] === 'disconnected') interrupted = true;
                    if (args[0] === 'connected' && interrupted) {
                        interrupted = false;
                        invalidateReconnectCache(session.userId);
                        emitRealtimeEvent('connected');
                        emitRealtimeEvent('reconnected');
                        return;
                    }
                    emitRealtimeEvent(...args);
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

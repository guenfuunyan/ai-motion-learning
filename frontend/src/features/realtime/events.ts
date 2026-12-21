type Signal =
    | 'onmessage'
    | 'deletemessage'
    | 'push_notification'
    | 'logged_in_elsewhere'
    | 'connected'
    | 'reconnected'
    | 'disconnected';

export interface PostUpdate {
    postId: string;
    type: 'like' | 'comment';
}

export type RealtimeEvent = Signal | 'post_updated';
export type RealtimeArgs = [event: Signal] | [event: 'post_updated', payload: PostUpdate];
type Payload<E extends RealtimeEvent> = E extends 'post_updated' ? PostUpdate : undefined;
type RealtimeListener = (payload?: PostUpdate) => void;

const listeners = new Map<
    RealtimeEvent,
    Set<RealtimeListener>
>();

/**
 * Đăng ký lắng nghe sự kiện Realtime.
 * Trả về hàm hủy đăng ký.
 */
export function subscribeRealtimeEvent<E extends RealtimeEvent>(
    event: E,
    handler: (payload: Payload<E>) => void,
): () => void {
    let eventListeners = listeners.get(event);

    if (!eventListeners) {
        eventListeners = new Set<RealtimeListener>();
        listeners.set(event, eventListeners);
    }

    const listener: RealtimeListener = (payload) => handler(payload as Payload<E>);
    eventListeners.add(listener);

    return () => {
        eventListeners.delete(listener);

        if (eventListeners.size === 0) {
            listeners.delete(event);
        }
    };
}

/**
 * Phát sự kiện để các component cập nhật dữ liệu.
 */
export function emitRealtimeEvent(...[event, payload]: RealtimeArgs): void {
    const eventListeners = listeners.get(event);

    if (!eventListeners) return;

    for (const listener of [...eventListeners]) {
        try {
            listener(payload);
        } catch (error) {
            console.error(
                '[Realtime] Listener error:',
                error,
            );
        }
    }
}


export type RealtimeEvent =
    | 'onmessage'
    | 'deletemessage'
    | 'push_notification'
    | 'connected'
    | 'disconnected';

type RealtimeListener = () => void;

const listeners = new Map<
    RealtimeEvent,
    Set<RealtimeListener>
>();

/**
 * Đăng ký lắng nghe sự kiện Realtime.
 * Trả về hàm hủy đăng ký.
 */
export function subscribeRealtimeEvent(
    event: RealtimeEvent,
    listener: RealtimeListener,
): () => void {
    let eventListeners = listeners.get(event);

    if (!eventListeners) {
        eventListeners = new Set<RealtimeListener>();
        listeners.set(event, eventListeners);
    }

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
export function emitRealtimeEvent(
    event: RealtimeEvent,
): void {
    const eventListeners = listeners.get(event);

    if (!eventListeners) return;

    for (const listener of [...eventListeners]) {
        try {
            listener();
        } catch (error) {
            console.error(
                '[Realtime] Listener error:',
                error,
            );
        }
    }
}

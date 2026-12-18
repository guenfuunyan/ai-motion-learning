
import { useEffect, useRef } from 'react';
import {
    subscribeRealtimeEvent,
    type PostUpdate, type RealtimeEvent,
} from './events';

/**
 * Hook đăng ký sự kiện Realtime trong React.
 * Tự động hủy đăng ký khi component unmount.
 */
export function useRealtimeEvent<E extends RealtimeEvent>(
    event: E,
    handler: (payload: E extends 'post_updated' ? PostUpdate : undefined) => void,
): void {
    const handlerRef = useRef(handler);

    useEffect(() => {
        handlerRef.current = handler;
    }, [handler]);

    useEffect(() => {
        const unsubscribe = subscribeRealtimeEvent(
            event,
            (payload) => handlerRef.current(payload),
        );

        return unsubscribe;
    }, [event]);
}


import { useEffect, useRef } from 'react';
import {
    subscribeRealtimeEvent,
    type RealtimeEvent,
} from './events';

/**
 * Hook đăng ký sự kiện Realtime trong React.
 * Tự động hủy đăng ký khi component unmount.
 */
export function useRealtimeEvent(
    event: RealtimeEvent,
    handler: () => void,
): void {
    const handlerRef = useRef(handler);

    useEffect(() => {
        handlerRef.current = handler;
    }, [handler]);

    useEffect(() => {
        const unsubscribe = subscribeRealtimeEvent(
            event,
            () => handlerRef.current(),
        );

        return unsubscribe;
    }, [event]);
}

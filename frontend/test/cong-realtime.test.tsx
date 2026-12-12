
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import {
    emitRealtimeEvent,
    subscribeRealtimeEvent,
    useRealtimeEvent,
} from '../src/features/realtime';

describe('CONG-03 - Realtime Event Bus', () => {
    it('receives push notification event', () => {
        const listener = vi.fn();

        const unsubscribe = subscribeRealtimeEvent(
            'push_notification',
            listener,
        );

        try {
            emitRealtimeEvent('push_notification');

            expect(listener).toHaveBeenCalledTimes(1);
        } finally {
            unsubscribe();
        }
    });

    it('receives new message event', () => {
        const listener = vi.fn();

        const unsubscribe = subscribeRealtimeEvent(
            'onmessage',
            listener,
        );

        try {
            emitRealtimeEvent('onmessage');

            expect(listener).toHaveBeenCalledTimes(1);
        } finally {
            unsubscribe();
        }
    });

    it('receives delete message event', () => {
        const listener = vi.fn();

        const unsubscribe = subscribeRealtimeEvent(
            'deletemessage',
            listener,
        );

        try {
            emitRealtimeEvent('deletemessage');

            expect(listener).toHaveBeenCalledTimes(1);
        } finally {
            unsubscribe();
        }
    });

    it('does not trigger unrelated events', () => {
        const listener = vi.fn();

        const unsubscribe = subscribeRealtimeEvent(
            'onmessage',
            listener,
        );

        try {
            emitRealtimeEvent('push_notification');

            expect(listener).not.toHaveBeenCalled();
        } finally {
            unsubscribe();
        }
    });

    it('stops receiving events after unsubscribe', () => {
        const listener = vi.fn();

        const unsubscribe = subscribeRealtimeEvent(
            'onmessage',
            listener,
        );

        unsubscribe();

        emitRealtimeEvent('onmessage');

        expect(listener).not.toHaveBeenCalled();
    });

    it('supports multiple listeners', () => {
        const first = vi.fn();
        const second = vi.fn();

        const unsubscribeFirst = subscribeRealtimeEvent(
            'push_notification',
            first,
        );

        const unsubscribeSecond = subscribeRealtimeEvent(
            'push_notification',
            second,
        );

        try {
            emitRealtimeEvent('push_notification');

            expect(first).toHaveBeenCalledTimes(1);
            expect(second).toHaveBeenCalledTimes(1);
        } finally {
            unsubscribeFirst();
            unsubscribeSecond();
        }
    });
});

describe('CONG-03 - useRealtimeEvent', () => {
    it('receives events through React hook', () => {
        const handler = vi.fn();

        const { unmount } = renderHook(() =>
            useRealtimeEvent('onmessage', handler),
        );

        try {
            act(() => {
                emitRealtimeEvent('onmessage');
            });

            expect(handler).toHaveBeenCalledTimes(1);
        } finally {
            unmount();
        }
    });

    it('cleans up listener after unmount', () => {
        const handler = vi.fn();

        const { unmount } = renderHook(() =>
            useRealtimeEvent(
                'push_notification',
                handler,
            ),
        );

        unmount();

        act(() => {
            emitRealtimeEvent('push_notification');
        });

        expect(handler).not.toHaveBeenCalled();
    });

    it('uses the latest handler after rerender', () => {
        const first = vi.fn();
        const second = vi.fn();

        const { rerender, unmount } = renderHook(
            ({ handler }) =>
                useRealtimeEvent('onmessage', handler),
            {
                initialProps: { handler: first },
            },
        );

        try {
            rerender({ handler: second });

            act(() => {
                emitRealtimeEvent('onmessage');
            });

            expect(first).not.toHaveBeenCalled();
            expect(second).toHaveBeenCalledTimes(1);
        } finally {
            unmount();
        }
    });
});

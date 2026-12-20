import { io } from 'socket.io-client';

import type {
    RealtimeConnectionFactory,
} from './socket';

/**
 * CONG-03:
 * Tao ket noi Socket.IO su dung token.
 */
export function createSocketConnectionFactory(
    serverUrl: string,
): RealtimeConnectionFactory {
    return (session, onEvent) => {
        const socket = io(serverUrl, {
            auth: {
                token: session.token,
            },
            autoConnect: false,
            forceNew: true,
            reconnection: true,
        });

        // Backend xác nhận token và đăng ký socket trước khi đồng bộ qua REST.
        socket.on('authenticated', () => {
            console.info('[Realtime] Connected');

            onEvent('connected');
        });

        // Ngat ket noi.
        socket.on('disconnect', () => {
            console.info('[Realtime] Disconnected');

            onEvent('disconnected');
        });

        // Nhan tin nhan moi.
        socket.on('onmessage', () => {
            onEvent('onmessage');
        });

        // Nhan su kien xoa tin nhan.
        socket.on('deletemessage', () => {
            onEvent('deletemessage');
        });

        // Nhan thong bao moi.
        socket.on('push_notification', () => {
            onEvent('push_notification');
        });

        // Tài khoản vừa đăng nhập ở máy khác.
        socket.on('logged_in_elsewhere', () => {
            onEvent('logged_in_elsewhere');
        });

        socket.on('post_updated', (value: unknown) => {
            if (!value || typeof value !== 'object' || !('postId' in value) || !('type' in value)) return;
            const { postId, type } = value;
            if (typeof postId === 'string' && postId && (type === 'like' || type === 'comment')) {
                onEvent('post_updated', { postId, type });
            }
        });

        // Xu ly loi ket noi.
        socket.on('connect_error', () => {
            console.warn('[Realtime] Connection error');
            onEvent('disconnected');
        });

        socket.on('connection_error', () => {
            console.warn('[Realtime] Server connection error');
        });

        // Timeout tu Backend.
        socket.on('connection_timeout', () => {
            console.warn('[Realtime] Connection timeout');
        });

        // Mo ket noi sau khi dang ky listener.
        socket.connect();

        return {
            disconnect() {
                socket.removeAllListeners();
                socket.disconnect();
            },
        };
    };
}

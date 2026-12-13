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

        // Ket noi transport thanh cong.
        socket.on('connect', () => {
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

        // Xu ly loi ket noi.
        socket.on('connect_error', () => {
            console.warn('[Realtime] Connection error');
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

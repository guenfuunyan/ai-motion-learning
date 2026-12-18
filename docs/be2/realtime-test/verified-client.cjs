const { io } = require('socket.io-client');

const token = process.env.BE2_SOCKET_TOKEN;
if (!token) {
    console.error('Set BE2_SOCKET_TOKEN to a demo session token.');
    process.exit(1);
}

const socket = io('http://localhost:3000', {
    auth: { token }, transports: ['websocket'], reconnection: true, autoConnect: false,
});
let authenticated = false;
let reconnects = 0;
let authTimer;

socket.on('connect', () => {
    authenticated = false;
    console.log('[TRANSPORT] Waiting for Backend authentication.');
    authTimer = setTimeout(() => {
        console.error('[FAIL] Backend did not acknowledge socket authentication.');
        socket.disconnect();
        process.exitCode = 1;
    }, 5000);
});
socket.on('authenticated', () => {
    if (authenticated) return;
    clearTimeout(authTimer);
    authenticated = true;
    console.log('[PASS] Authenticated socket', socket.id, 'reconnects:', reconnects);
});
socket.on('connection_error', () => {
    console.error('[FAIL] Backend authentication or access error.');
    socket.disconnect();
    process.exitCode = 1;
});
socket.on('connect_error', () => console.error('[NETWORK] Connection attempt failed.'));
socket.on('disconnect', (reason) => {
    clearTimeout(authTimer);
    authenticated = false;
    console.log('[DISCONNECTED]', reason);
});
socket.io.on('reconnect', () => { reconnects++; });
for (const event of ['push_notification', 'onmessage', 'deletemessage', 'post_updated']) {
    socket.on(event, () => {
        if (authenticated) console.log('[RECEIVED]', event, new Date().toISOString());
    });
}
process.on('SIGINT', () => { socket.disconnect(); process.exit(); });
socket.connect();

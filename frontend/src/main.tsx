
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import './styles.css';
import { App } from './App';
import { applyColors } from './shared/theme/colors';

// CONG-03: Realtime Socket.IO.
import { SOCKET_URL } from './config';
import {
    startRealtimeManager,
    createSocketConnectionFactory,
} from './features/realtime';

applyColors();

// CONG-03: Khởi động Realtime Manager.
const stopRealtimeManager = startRealtimeManager(
    createSocketConnectionFactory(SOCKET_URL),
);

// Dọn dẹp kết nối khi Vite cập nhật module.
if (import.meta.hot) {
    import.meta.hot.dispose(() => {
        stopRealtimeManager();
    });
}

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <App />
    </StrictMode>,
);

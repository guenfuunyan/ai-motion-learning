import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    plugins: [react()],
    server: { port: 5173 },
    // VITE_ADMIN_PHONES trống khi test: .env.local của máy dev đặt SĐT GV demo làm admin nên làm lệch test
    test: { environment: 'jsdom', include: ['test/**/*.test.{ts,tsx}'], env: { VITE_ADMIN_PHONES: '' } },
});

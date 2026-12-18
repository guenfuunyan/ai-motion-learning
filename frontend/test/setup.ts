import { vi } from 'vitest';
import type { Session } from '../src/shared/session/session';

export const hv: Session = {
    token: 'tok-hv',
    userId: 'hv-1',
    role: 'HV',
    username: 'An',
    avatar: '',
    phonenumber: '0987654321',
    needsProfile: false,
};

export const gv: Session = { ...hv, token: 'tok-gv', userId: 'gv-1', role: 'GV', username: 'Binh', phonenumber: '0912345678' };

export interface Call {
    path: string;
    method: string;
    body: Record<string, unknown> | undefined;
    /** Header đã gửi, tên viết thường (authorization, content-type). */
    headers: Record<string, string>;
}

/** Giả lập fetch; handler trả { code, data, message, status }. */
export function mockApi(
    handler: (call: Call) => { code?: string; data?: unknown; message?: string; status?: number; raw?: string } = () => ({}),
) {
    const calls: Call[] = [];
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init: RequestInit) => {
            const raw = init.body;
            const body =
                raw instanceof FormData
                    ? Object.fromEntries(raw.entries())
                    : typeof raw === 'string'
                      ? JSON.parse(raw)
                      : undefined;
            const headers = Object.fromEntries(new Headers(init.headers).entries());
            const call = { path: url.split('/it4788/')[1], method: init.method ?? 'GET', body, headers };
            calls.push(call);
            const reply = handler(call);
            return new Response(
                reply.raw ?? JSON.stringify({ code: reply.code ?? '1000', message: reply.message ?? 'OK', data: reply.data ?? {} }),
                { status: reply.status ?? 200 },
            );
        }),
    );
    return calls;
}

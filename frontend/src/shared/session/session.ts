// [NOI:CHUNG-02] Nơi DUY NHẤT giữ token/user. Module khác dùng getSession()/useSession(), không đọc localStorage.
import { useSyncExternalStore } from 'react';
import type { Role } from '../api/types';
import { clearCache } from '../cache/cache';

export interface Session {
    token: string;
    userId: string;
    role: Role;
    username: string;
    avatar: string;
    phonenumber: string;
    /** true khi chưa gọi change_info_after_signup */
    needsProfile: boolean;
}

export type EndReason = 'logout' | 'expired' | 'locked' | 'elsewhere';

const KEY = 'aml.session';
type Listener = (session: Session | null) => void;
const listeners = new Set<Listener>();

function load(): Session | null {
    try {
        const value = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null;
        return value?.token && value.userId ? value : null;
    } catch {
        return null;
    }
}

let current: Session | null = load();
let endReason: EndReason | null = null;
let revision = 0;

function publish(next: Session | null) {
    if (current?.userId !== next?.userId || current?.token !== next?.token) revision++;
    current = next;
    listeners.forEach((l) => l(next));
}

export const getSession = () => current;
export const getSessionRevision = () => revision;
export const getEndReason = () => endReason;

export function setSession(session: Session) {
    if (current && current.userId !== session.userId) clearCache();
    endReason = null;
    localStorage.setItem(KEY, JSON.stringify(session));
    publish(session);
}

export function updateSession(patch: Partial<Session>) {
    if (current) setSession({ ...current, ...patch });
}

export function clearSession(reason: EndReason) {
    if (!current) return;
    endReason = reason;
    localStorage.removeItem(KEY);
    clearCache();
    publish(null);
}

// [NOI:CONG-03] Socket/Firebase: subscribeSession(s => s ? connect(s) : disconnect())
export function subscribeSession(listener: Listener) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export const useSession = () => useSyncExternalStore(subscribeSession, getSession);

// Đăng xuất/đăng nhập ở tab khác
if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
        if (e.key === KEY || e.key === null) {
            const next = load();
            if (current?.userId !== next?.userId || current?.token !== next?.token) clearCache();
            publish(next);
        }
    });
}

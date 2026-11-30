import { ADMIN_PHONES } from '../../config';
import type { Role } from '../api/types';
import type { Session } from '../session/session';

// Bảng phân quyền trong Dũng.docx. FE chỉ ẩn/disable; server quyết định cuối cùng.
const MATRIX = {
    submitExercise: ['HV'],
    requestCourse: ['HV'],
    regrade: ['GV'], // [NOI:CONG-04] nút "Chấm lại" dùng can(role, 'regrade')
    approveEnrollment: ['GV'],
    manageExercise: ['GV'],
    like: ['HV', 'GV'],
    comment: ['HV', 'GV'],
    search: ['HV', 'GV'],
    report: ['HV', 'GV'],
} as const satisfies Record<string, readonly Role[]>;

export type Action = keyof typeof MATRIX;

export function can(role: Role | undefined, action: Action): boolean {
    return !!role && (MATRIX[action] as readonly Role[]).includes(role);
}

/**
 * Backend CHƯA có role Admin. Đây chỉ là cổng giao diện: GV có SĐT trong VITE_ADMIN_PHONES.
 * Không phải biện pháp bảo mật.
 */
export function isAdmin(session: Session | null, adminPhones: string[] = ADMIN_PHONES): boolean {
    return !!session && session.role === 'GV' && adminPhones.includes(session.phonenumber);
}

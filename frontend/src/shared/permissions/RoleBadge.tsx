import type { ReactNode } from 'react';
import type { Role } from '../api/types';
import { useSession } from '../session/session';
import { can, type Action } from './permissions';

export function RoleBadge({ role }: { role?: Role }) {
    if (!role) return null;
    return <span className={`badge badge-${role.toLowerCase()}`}>{role === 'GV' ? 'Giảng viên' : 'Học viên'}</span>;
}

/** <Can action="regrade">...</Can> */
export function Can({ action, children }: { action: Action; children: ReactNode }) {
    const session = useSession();
    return can(session?.role, action) ? <>{children}</> : null;
}

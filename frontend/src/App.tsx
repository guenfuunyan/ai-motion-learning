import type { ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useSearchParams } from 'react-router-dom';
import { AdminPage } from './features/admin/AdminPage';
import { logout } from './features/auth/api';
import { CompleteProfilePage, LoginPage, SignupPage, VerifyPage } from './features/auth/pages';
import { CoursesPage, EnrollmentRequestsPage, MyCoursesPage, StudentsPage } from './features/courses/pages';
import { ExercisesPage } from './features/exercises/ExercisesPage';
import { ProfilePage } from './features/profile/ProfilePage';
import { SearchPage } from './features/search/SearchPage';
import { integration } from './integration/registry';
import type { Role } from './shared/api/types';
import { isAdmin } from './shared/permissions/permissions';
import { RoleBadge } from './shared/permissions/RoleBadge';
import { useSession } from './shared/session/session';
import { AppButton, Avatar, EmptyState, OfflineBanner } from './shared/ui';

/** Chưa đăng nhập mới vào được. */
function PublicOnly() {
    const session = useSession();
    if (!session) return <Outlet />;
    return <Navigate to={session.needsProfile ? '/complete-profile' : integration.homePath} replace />;
}

function ProfileSetup() {
    const session = useSession();
    const editing = useSearchParams()[0].has('edit');
    if (!session) return <Navigate to="/login" replace />;
    if (!session.needsProfile && !editing) return <Navigate to={integration.homePath} replace />;
    return <CompleteProfilePage />;
}

function Forbidden() {
    return <EmptyState message="Bạn không có quyền truy cập trang này." />;
}

function OnlyRoles({ roles, children }: { roles?: Role[]; children: ReactNode }) {
    const session = useSession();
    return !roles || (session && roles.includes(session.role)) ? <>{children}</> : <Forbidden />;
}

function AdminOnly() {
    return isAdmin(useSession()) ? <AdminPage /> : <Forbidden />;
}

/** Mọi màn private nằm trong layout này: mất session là bị gỡ ngay và chuyển về login. */
function PrivateLayout() {
    const session = useSession();
    if (!session) return <Navigate to="/login" replace />;
    if (session.needsProfile) return <Navigate to="/complete-profile" replace />;

    const links: { to: string; label: string }[] = [
        { to: '/courses', label: 'Khóa học' },
        ...(session.role === 'GV'
            ? [
                  { to: '/students', label: 'Học viên' },
                  { to: '/requests', label: 'Yêu cầu' },
                  { to: '/exercises', label: 'Bài tập' },
              ]
            : [{ to: '/my-courses', label: 'Khóa của tôi' }]),
        { to: '/search', label: 'Tìm kiếm' },
        ...integration.routes
            .filter((r) => r.navLabel && (!r.roles || r.roles.includes(session.role)))
            .map((r) => ({ to: r.path, label: r.navLabel! })),
        ...(isAdmin(session) ? [{ to: '/admin', label: 'Quản trị' }] : []),
    ];

    return (
        // key: đổi tài khoản thì dựng lại toàn bộ, không giữ dữ liệu cũ
        <div key={session.userId}>
            <header className="topbar">
                <nav>
                    {links.map((l) => (
                        <NavLink key={l.to} to={l.to}>
                            {l.label}
                        </NavLink>
                    ))}
                </nav>
                <div className="row nowrap">
                    <Link to="/profile" className="row person nowrap" aria-label="Trang cá nhân">
                        <Avatar src={session.avatar} name={session.username} size={32} />
                        <span className="username">{session.username}</span>
                    </Link>
                    <RoleBadge role={session.role} />
                    <AppButton variant="secondary" onClick={() => void logout()}>
                        Đăng xuất
                    </AppButton>
                </div>
            </header>
            <OfflineBanner />
            <main className="content">
                <Outlet />
            </main>
        </div>
    );
}

export function AppRoutes() {
    return (
        <Routes>
            <Route element={<PublicOnly />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignupPage />} />
                <Route path="/verify" element={<VerifyPage />} />
            </Route>
            <Route path="/complete-profile" element={<ProfileSetup />} />
            <Route element={<PrivateLayout />}>
                <Route path="/courses" element={<CoursesPage />} />
                <Route path="/my-courses" element={<OnlyRoles roles={['HV']}><MyCoursesPage /></OnlyRoles>} />
                <Route path="/students" element={<OnlyRoles roles={['GV']}><StudentsPage /></OnlyRoles>} />
                <Route path="/requests" element={<OnlyRoles roles={['GV']}><EnrollmentRequestsPage /></OnlyRoles>} />
                <Route path="/exercises" element={<OnlyRoles roles={['GV']}><ExercisesPage /></OnlyRoles>} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/profile/:userId?" element={<ProfilePage />} />
                <Route path="/admin" element={<AdminOnly />} />
                {integration.routes.map((r) => (
                    <Route key={r.path} path={r.path} element={<OnlyRoles roles={r.roles}>{r.element}</OnlyRoles>} />
                ))}
                <Route path="*" element={<Navigate to={integration.homePath} replace />} />
            </Route>
        </Routes>
    );
}

export function App() {
    return (
        <BrowserRouter>
            <AppRoutes />
        </BrowserRouter>
    );
}

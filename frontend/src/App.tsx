import { isValidElement, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import {
    BellIcon,
    BookOpenIcon,
    ChatCircleDotsIcon,
    FilmStripIcon,
    GraduationCapIcon,
    HouseIcon,
    MagnifyingGlassIcon,
    ShieldCheckIcon,
    SignOutIcon,
    SquaresFourIcon,
    UserPlusIcon,
    UsersThreeIcon,
    type Icon,
} from '@phosphor-icons/react';
import { AdminPage } from './features/admin/AdminPage';
import { logout } from './features/auth/api';
import { CompleteProfilePage, LoginPage, SignupPage, VerifyPage } from './features/auth/pages';
import { safeFrom } from './features/auth/redirect';
import { CoursesPage, EnrollmentRequestsPage, MyCoursesPage, StudentsPage } from './features/courses/pages';
import { ExercisesPage } from './features/exercises/ExercisesPage';
import { MIN_VIDEO_SECONDS } from './features/exercises/videoCheck';
import { ProfilePage } from './features/profile/ProfilePage';
import { SearchPage } from './features/search/SearchPage';
import { Contacts, UnreadBadge, useSocialSummary } from './features/shell/social';
import { integration } from './integration/registry';
import type { Role } from './shared/api/types';
import { isAdmin } from './shared/permissions/permissions';
import { RoleBadge } from './shared/permissions/RoleBadge';
import { clearSession, getEndReason, getSessionRevision, useSession, type Session } from './shared/session/session';
import { useRealtimeEvent } from './features/realtime';
import { Avatar, Brand, EmptyState, OfflineBanner, ToastViewport } from './shared/ui';

/** Chưa đăng nhập mới vào được. Đăng nhập/xác minh xong thì quay lại trang đã xin (state.from), mặc định về trang chính. */
function PublicOnly() {
    const session = useSession();
    const from = safeFrom(useLocation().state);
    if (!session) return <Outlet />;
    if (session.needsProfile) return <Navigate to="/complete-profile" replace state={from ? { from } : undefined} />;
    return <Navigate to={from ?? integration.homePath} replace />;
}

function ProfileSetup() {
    const session = useSession();
    const from = safeFrom(useLocation().state);
    const editing = useSearchParams()[0].has('edit');
    if (!session) return <Navigate to="/login" replace />;
    if (!session.needsProfile && !editing) return <Navigate to={from ?? integration.homePath} replace />;
    return <CompleteProfilePage />;
}

function Forbidden() {
    return <EmptyState message="Bạn không có quyền truy cập trang này." action={<Link to={integration.homePath}>Về trang chính</Link>} />;
}

function OnlyRoles({ roles, children }: { roles?: Role[]; children: ReactNode }) {
    const session = useSession();
    return !roles || (session && roles.includes(session.role)) ? <>{children}</> : <Forbidden />;
}

function AdminOnly() {
    return isAdmin(useSession()) ? <AdminPage /> : <Forbidden />;
}

/** Icon có sẵn là component; route cắm thêm đưa vào phần tử đã dựng (navIcon). */
function renderNavIcon(icon: Icon | ReactNode, active: boolean) {
    if (isValidElement(icon)) return icon;
    const Glyph = icon as Icon;
    return <Glyph size={20} weight={active ? 'fill' : 'regular'} aria-hidden />;
}

const SHORTCUT = { 'aria-hidden': true, tabIndex: -1 } as const;

/** Khung kiểu Facebook. Lối tắt trên thanh trên cùng chỉ để bấm chuột; bàn phím và trình đọc màn hình dùng menu bên trái. */
function Shell({ session, links }: { session: Session; links: { to: string; label: string; icon: Icon | ReactNode }[] }) {
    const social = useSocialSummary();
    const tabs = [
        { to: integration.homePath, label: 'Trang chủ', icon: HouseIcon },
        { to: '/courses', label: 'Khóa học', icon: BookOpenIcon },
        ...(session.role === 'GV'
            ? [{ to: '/students', label: 'Học viên', icon: UsersThreeIcon }, { to: '/exercises', label: 'Bài tập', icon: FilmStripIcon }]
            : [{ to: '/my-courses', label: 'Khóa của tôi', icon: GraduationCapIcon }]),
    ];
    return (
        <div className="shell">
            <a className="skip-link" href="#main">
                Bỏ qua điều hướng
            </a>
            <header className="rail">
                <div className="rail-start">
                    <Link to={integration.homePath} className="brand">
                        <Brand />
                    </Link>
                    <Link to="/search" className="topbar-search" {...SHORTCUT}>
                        <MagnifyingGlassIcon size={18} aria-hidden />
                        <span>Tìm kiếm trên AI Motion</span>
                    </Link>
                </div>
                <div className="topbar-tabs" aria-hidden="true">
                    {tabs.map(({ to, label, icon: Glyph }) => (
                        <NavLink key={to} to={to} title={label} tabIndex={-1}>
                            {({ isActive }) => <Glyph size={26} weight={isActive ? 'fill' : 'regular'} />}
                        </NavLink>
                    ))}
                </div>
                <div className="rail-user">
                    <Link to="/chat" className="topbar-round" title="Tin nhắn" {...SHORTCUT}>
                        <ChatCircleDotsIcon size={22} weight="fill" />
                        <UnreadBadge count={social.unreadMessages} />
                    </Link>
                    <Link to="/notifications" className="topbar-round" title="Thông báo" {...SHORTCUT}>
                        <BellIcon size={22} weight="fill" />
                        <UnreadBadge count={social.unreadNotifications} />
                    </Link>
                    <Link to="/profile" className="topbar-me" aria-label="Trang cá nhân">
                        <Avatar src={session.avatar} name={session.username} size={40} />
                    </Link>
                    <button type="button" className="rail-logout" aria-label="Đăng xuất" title="Đăng xuất" onClick={() => void logout()}>
                        <SignOutIcon size={20} aria-hidden />
                    </button>
                </div>
            </header>
            <nav className="rail-nav" aria-label="Điều hướng chính">
                <Link to="/profile" className="rail-me" {...SHORTCUT}>
                    <Avatar src={session.avatar} name={session.username} size={36} />
                    <span className="person-text">
                        <strong>{session.username}</strong>
                        <RoleBadge role={session.role} />
                    </span>
                </Link>
                {links.map(({ to, label, icon }) => (
                    <NavLink key={to} to={to}>
                        {({ isActive }) => (
                            <>
                                {renderNavIcon(icon, isActive)}
                                {label}
                            </>
                        )}
                    </NavLink>
                ))}
            </nav>
            <div className="shell-main">
                <OfflineBanner />
                <main id="main" className="content" tabIndex={-1}>
                    <Outlet />
                </main>
            </div>
            <aside className="shell-aside" aria-label="Gợi ý">
                <p className="aside-title">Mẹo quay video để được chấm đúng</p>
                <ul className="aside-tips">
                    <li>Quay đủ toàn thân, nơi đủ sáng.</li>
                    <li>Đặt máy cố định; quay một góc, hoặc cả hai góc trái và phải cho chính xác hơn.</li>
                    <li>Video dài ít nhất {MIN_VIDEO_SECONDS} giây, cùng động tác với bài mẫu.</li>
                    <li>Chấm điểm mất khoảng 1–3 phút, hãy đợi kết quả hiện ra.</li>
                </ul>
                <Contacts contacts={social.contacts} />
            </aside>
        </div>
    );
}

/** Mọi màn private nằm trong layout này: mất session là bị gỡ ngay và chuyển về login. */
function PrivateLayout() {
    const session = useSession();
    const { pathname, search, hash } = useLocation();
    // Thanh tab trên điện thoại cuộn ngang khi nhiều mục: luôn đưa mục đang mở vào tầm nhìn
    useEffect(() => {
        document.querySelector('.rail-nav a.active')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }, [pathname]);
    // Tài khoản được đăng nhập ở máy khác: máy này thoát ngay, không đợi lần gọi API kế tiếp mới biết.
    useRealtimeEvent('logged_in_elsewhere', () => clearSession('elsewhere'));
    // Hết phiên thì nhớ trang đang mở để đăng nhập lại là quay về đúng chỗ; chủ động đăng xuất thì không.
    if (!session) return <Navigate to="/login" replace state={getEndReason() === 'logout' ? undefined : { from: pathname + search + hash }} />;
    if (session.needsProfile) return <Navigate to="/complete-profile" replace />;

    const links: { to: string; label: string; icon: Icon | ReactNode }[] = [
        { to: '/courses', label: 'Khóa học', icon: BookOpenIcon },
        ...(session.role === 'GV'
            ? [
                  { to: '/students', label: 'Học viên', icon: UsersThreeIcon },
                  { to: '/requests', label: 'Yêu cầu', icon: UserPlusIcon },
                  { to: '/exercises', label: 'Bài tập', icon: FilmStripIcon },
              ]
            : [{ to: '/my-courses', label: 'Khóa của tôi', icon: GraduationCapIcon }]),
        { to: '/search', label: 'Tìm kiếm', icon: MagnifyingGlassIcon },
        ...integration.routes
            .filter((r) => r.navLabel && (!r.roles || r.roles.includes(session.role)))
            .map((r) => ({ to: r.path, label: r.navLabel!, icon: r.navIcon ?? SquaresFourIcon })),
        ...(isAdmin(session) ? [{ to: '/admin', label: 'Quản trị', icon: ShieldCheckIcon }] : []),
    ];

    // Bảng tin đứng đầu menu như Facebook
    links.sort((a, b) => Number(b.to === integration.homePath) - Number(a.to === integration.homePath));

    // key: đổi tài khoản thì dựng lại toàn bộ, không giữ dữ liệu cũ
    return <Shell key={getSessionRevision()} session={session} links={links} />;
}

export function AppRoutes() {
    return (
        <>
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
            <ToastViewport />
        </>
    );
}

export function App() {
    return (
        <BrowserRouter>
            <AppRoutes />
        </BrowserRouter>
    );
}

import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { Role } from '../../shared/api/types';
import { getEndReason } from '../../shared/session/session';
import { Notice, OfflineBanner } from '../../shared/ui';
import { CompleteProfileForm } from './CompleteProfileForm';
import { LoginForm } from './LoginForm';
import { SignupForm } from './SignupForm';
import { VerifyCodeForm } from './VerifyCodeForm';

function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
    return (
        <>
            <OfflineBanner />
            <main className="auth card">
                <h1>{title}</h1>
                {children}
            </main>
        </>
    );
}

export function LoginPage() {
    const reason = getEndReason();
    return (
        <AuthLayout title="Đăng nhập">
            {reason === 'expired' && <Notice>Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.</Notice>}
            {reason === 'locked' && <Notice>Tài khoản của bạn đã bị khóa.</Notice>}
            <LoginForm />
            <p>
                Chưa có tài khoản? <Link to="/signup">Đăng ký</Link> · <Link to="/verify">Xác minh tài khoản</Link>
            </p>
        </AuthLayout>
    );
}

export function SignupPage() {
    const navigate = useNavigate();
    return (
        <AuthLayout title="Đăng ký">
            <SignupForm onDone={(state) => navigate('/verify', { state })} />
            <p>
                Đã có tài khoản? <Link to="/login">Đăng nhập</Link>
            </p>
        </AuthLayout>
    );
}

export function VerifyPage() {
    const state = (useLocation().state ?? {}) as { phone?: string; code?: string; role?: Role };
    return (
        <AuthLayout title="Xác minh tài khoản">
            <VerifyCodeForm initialPhone={state.phone} initialCode={state.code} roleHint={state.role} />
            <p>
                <Link to="/login">Quay lại đăng nhập</Link>
            </p>
        </AuthLayout>
    );
}

export function CompleteProfilePage() {
    const navigate = useNavigate();
    // ?edit=1: người dùng đã có hồ sơ muốn đổi tên / ảnh (cùng API change_info_after_signup)
    const editing = useSearchParams()[0].has('edit');
    return (
        <AuthLayout title={editing ? 'Cập nhật hồ sơ' : 'Hoàn thiện hồ sơ'}>
            <CompleteProfileForm onDone={editing ? () => navigate('/profile') : undefined} />
        </AuthLayout>
    );
}

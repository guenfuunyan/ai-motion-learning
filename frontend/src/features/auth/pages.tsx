import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { VideoCameraIcon } from '@phosphor-icons/react';
import type { Role } from '../../shared/api/types';
import { getEndReason } from '../../shared/session/session';
import { Brand, Notice, OfflineBanner } from '../../shared/ui';
import { CompleteProfileForm } from './CompleteProfileForm';
import { LoginForm } from './LoginForm';
import { SignupForm } from './SignupForm';
import { safeFrom } from './redirect';
import { VerifyCodeForm } from './VerifyCodeForm';
import './auth.css';

/** Một nửa khung quay: góc định vị của máy quay quanh người tập. */
function AngleHalf({ label }: { label: string }) {
    return (
        <div className="stage-half">
            <span className="stage-label">{label}</span>
            <svg className="auth-frame" viewBox="0 0 100 100" preserveAspectRatio="none">
                <path
                    d="M0 14V0H14 M86 0H100V14 M100 86V100H86 M14 100H0V86"
                    vectorEffect="non-scaling-stroke"
                />
            </svg>
            <VideoCameraIcon size={32} aria-hidden />
        </div>
    );
}

function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
    return (
        <>
            <OfflineBanner />
            <div className="auth-shell">
                <main className="auth-main">
                    <h1>{title}</h1>
                    {children}
                </main>
                <aside className="auth-aside">
                    <div className="brand">
                        <Brand />
                    </div>
                    <div className="auth-story">
                        <p className="auth-claim">
                            Tập theo bài mẫu
                            <br />
                            quay từ hai góc.
                        </p>
                        <div className="stage stage-two auth-figure" aria-hidden="true">
                            <AngleHalf label="Góc trái" />
                            <AngleHalf label="Góc phải" />
                        </div>
                    </div>
                    {/* Chỉ kể những bước app đã làm được; nộp bài và chấm điểm chưa nối (xem NOI-CODE.md mục 9) */}
                    <ol className="auth-steps">
                        <li>
                            <strong>Chọn giảng viên</strong>
                            <span>Mỗi khóa học là một giảng viên.</span>
                        </li>
                        <li>
                            <strong>Đăng ký khóa học</strong>
                            <span>Giảng viên duyệt yêu cầu của bạn.</span>
                        </li>
                        <li>
                            <strong>Tập theo bài mẫu</strong>
                            <span>Xem video góc trái, góc phải và hỏi trong phần bình luận.</span>
                        </li>
                    </ol>
                </aside>
            </div>
        </>
    );
}

export function LoginPage() {
    const reason = getEndReason();
    const from = safeFrom(useLocation().state); // trang đã xin trước khi bị chuyển về đây, giữ lại khi sang màn xác minh
    return (
        <AuthLayout title="Đăng nhập">
            {reason === 'expired' && <Notice>Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.</Notice>}
            {reason === 'elsewhere' && <Notice>Tài khoản của bạn vừa được đăng nhập ở một thiết bị khác.</Notice>}
            {reason === 'locked' && <Notice>Tài khoản của bạn đã bị khóa.</Notice>}
            <LoginForm from={from} />
            <div className="auth-links">
                <p>
                    Chưa có tài khoản? <Link to="/signup">Đăng ký</Link>
                </p>
                <p>
                    Chưa nhập mã? <Link to="/verify" state={from ? { from } : undefined}>Xác minh tài khoản</Link>
                </p>
            </div>
        </AuthLayout>
    );
}

export function SignupPage() {
    const navigate = useNavigate();
    return (
        <AuthLayout title="Đăng ký">
            <SignupForm onDone={(state) => navigate('/verify', { state })} />
            <div className="auth-links">
                <p>
                    Đã có tài khoản? <Link to="/login">Đăng nhập</Link>
                </p>
            </div>
        </AuthLayout>
    );
}

export function VerifyPage() {
    const state = (useLocation().state ?? {}) as { phone?: string; code?: string; role?: Role };
    const from = safeFrom(state);
    return (
        <AuthLayout title="Xác minh tài khoản">
            <VerifyCodeForm initialPhone={state.phone} initialCode={state.code} roleHint={state.role} />
            <div className="auth-links">
                <p>
                    <Link to="/login" state={from ? { from } : undefined}>Quay lại đăng nhập</Link>
                </p>
            </div>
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

// [NOI:TRONG-06] Trang cá nhân: Dũng lo header, role, khóa học, trạng thái đã chặn, sửa hồ sơ, đổi mật khẩu;
// danh sách bài render qua PostItem (tự dùng PostCard của Trọng khi đã gán).
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowClockwiseIcon, ImageIcon, KeyIcon, PencilSimpleIcon, ProhibitIcon } from '@phosphor-icons/react';
import { integration } from '../../integration/registry';
import { Code, errorMessage, isCode } from '../../shared/api/errors';
import { readCache, writeCache } from '../../shared/cache/cache';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { can } from '../../shared/permissions/permissions';
import { RoleBadge } from '../../shared/permissions/RoleBadge';
import { listPosts } from '../../shared/posts/api';
import { getSession, useSession } from '../../shared/session/session';
import { AppButton, Avatar, EmptyState, ErrorBanner, ListStatus, Loading, Notice } from '../../shared/ui';
import { ChangePasswordForm } from '../auth/ChangePasswordForm';
import { listCoursesOfStudent } from '../courses/api';
import { RequestCourseButton } from '../courses/RequestCourseButton';
import { StudentList } from '../courses/StudentList';
import { PostItem } from '../interactions/PostItem';
import { getProfile, type Profile } from './api';
import { ProfileDetailsForm } from './ProfileDetailsForm';
import './profile.css';
import { useRealtimeEvent } from '../realtime';
import { PAGE_SIZE } from '../../config';

function StudentCourses({ studentId }: { studentId: string }) {
    const list = usePagedList({ key: studentId, fetchPage: (p) => listCoursesOfStudent(studentId, p), getId: (c) => c.id });
    return (
        <>
            <h2>Khóa học đang tham gia</h2>
            <StudentList students={list.items} />
            <ListStatus {...list} count={list.items.length} emptyMessage="Chưa tham gia khóa nào." onRetry={list.refresh} onLoadMore={list.loadMore} />
        </>
    );
}

function ProfilePosts({ profile }: { profile: Profile }) {
    const session = useSession()!;
    const list = usePagedList({ key: profile.id, fetchPage: (p) => listPosts(p, profile.id),
        fetchPrefix: (pages) => listPosts(0, profile.id, pages * PAGE_SIZE), getId: (p) => p.id });
    useRealtimeEvent('reconnected', () => {
        if (list.loading || list.loadingMore || list.error) list.revalidate();
    });
    const { SubmitExerciseButton, EditPostButton } = integration;
    return (
        <>
            <h2>Bài viết</h2>
            <div className="list">
                {list.items.map((post) => {
                    // Không dùng post.canEdit: khi GV xem trang người khác, server tính can_edit theo chủ trang.
                    const mine = post.author.id === session.userId && post.canEdit;
                    const editable = mine && can(session.role, 'manageExercise'); // server chỉ cho GV sửa
                    const submittable =
                        profile.role === 'GV' && !post.exerciseId && profile.isRelated && can(session.role, 'submitExercise');
                    return (
                        <PostItem
                            key={post.id}
                            post={post}
                            extra={
                                <>
                                    {submittable && SubmitExerciseButton && <SubmitExerciseButton exercise={post} teacherId={profile.id} />}
                                    {editable && EditPostButton && <EditPostButton post={post} onDone={list.refresh} />}
                                    {editable && !EditPostButton && !post.exerciseId && <Link to="/exercises">Sửa trong Quản lý bài tập</Link>}
                                </>
                            }
                        />
                    );
                })}
            </div>
            <ListStatus {...list} count={list.items.length} emptyMessage="Chưa có bài viết." onRetry={list.refresh} onLoadMore={list.loadMore} />
        </>
    );
}

function ProfileView({ userId }: { userId: string }) {
    const session = useSession()!;
    const own = userId === session.userId;
    const cacheKey = `profile:${userId}`;
    const [profile, setProfile] = useState(() => readCache<Profile>(cacheKey) ?? null);
    const [unavailable, setUnavailable] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [panel, setPanel] = useState<'details' | 'password' | ''>('');
    const [saved, setSaved] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        // Response về sau khi đã đăng xuất / đổi tài khoản thì bỏ, không được ghi lại cache.
        const viewer = getSession()?.userId;
        const stale = () => getSession()?.userId !== viewer;
        try {
            const fresh = await getProfile(own ? undefined : userId);
            if (stale()) return;
            setProfile(fresh);
            setUnavailable(false);
            writeCache(cacheKey, fresh);
        } catch (e) {
            if (stale()) return;
            if (isCode(e, Code.NO_DATA)) {
                // Bị chặn hoặc bị khóa: không được hiển thị cả bản cache
                setUnavailable(true);
                setProfile(null);
                writeCache(cacheKey, null);
            } else setError(errorMessage(e));
        } finally {
            setLoading(false);
        }
    }, [userId, own, cacheKey]);
    useEffect(() => void load(), [load]);

    if (unavailable) {
        return (
            <EmptyState
                message="Không thể xem trang cá nhân này (không tồn tại, đã bị khóa hoặc đã chặn bạn)."
                action={<Link to={integration.homePath}>Về trang chính</Link>}
            />
        );
    }
    if (!profile) return loading ? <Loading /> : <ErrorBanner message={error} onRetry={load} />;

    const { ChatButton, BlockButton } = integration;
    const openPanel = (next: 'details' | 'password') => {
        setSaved('');
        setPanel((current) => (current === next ? '' : next));
    };
    const done = (message: string) => {
        setPanel('');
        setSaved(message);
    };
    const followLabel = profile.role === 'GV' ? 'học viên' : 'khóa học';
    return (
        <>
            <ErrorBanner message={error} onRetry={load} />
            <div className="card profile">
                {/^https?:/.test(profile.coverImage) && (
                    <img className="profile-cover" src={profile.coverImage} alt="" width={896} height={220} />
                )}
                <div className="profile-head">
                    <Avatar src={profile.avatar} name={profile.username} size={80} />
                    <div className="profile-info">
                        <h1>{profile.username || '(chưa đặt tên)'}</h1>
                        <div className="profile-tags">
                            <RoleBadge role={profile.role} />
                            {profile.isBlocked && (
                                <span className="badge badge-error">
                                    <ProhibitIcon size={16} aria-hidden />
                                    Đã chặn
                                </span>
                            )}
                        </div>
                        {profile.description && <p className="profile-description">{profile.description}</p>}
                        <ul className="profile-stats">
                            <li>
                                <strong>{profile.postCount}</strong> bài viết
                            </li>
                            <li>
                                <strong>{profile.followCount}</strong> {followLabel}
                            </li>
                        </ul>
                    </div>
                </div>
                <div className="profile-actions">
                    {own && (
                        <Link to="/complete-profile?edit=1" className="btn btn-secondary">
                            <PencilSimpleIcon size={18} aria-hidden />
                            Sửa tên và ảnh
                        </Link>
                    )}
                    {own && (
                        <>
                            <AppButton variant="secondary" aria-expanded={panel === 'details'} onClick={() => openPanel('details')}>
                                <ImageIcon size={18} aria-hidden />
                                Sửa giới thiệu
                            </AppButton>
                            <AppButton variant="secondary" aria-expanded={panel === 'password'} onClick={() => openPanel('password')}>
                                <KeyIcon size={18} aria-hidden />
                                Đổi mật khẩu
                            </AppButton>
                        </>
                    )}
                    {/* Đang chặn thì ẩn chat và đăng ký khóa, chỉ còn nút bỏ chặn */}
                    {!own && !profile.isBlocked && profile.role === 'GV' && (
                        <RequestCourseButton teacherId={profile.id} status={profile.isRelated ? 'accepted' : 'none'} />
                    )}
                    {!own && !profile.isBlocked && ChatButton && <ChatButton userId={profile.id} userName={profile.username} />}
                    {!own && BlockButton && <BlockButton userId={profile.id} isBlocked={profile.isBlocked} onChanged={load} />}
                    <AppButton variant="link" className="profile-refresh" loading={loading} onClick={load}>
                        <ArrowClockwiseIcon size={18} aria-hidden />
                        Làm mới
                    </AppButton>
                </div>
            </div>
            {saved && <Notice>{saved}</Notice>}
            {own && panel === 'details' && (
                <ProfileDetailsForm
                    description={profile.description ?? ''}
                    onCancel={() => setPanel('')}
                    onSaved={() => {
                        done('Đã lưu hồ sơ.');
                        void load();
                    }}
                />
            )}
            {own && panel === 'password' && (
                <ChangePasswordForm onCancel={() => setPanel('')} onSaved={() => done('Đã đổi mật khẩu.')} />
            )}
            {profile.isBlocked ? (
                <EmptyState message="Bài viết và tương tác đang ẩn vì bạn đã chặn người này." />
            ) : (
                <>
                    {profile.role === 'HV' && <StudentCourses studentId={profile.id} />}
                    <ProfilePosts profile={profile} />
                </>
            )}
        </>
    );
}

export function ProfilePage() {
    const me = useSession()!.userId;
    const userId = useParams().userId ?? me;
    return (
        <section>
            <ProfileView key={userId} userId={userId} />
        </section>
    );
}

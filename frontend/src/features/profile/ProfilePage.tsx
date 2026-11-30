// [NOI:TRONG-06] Trang cá nhân: Dũng lo header, role, khóa học, trạng thái Blocked;
// danh sách bài render qua PostItem (tự dùng PostCard của Trọng khi đã gán).
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { integration } from '../../integration/registry';
import { Code, errorMessage, isCode } from '../../shared/api/errors';
import { readCache, writeCache } from '../../shared/cache/cache';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { can } from '../../shared/permissions/permissions';
import { RoleBadge } from '../../shared/permissions/RoleBadge';
import { listPosts } from '../../shared/posts/api';
import { getSession, useSession } from '../../shared/session/session';
import { Avatar, EmptyState, ErrorBanner, ListStatus, Loading, PageHeader } from '../../shared/ui';
import { listCoursesOfStudent } from '../courses/api';
import { RequestCourseButton } from '../courses/RequestCourseButton';
import { StudentList } from '../courses/StudentList';
import { PostItem } from '../interactions/PostItem';
import { getProfile, type Profile } from './api';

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
    const list = usePagedList({ key: profile.id, fetchPage: (p) => listPosts(p, profile.id), getId: (p) => p.id });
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
        return <EmptyState message="Không thể xem trang cá nhân này (không tồn tại, đã bị khóa hoặc đã chặn bạn)." />;
    }
    if (!profile) return loading ? <Loading /> : <ErrorBanner message={error} onRetry={load} />;

    const { ChatButton, BlockButton } = integration;
    return (
        <>
            <PageHeader title="Trang cá nhân" onRefresh={load} refreshing={loading} />
            <ErrorBanner message={error} onRetry={load} />
            <div className="card profile">
                {/^https?:/.test(profile.coverImage) && <img className="cover" src={profile.coverImage} alt="" />}
                <div className="row">
                    <Avatar src={profile.avatar} name={profile.username} size={96} />
                    <div>
                        <h2>{profile.username || '(chưa đặt tên)'}</h2>
                        <RoleBadge role={profile.role} />{' '}
                        {profile.isBlocked && <span className="badge badge-error">Blocked</span>}
                        <p>{profile.description}</p>
                        <small className="muted">
                            {profile.postCount} bài viết · {profile.followCount} {profile.role === 'GV' ? 'học viên' : 'khóa học'}
                        </small>
                    </div>
                </div>
                {own && (
                    <div className="row">
                        <Link to="/complete-profile?edit=1">Cập nhật tên / ảnh đại diện</Link>
                    </div>
                )}
                {!own && (
                    <div className="row">
                        {/* Đang chặn thì ẩn chat và đăng ký khóa, chỉ còn nút bỏ chặn */}
                        {!profile.isBlocked && profile.role === 'GV' && (
                            <RequestCourseButton teacherId={profile.id} status={profile.isRelated ? 'accepted' : 'none'} />
                        )}
                        {!profile.isBlocked && ChatButton && <ChatButton userId={profile.id} userName={profile.username} />}
                        {BlockButton && <BlockButton userId={profile.id} isBlocked={profile.isBlocked} onChanged={load} />}
                    </div>
                )}
            </div>
            {profile.isBlocked ? (
                <EmptyState message="Blocked: bạn đã chặn người này nên không xem được bài viết và không thể tương tác." />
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

import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { errorMessage, isNetworkError } from '../../shared/api/errors';
import type { PostSummary } from '../../shared/api/types';
import { readCache, writeCache } from '../../shared/cache/cache';
import { can } from '../../shared/permissions/permissions';
import { getPost } from '../../shared/posts/api';
import { accessLost, invalidatePosts, postKeys } from '../../shared/posts/cache';
import { getSessionRevision, useSession } from '../../shared/session/session';
import { ErrorBanner, Loading, PageHeader } from '../../shared/ui';
import { SubmitExerciseButton } from '../exercises/SubmitExerciseButton';
import { GradePanel } from '../grading/GradePanel';
import { GradeProgress } from '../grading/GradeProgress';
import { PostItem } from '../interactions/PostItem';
import { getProfile } from '../profile/api';
import { useRealtimeEvent } from '../realtime';

function PostDetail({ postId }: { postId: string }) {
    const { userId, role, token } = useSession()!;
    const navigate = useNavigate();
    const [post, setPost] = useState<PostSummary>();
    const [error, setError] = useState('');
    const [version, setVersion] = useState(0);
    const [eligibleAuthor, setEligibleAuthor] = useState('');
    const [ownedExercise, setOwnedExercise] = useState('');
    const refresh = () => { setPost(undefined); setError(''); setVersion((value) => value + 1); };
    useRealtimeEvent('reconnected', () => {
        if (!post || error) setVersion((value) => value + 1);
    });

    useEffect(() => {
        let active = true;
        const sessionRevision = getSessionRevision();
        const { detail } = postKeys(userId, postId);
        getPost(postId).then((loaded) => {
            if (!active || sessionRevision !== getSessionRevision()) return;
            if (loaded.isBlocked || loaded.banned) invalidatePosts(userId, postId);
            else writeCache(detail, loaded);
            setPost(loaded);
            setError('');
        }).catch((e) => {
            if (!active || sessionRevision !== getSessionRevision()) return;
            if (accessLost(e)) invalidatePosts(userId, postId);
            const saved = isNetworkError(e) ? readCache<PostSummary>(detail) : undefined;
            setPost(saved);
            setError(saved ? `${errorMessage(e)} Đang xem bản đã lưu của bài viết. Video cần kết nối mạng.` : errorMessage(e));
        });
        return () => { active = false; };
    }, [postId, userId, token, version]);

    const visible = post && !post.isBlocked && !post.banned;
    const authorToCheck = visible && !error && can(role, 'submitExercise') && !post.exerciseId && post.author.id !== userId ? post.author.id : '';
    const exerciseToCheck = visible && !error && can(role, 'regrade') ? post.exerciseId : '';

    useEffect(() => {
        if (!authorToCheck) return;
        let active = true;
        getProfile(authorToCheck).then((author) => {
            if (active) setEligibleAuthor(author.role === 'GV' && author.isRelated && !author.isBlocked ? authorToCheck : '');
        }).catch(() => { if (active) setEligibleAuthor(''); });
        return () => { active = false; };
    }, [authorToCheck, version]);

    useEffect(() => {
        if (!exerciseToCheck) return;
        let active = true;
        getPost(exerciseToCheck).then((exercise) => {
            if (active) setOwnedExercise(exercise.author.id === userId && !exercise.isBlocked && !exercise.banned ? exerciseToCheck : '');
        }).catch(() => { if (active) setOwnedExercise(''); });
        return () => { active = false; };
    }, [exerciseToCheck, userId, version]);

    return (
        <section className="post-page">
            <PageHeader title="Bài viết"><Link to="/feed">Về bảng tin</Link></PageHeader>
            <ErrorBanner message={error} onRetry={refresh} />
            {!post && !error && <Loading />}
            {post && (
                <PostItem post={post} onDeleted={() => navigate('/feed', { replace: true })} extra={visible ? (
                    <>
                        {authorToCheck && eligibleAuthor === authorToCheck && <SubmitExerciseButton exercise={post} teacherId={authorToCheck} />}
                        {post.exerciseId && (
                            <>
                                <Link to={`/posts/${encodeURIComponent(post.exerciseId)}`}>Xem bài tập mẫu</Link>
                                <GradePanel key={post.id} postId={post.id} cachedOnly={!!error} progress={<GradeProgress post={post} />}
                                    allowRegrade={!!exerciseToCheck && ownedExercise === exerciseToCheck} />
                            </>
                        )}
                    </>
                ) : undefined} />
            )}
        </section>
    );
}

export function PostDetailPage() {
    const { postId } = useParams();
    return postId && <PostDetail key={postId} postId={postId} />;
}

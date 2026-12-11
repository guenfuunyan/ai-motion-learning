import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { errorMessage } from '../../shared/api/errors';
import type { PostSummary } from '../../shared/api/types';
import { can } from '../../shared/permissions/permissions';
import { getPost } from '../../shared/posts/api';
import { useSession } from '../../shared/session/session';
import { ErrorBanner, Loading, PageHeader } from '../../shared/ui';
import { SubmitExerciseButton } from '../exercises/SubmitExerciseButton';
import { GradePanel } from '../grading/GradePanel';
import { PostItem } from '../interactions/PostItem';
import { getProfile } from '../profile/api';

function PostDetail({ postId }: { postId: string }) {
    const { userId, role } = useSession()!;
    const [post, setPost] = useState<PostSummary>();
    const [error, setError] = useState('');
    const [version, setVersion] = useState(0);
    const [eligibleAuthor, setEligibleAuthor] = useState('');
    const [ownedExercise, setOwnedExercise] = useState('');
    const refresh = () => { setError(''); setVersion((value) => value + 1); };

    useEffect(() => {
        let active = true;
        getPost(postId).then((loaded) => {
            if (active) setPost(loaded);
        }).catch((e) => {
            if (active) {
                setPost(undefined);
                setError(errorMessage(e));
            }
        });
        return () => { active = false; };
    }, [postId, userId, version]);

    const visible = post && !post.isBlocked && !post.banned;
    const authorToCheck = visible && can(role, 'submitExercise') && !post.exerciseId && post.author.id !== userId ? post.author.id : '';
    const exerciseToCheck = visible && can(role, 'regrade') ? post.exerciseId : '';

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
            if (active) setOwnedExercise(exercise.author.id === userId ? exerciseToCheck : '');
        }).catch(() => { if (active) setOwnedExercise(''); });
        return () => { active = false; };
    }, [exerciseToCheck, userId, version]);

    return (
        <section>
            <PageHeader title="Bài viết"><Link to="/feed">Về bảng tin</Link></PageHeader>
            <ErrorBanner message={error} onRetry={refresh} />
            {!post && !error && <Loading />}
            {post && (
                <PostItem post={post} extra={visible ? (
                    <>
                        {authorToCheck && eligibleAuthor === authorToCheck && <SubmitExerciseButton exercise={post} teacherId={authorToCheck} />}
                        {post.exerciseId && (
                            <>
                                <Link to={`/posts/${encodeURIComponent(post.exerciseId)}`}>Xem bài tập mẫu</Link>
                                <GradePanel key={post.id} postId={post.id} allowRegrade={!!exerciseToCheck && ownedExercise === exerciseToCheck} />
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

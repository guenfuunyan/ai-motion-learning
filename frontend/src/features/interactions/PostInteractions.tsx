// [NOI:TRONG-08] Điểm nối chính với bài viết: <PostInteractions post={post} /> gồm Like, Bình luận, Báo cáo.
import { useState } from 'react';
import type { PostSummary } from '../../shared/api/types';
import { readCache, writeCache } from '../../shared/cache/cache';
import { useSession } from '../../shared/session/session';
import { AppButton } from '../../shared/ui';
import { CommentSection } from './CommentSection';
import { LikeButton } from './LikeButton';
import { ReportModal } from './ReportModal';

/** Lý do không được tương tác; '' = được phép. */
export function interactionBlockReason(post: Pick<PostSummary, 'isBlocked' | 'canComment' | 'banned'>): string {
    if (post.isBlocked) return 'Blocked: không thể tương tác.';
    if (!post.canComment) return 'Bài viết đã bị khóa.';
    if (post.banned) return 'Tài khoản đăng bài đã bị khóa.';
    return '';
}

export function PostInteractions({ post }: { post: PostSummary }) {
    const { userId } = useSession()!;
    const reportKey = `reported:${userId}:${post.id}`;
    const [showComments, setShowComments] = useState(false);
    const [reporting, setReporting] = useState(false);
    const [added, setAdded] = useState(0);
    const [reported, setReported] = useState(() => !!readCache(reportKey));
    const reason = interactionBlockReason(post);

    return (
        <div className="interactions">
            <div className="row actions">
                <LikeButton postId={post.id} initialLiked={post.isLiked} initialCount={post.likeCount} disabled={!!reason} />
                <AppButton variant="link" aria-expanded={showComments} disabled={!!reason} onClick={() => setShowComments((v) => !v)}>
                    💬 Bình luận · {post.commentCount + added}
                </AppButton>
                {post.author.id !== userId && (
                    <AppButton variant="link" disabled={!!reason || reported} onClick={() => setReporting(true)}>
                        🚩 {reported ? 'Đã báo cáo' : 'Báo cáo'}
                    </AppButton>
                )}
            </div>
            {reason && <small className="muted">{reason}</small>}
            {showComments && !reason && <CommentSection postId={post.id} onAdded={() => setAdded((n) => n + 1)} />}
            {reporting && (
                <ReportModal
                    postId={post.id}
                    onClose={() => setReporting(false)}
                    onReported={() => {
                        setReported(true);
                        writeCache(reportKey, 1);
                    }}
                />
            )}
        </div>
    );
}

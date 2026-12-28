// [NOI:TRONG-08] Điểm nối chính với bài viết: <PostInteractions post={post} /> gồm Like, Bình luận, Báo cáo.
import { useState } from 'react';
import { ChatCircleIcon, FlagIcon, LockSimpleIcon } from '@phosphor-icons/react';
import type { PostSummary } from '../../shared/api/types';
import { readCache, writeCache } from '../../shared/cache/cache';
import { useSession } from '../../shared/session/session';
import { AppButton } from '../../shared/ui';
import { CommentSection } from './CommentSection';
import { LikeButton } from './LikeButton';
import { ReportModal } from './ReportModal';
import './interactions.css';

/** Lý do không được tương tác; '' = được phép. */
export function interactionBlockReason(post: Pick<PostSummary, 'isBlocked' | 'canComment' | 'banned'>): string {
    if (post.isBlocked) return 'Đã chặn: không thể tương tác.';
    if (!post.canComment) return 'Bài viết đã bị khóa.';
    if (post.banned) return 'Tài khoản đăng bài đã bị khóa.';
    return '';
}

export function PostInteractions({ post, onRefresh }: {
    post: PostSummary;
    onRefresh: (fallback?: { liked: boolean; count: number }) => Promise<void>;
}) {
    const { userId } = useSession()!;
    const reportKey = `reported:${userId}:${post.id}`;
    const [showComments, setShowComments] = useState(false);
    const [reporting, setReporting] = useState(false);
    const [reported, setReported] = useState(() => !!readCache(reportKey));
    const reason = interactionBlockReason(post);

    return (
        <div className="interactions">
            <div className="actions">
                <LikeButton postId={post.id} liked={post.isLiked} count={post.likeCount} commentCount={post.commentCount} disabled={!!reason} onRefresh={onRefresh} />
                <AppButton variant="link" aria-expanded={showComments} disabled={!!reason} onClick={() => setShowComments((v) => !v)}>
                    <ChatCircleIcon size={20} weight={showComments ? 'fill' : 'regular'} aria-hidden />
                    <span>
                        Bình luận <span className="sr-only">{post.commentCount}</span>
                    </span>
                </AppButton>
                {post.author.id !== userId && (
                    <AppButton variant="link" className="action-report" disabled={!!reason || reported} onClick={() => setReporting(true)}>
                        <FlagIcon size={20} weight={reported ? 'fill' : 'regular'} aria-hidden />
                        {reported ? 'Đã báo cáo' : 'Báo cáo'}
                    </AppButton>
                )}
            </div>
            {reason && (
                <small className="interaction-reason">
                    <LockSimpleIcon size={16} aria-hidden />
                    {reason}
                </small>
            )}
            {showComments && !reason && <CommentSection postId={post.id} onAdded={() => { void onRefresh(); }} />}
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

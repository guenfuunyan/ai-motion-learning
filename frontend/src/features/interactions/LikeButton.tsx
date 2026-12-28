import { useRef, useState } from 'react';
import { ThumbsUpIcon } from '@phosphor-icons/react';
import { errorMessage } from '../../shared/api/errors';
import { AppButton } from '../../shared/ui';
import { likePost } from './api';

interface Props {
    postId: string;
    liked: boolean;
    count: number;
    commentCount?: number;
    disabled?: boolean;
    onRefresh: (fallback?: { liked: boolean; count: number }) => Promise<void>;
}

/** Optimistic UI: đổi ngay, rollback nếu API lỗi. */
export function LikeButton({ postId, liked, count, commentCount = 0, disabled, onRefresh }: Props) {
    const [optimistic, setOptimistic] = useState<{ liked: boolean; count: number }>();
    const [error, setError] = useState('');
    const inFlight = useRef(false); // API là toggle nên tuyệt đối không gửi chồng

    const state = optimistic ?? { liked, count };

    async function toggle() {
        if (disabled || inFlight.current) return;
        inFlight.current = true;
        setError('');
        setOptimistic({ liked: !liked, count: Math.max(0, count + (liked ? -1 : 1)) });
        try {
            await onRefresh(await likePost(postId));
        } catch (e) {
            setError(errorMessage(e));
            void onRefresh();
        } finally {
            inFlight.current = false;
            setOptimistic(undefined);
        }
    }

    return (
        <>
            {(state.count > 0 || commentCount > 0) && (
                <div className="post-summary num" aria-hidden="true">
                    {state.count > 0 && <span><i><ThumbsUpIcon size={11} weight="fill" /></i>{state.count}</span>}
                    {commentCount > 0 && <span>{commentCount} bình luận</span>}
                </div>
            )}
            <AppButton
                variant="link"
                className={state.liked ? 'liked' : ''}
                aria-pressed={state.liked}
                disabled={disabled || !!optimistic}
                onClick={toggle}
            >
                <ThumbsUpIcon size={20} weight={state.liked ? 'fill' : 'regular'} aria-hidden />
                <span>
                    Thích <span className="sr-only">{state.count}</span>
                </span>
            </AppButton>
            {error && (
                <span className="field-error like-error" role="alert">
                    {error}
                </span>
            )}
        </>
    );
}

import { useEffect, useRef, useState } from 'react';
import { ThumbsUpIcon } from '@phosphor-icons/react';
import { errorMessage } from '../../shared/api/errors';
import { AppButton } from '../../shared/ui';
import { likePost } from './api';

interface Props {
    postId: string;
    initialLiked: boolean;
    initialCount: number;
    disabled?: boolean;
}

/** Optimistic UI: đổi ngay, rollback nếu API lỗi. */
export function LikeButton({ postId, initialLiked, initialCount, disabled }: Props) {
    const [state, setState] = useState({ liked: initialLiked, count: initialCount });
    const [error, setError] = useState('');
    const inFlight = useRef(false); // API là toggle nên tuyệt đối không gửi chồng

    useEffect(() => {
        if (!inFlight.current) setState({ liked: initialLiked, count: initialCount });
    }, [postId, initialLiked, initialCount]);

    async function toggle() {
        if (inFlight.current) return;
        inFlight.current = true;
        const before = state;
        setError('');
        setState({ liked: !before.liked, count: Math.max(0, before.count + (before.liked ? -1 : 1)) });
        try {
            setState(await likePost(postId));
        } catch (e) {
            setState(before);
            setError(errorMessage(e));
        } finally {
            inFlight.current = false;
        }
    }

    return (
        <>
            <AppButton
                variant="link"
                className={state.liked ? 'liked' : ''}
                aria-pressed={state.liked}
                disabled={disabled}
                onClick={toggle}
            >
                <ThumbsUpIcon size={18} weight={state.liked ? 'fill' : 'regular'} aria-hidden />
                <span>
                    Thích <span className="num">{state.count}</span>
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

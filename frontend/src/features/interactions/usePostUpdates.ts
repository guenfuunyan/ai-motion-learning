import { useEffect, useRef, useState } from 'react';
import type { PostSummary } from '../../shared/api/types';
import { getPost } from '../../shared/posts/api';
import { accessLost, cachePostUpdate, getInteractionRevision, invalidatePosts } from '../../shared/posts/cache';
import { getSession, getSessionRevision, useSession, type Session } from '../../shared/session/session';
import { useRealtimeEvent } from '../realtime';

type Result = PostSummary | 'inaccessible' | undefined;
type Pending = { revision: number; promise: Promise<Result> };
const requests = new Map<string, Pending>();
let activeReads = 0;
const waitingReads: Array<() => void> = [];

async function acquireRead(): Promise<() => void> {
    if (activeReads < 4) activeReads++;
    else await new Promise<void>((resolve) => waitingReads.push(resolve));
    return () => {
        const next = waitingReads.shift();
        if (next) next();
        else activeReads--;
    };
}

function isCurrent(session: Session, sessionRevision: number) {
    const active = getSession();
    return sessionRevision === getSessionRevision() && active?.userId === session.userId && active.token === session.token;
}

function refreshPost(session: Session, postId: string, sessionRevision: number): Promise<Result> {
    const key = JSON.stringify([sessionRevision, session.userId, postId]);
    const pending = requests.get(key);
    if (pending) {
        pending.revision++;
        return pending.promise;
    }

    const entry: Pending = { revision: 0, promise: Promise.resolve().then(async () => {
        while (isCurrent(session, sessionRevision)) {
            const release = await acquireRead();
            if (!isCurrent(session, sessionRevision)) { release(); return; }
            const revision = entry.revision;
            const cacheRevision = getInteractionRevision(session.userId, postId);
            let result: Result;
            try {
                result = await getPost(postId);
            } catch (error) {
                if (accessLost(error)) result = 'inaccessible';
            } finally {
                release();
            }
            if (!isCurrent(session, sessionRevision)) return;
            if (revision !== entry.revision || cacheRevision !== getInteractionRevision(session.userId, postId)) continue;
            if (result === 'inaccessible') invalidatePosts(session.userId, postId);
            else if (result) cachePostUpdate(session.userId, result);
            return result;
        }
    }).finally(() => requests.delete(key)) };
    requests.set(key, entry);
    return entry.promise;
}

export function usePostUpdates(post: PostSummary) {
    const session = useSession();
    const sessionRevision = getSessionRevision();
    const generation = useRef(0);
    const purpose = JSON.stringify([session?.userId, session?.token, post.id]);
    const [fresh, setFresh] = useState<{ purpose: string; result: Exclude<Result, undefined> }>();
    const mounted = useRef(false);
    useEffect(() => {
        mounted.current = true;
        if (session && getInteractionRevision(session.userId, post.id)) void refresh();
        return () => { mounted.current = false; generation.current++; };
    }, [session?.userId, session?.token, post.id]);

    async function refresh(fallback?: { liked: boolean; count: number }) {
        if (!session || !isCurrent(session, sessionRevision)) return;
        const mine = ++generation.current;
        const result = await refreshPost(session, post.id, sessionRevision);
        if (!mounted.current || mine !== generation.current || !isCurrent(session, sessionRevision)) return;
        if (result) setFresh({ purpose, result });
        else if (fallback) {
            setFresh((previous) => {
                if (previous?.purpose === purpose && previous.result === 'inaccessible') return previous;
                const shown = previous?.purpose === purpose && typeof previous.result === 'object' ? previous.result : post;
                return { purpose, result: { ...shown, isLiked: fallback.liked, likeCount: fallback.count } };
            });
        }
    }

    useRealtimeEvent('post_updated', (update) => {
        if (update.postId === post.id) void refresh();
    });
    useRealtimeEvent('reconnected', () => { void refresh(); });

    const result = fresh?.purpose === purpose ? fresh.result : undefined;
    return { post: result === 'inaccessible' ? { ...post, isBlocked: true, videos: [], described: '' } : result ?? post, refresh };
}

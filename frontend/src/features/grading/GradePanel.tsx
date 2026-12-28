import { useEffect, useState, type ReactNode } from 'react';
import { errorMessage, isNetworkError } from '../../shared/api/errors';
import { readCache, removeCache, writeCache } from '../../shared/cache/cache';
import { accessLost, invalidatePosts, postKeys } from '../../shared/posts/cache';
import { getSession, useSession } from '../../shared/session/session';
import { AppButton, ErrorBanner } from '../../shared/ui';
import { getGrade, regradePost, type GradeResult } from './api';
import { GradeDetails } from './GradeDetails';
import { GradeReport } from './GradeReport';
import { subscribeRealtimeEvent } from '../realtime';

const POLL_INTERVAL = 12_000;
const MAX_WAIT = 10 * 60_000;
const points = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

type SavedGrade = { score: string | number; detail?: string | null } | { previousFailure: string };

function savedResult(key: string): GradeResult | undefined {
    const saved = readCache<SavedGrade>(key);
    if (saved && 'score' in saved) return { status: 'success', score: saved.score, detail: saved.detail };
}

export function GradePanel({ postId, allowRegrade, cachedOnly, progress }: {
    postId: string;
    allowRegrade: boolean;
    cachedOnly: boolean;
    /** Hiện ngay dưới điểm khi đã chấm xong. */
    progress?: ReactNode;
}) {
    const { userId, token } = useSession()!;
    const { grade } = postKeys(userId, postId);
    const [attempt, setAttempt] = useState<{ previousFailure?: string }>(() => {
        const saved = readCache<SavedGrade>(grade);
        return saved && 'previousFailure' in saved ? { previousFailure: saved.previousFailure } : {};
    });
    const [result, setResult] = useState<GradeResult>({ status: 'processing' });
    const [error, setError] = useState('');
    const [retrying, setRetrying] = useState(false);

    useEffect(() => {
        if (cachedOnly) {
            const saved = savedResult(grade);
            if (saved) setResult(saved);
            return;
        }
        const started = Date.now();
        let timer: ReturnType<typeof setTimeout>;
        const controller = new AbortController();
        let inFlight = false;
        let refreshRequested = false;
        const active = () => !controller.signal.aborted && getSession()?.userId === userId && getSession()?.token === token;

        function refresh() {
            clearTimeout(timer);
            if (!active()) return;
            if (inFlight) {
                refreshRequested = true;
                return;
            }
            void poll();
        }

        async function poll() {
            inFlight = true;
            let continuePolling = false;
            try {
                const next = await getGrade(postId, attempt.previousFailure, controller.signal);
                if (!active()) return;
                setResult(next);
                setError('');
                // Liên kết tải có thể hết hạn hoặc chứa chữ ký, chỉ giữ điểm và sai lệch.
                if (next.status === 'success') writeCache(grade, { score: next.score, detail: next.detail });
                else if (next.status === 'failed' || !attempt.previousFailure) removeCache(grade);
                continuePolling = next.status === 'processing';
            } catch (e) {
                if (!active()) return;
                if (accessLost(e)) invalidatePosts(userId, postId);
                const saved = isNetworkError(e) ? savedResult(grade) : undefined;
                if (saved) setResult(saved);
                setError(saved ? `${errorMessage(e)} Đang xem kết quả đã lưu.` : errorMessage(e));
                continuePolling = isNetworkError(e);
            } finally {
                inFlight = false;
                if (active()) {
                    if (refreshRequested) {
                        refreshRequested = false;
                        refresh();
                    } else if (continuePolling) {
                        if (Date.now() - started >= MAX_WAIT) {
                            setError('Chưa nhận được kết quả. Bạn có thể kiểm tra lại sau.');
                        } else {
                            timer = setTimeout(refresh, POLL_INTERVAL);
                        }
                    }
                }
            }
        }

        const unsubscribeUpdate = subscribeRealtimeEvent('post_updated', (update) => {
            if (update.postId === postId && update.type === 'comment') refresh();
        });
        const unsubscribeReconnect = subscribeRealtimeEvent('reconnected', refresh);
        refresh();
        return () => {
            controller.abort();
            clearTimeout(timer);
            unsubscribeUpdate();
            unsubscribeReconnect();
        };
    }, [postId, attempt, cachedOnly, grade, userId, token]);

    function checkAgain() {
        setError('');
        setResult({ status: 'processing' });
        setAttempt({ ...attempt });
    }

    async function regrade() {
        if (!allowRegrade || retrying || result.status !== 'failed') return;
        setRetrying(true);
        setError('');
        try {
            await regradePost(postId);
            if (getSession()?.userId !== userId) return;
            writeCache(grade, { previousFailure: result.commentId });
            setResult({ status: 'processing' });
            setAttempt({ previousFailure: result.commentId });
        } catch (e) {
            if (accessLost(e)) {
                invalidatePosts(userId, postId);
                setResult({ status: 'processing' });
            }
            setError(errorMessage(e));
        } finally {
            setRetrying(false);
        }
    }

    const detail = result.status === 'success' && result.detail && <GradeDetails detail={result.detail} />;
    return (
        <section className="grading-result" aria-label="Kết quả chấm AI">
            <h2>Kết quả chấm AI</h2>
            {result.status === 'processing' && !error && <p role="status">{cachedOnly ? 'Chưa có kết quả đã lưu.' : 'Đang chấm điểm…'}</p>}
            {result.status === 'success' && (
                <>
                    <p className="grading-score" role="status">Điểm: {Number.isFinite(Number(result.score)) ? points.format(Number(result.score)) : result.score}</p>
                    {!cachedOnly && progress}
                    {cachedOnly ? detail : <GradeReport postId={postId} fallback={detail} />}
                    {(result.htmlUrl || result.zipUrl) && (
                        <div className="row">
                            {result.htmlUrl && <a href={result.htmlUrl} target="_blank" rel="noopener noreferrer">Xem báo cáo HTML</a>}
                            {result.zipUrl && <a href={result.zipUrl} target="_blank" rel="noopener noreferrer" download>Tải báo cáo ZIP</a>}
                        </div>
                    )}
                </>
            )}
            {result.status === 'failed' && (
                <>
                    <p role="status">Không thể chấm điểm.</p>
                    {result.message && <p className="grading-detail">{result.message}</p>}
                    {allowRegrade && <AppButton variant="secondary" loading={retrying} onClick={() => void regrade()}>Chấm lại</AppButton>}
                </>
            )}
            <ErrorBanner message={error} onRetry={result.status !== 'failed' ? checkAgain : undefined} />
        </section>
    );
}

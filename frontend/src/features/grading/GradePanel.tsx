import { useEffect, useState } from 'react';
import { errorMessage } from '../../shared/api/errors';
import { AppButton, ErrorBanner } from '../../shared/ui';
import { getGrade, regradePost, type GradeResult } from './api';
import { GradeDetails } from './GradeDetails';

const POLL_INTERVAL = 12_000;
const MAX_WAIT = 10 * 60_000;

export function GradePanel({ postId, allowRegrade }: { postId: string; allowRegrade: boolean }) {
    const [attempt, setAttempt] = useState<{ previousFailure?: string }>({});
    const [result, setResult] = useState<GradeResult>({ status: 'processing' });
    const [error, setError] = useState('');
    const [retrying, setRetrying] = useState(false);

    useEffect(() => {
        const started = Date.now();
        let timer: ReturnType<typeof setTimeout>;
        const controller = new AbortController();

        async function poll() {
            try {
                const next = await getGrade(postId, attempt.previousFailure, controller.signal);
                if (controller.signal.aborted) return;
                setResult(next);
                if (next.status !== 'processing') return;
                if (Date.now() - started >= MAX_WAIT) {
                    setError('Chưa nhận được kết quả. Bạn có thể kiểm tra lại sau.');
                    return;
                }
                timer = setTimeout(() => void poll(), POLL_INTERVAL);
            } catch (e) {
                if (!controller.signal.aborted) setError(errorMessage(e));
            }
        }

        void poll();
        return () => {
            controller.abort();
            clearTimeout(timer);
        };
    }, [postId, attempt]);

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
            setResult({ status: 'processing' });
            setAttempt({ previousFailure: result.commentId });
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setRetrying(false);
        }
    }

    return (
        <section className="grading-result" aria-label="Kết quả chấm AI">
            <h2>Kết quả chấm AI</h2>
            {result.status === 'processing' && !error && <p role="status">Đang chấm điểm…</p>}
            {result.status === 'success' && (
                <>
                    <p className="grading-score" role="status">Điểm: {result.score}</p>
                    {result.detail && <GradeDetails detail={result.detail} />}
                </>
            )}
            {result.status === 'failed' && (
                <>
                    <p role="status">Không thể chấm điểm.</p>
                    {result.message && <p className="grading-detail">{result.message}</p>}
                    {allowRegrade && <AppButton variant="secondary" loading={retrying} onClick={() => void regrade()}>Chấm lại</AppButton>}
                </>
            )}
            <ErrorBanner message={error} onRetry={result.status === 'processing' ? checkAgain : undefined} />
        </section>
    );
}

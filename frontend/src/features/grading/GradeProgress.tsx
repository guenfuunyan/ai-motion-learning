import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { PostSummary } from '../../shared/api/types';
import { formatDateTime, formatRelative } from '../../shared/format/date';
import { listPosts } from '../../shared/posts/api';
import { getGrade } from './api';

// shortcut: chỉ tìm trong 50 bài gần nhất của học viên và hỏi điểm từng bài; cần xem dài hơn thì thêm API riêng
const RECENT_POSTS = 50;
const MAX_ATTEMPTS = 6;

const points = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

interface Attempt {
    id: string;
    created: string;
    score: number;
}

async function loadAttempts(post: PostSummary, signal: AbortSignal): Promise<Attempt[]> {
    const { items } = await listPosts(0, post.author.id, RECENT_POSTS);
    const same = items.filter((item) => item.exerciseId === post.exerciseId && item.created <= post.created && item.id !== post.id);
    const latest = [...same, post].sort((a, b) => a.created.localeCompare(b.created)).slice(-MAX_ATTEMPTS);
    if (latest.length < 2) return [];
    const graded = await Promise.all(latest.map(async ({ id, created }) => {
        const grade = await getGrade(id, undefined, signal);
        return grade.status === 'success' ? [{ id, created, score: Number(grade.score) }] : [];
    }));
    return graded.flat().filter((attempt) => Number.isFinite(attempt.score));
}

/** So điểm bài này với các lần nộp trước cho cùng bài mẫu. Mới nộp một lần, hoặc lỗi mạng, thì không hiện gì. */
export function GradeProgress({ post }: { post: PostSummary }) {
    const [attempts, setAttempts] = useState<Attempt[]>([]);

    useEffect(() => {
        const controller = new AbortController();
        loadAttempts(post, controller.signal).then(
            (next) => { if (!controller.signal.aborted) setAttempts(next); },
            () => undefined, // phần xem thêm, lỗi thì vẫn còn điểm của bài
        );
        return () => controller.abort();
    }, [post]);

    const current = attempts[attempts.length - 1];
    const previous = attempts[attempts.length - 2];
    if (!previous || current.id !== post.id) return null;
    const change = Math.round((current.score - previous.score) * 10) / 10;
    return (
        <section className="grading-distances" aria-label="Tiến bộ qua các lần nộp">
            <h3>Tiến bộ qua các lần nộp</h3>
            <p>
                {change > 0 && <>Tốt hơn lần trước <strong>{points.format(change)} điểm</strong>. Tiếp tục như vậy nhé.</>}
                {change < 0 && <>Thấp hơn lần trước <strong>{points.format(-change)} điểm</strong>. Xem phần nên sửa ở dưới rồi tập lại.</>}
                {change === 0 && 'Bằng điểm lần trước.'}
            </p>
            <ul>
                {attempts.map((attempt) => (
                    <li key={attempt.id}>
                        {attempt.id === post.id
                            ? <strong>Bài này</strong>
                            : <Link to={`/posts/${encodeURIComponent(attempt.id)}`} title={formatDateTime(attempt.created)}>{formatRelative(attempt.created)}</Link>}
                        <span className="grading-distance-track" aria-hidden>
                            <span style={{ width: `${Math.min(100, Math.max(0, attempt.score))}%` }} />
                        </span>
                        <span>{points.format(attempt.score)}</span>
                    </li>
                ))}
            </ul>
        </section>
    );
}

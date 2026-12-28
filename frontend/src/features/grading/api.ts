import { API_URL, PAGE_SIZE, SYSTEM_BOT_ID } from '../../config';
import { ApiError, Code } from '../../shared/api/errors';
import { apiRequest, orIfNoData } from '../../shared/api/http';

interface SystemComment {
    id: string;
    comment: string | null;
    score?: string | number | null;
    detail_mistakes?: string | null;
    // Trường tùy chọn theo ví dụ của nhóm. BE hiện chưa trả hai trường này.
    report_html_url?: string;
    report_zip_url?: string;
    poster?: { id: string };
}

export type GradeResult =
    | { status: 'processing' }
    | { status: 'success'; score: string | number; detail?: string | null; htmlUrl?: string; zipUrl?: string }
    | { status: 'failed'; commentId: string; message: string | null };

function reportUrl(value: unknown) {
    if (typeof value !== 'string') return;
    const path = value.trim();
    if (!/^(https?:\/\/[^/]|\/(?!\/))/i.test(path) || /[\\\s]/.test(path)) return;
    try {
        const url = new URL(path, new URL(API_URL, window.location.origin));
        if (url.username || url.password || !['http:', 'https:'].includes(url.protocol)) return;
        return url.href;
    } catch {
        return;
    }
}

export async function getGrade(postId: string, previousFailure?: string, signal?: AbortSignal): Promise<GradeResult> {
    // Backend xếp comment mới nhất trước. Kết quả AI có thể bị đẩy sang trang sau.
    for (let page = 0; ; page++) {
        signal?.throwIfAborted();
        const data = await orIfNoData(
            apiRequest<{ data: SystemComment[]; is_blocked?: string }>('get_comment', {
                body: { id: postId, index: String(page), count: String(PAGE_SIZE) },
            }),
            { data: [] },
        );
        signal?.throwIfAborted();
        if (data.is_blocked === '1') throw new ApiError(Code.NOT_ACCESS);

        const comment = data.data.find((item) => item.poster?.id === SYSTEM_BOT_ID);
        if (comment?.score != null) {
            return {
                status: 'success', score: comment.score, detail: comment.detail_mistakes,
                htmlUrl: reportUrl(comment.report_html_url),
                zipUrl: reportUrl(comment.report_zip_url),
            };
        }
        if (comment) {
            if (previousFailure === comment.id) return { status: 'processing' };
            return { status: 'failed', commentId: comment.id, message: comment.comment };
        }
        if (data.data.length < PAGE_SIZE) return { status: 'processing' };
    }
}

export interface ReportJoint {
    /** Tên góc của engine, ví dụ elbow_L. */
    code: string;
    label: string;
    teacher_deg: number;
    student_deg: number;
    difference_deg: number;
}

export interface ReportSegment {
    index: number;
    student_start_s: number;
    student_end_s: number;
    worst_teacher_time_s: number;
    worst_student_time_s: number;
    deduction: number;
    share_percent: number;
    reason: string;
    joints: ReportJoint[];
    image_url?: string;
}

/** Hai khung xương 3D (22 khớp SMPL, cm, y hướng lên) đã căn thời gian. Chỉ có khi chấm bằng GVHMR. */
export interface ReportMotion {
    bones: [number, number][];
    /** Mỗi bước: 66 số x, y, z liền nhau. */
    teacher: number[][];
    student: number[][];
    teacher_s: number[];
    student_s: number[];
    /** Mỗi bước: thứ tự trong bones của các xương lệch. */
    bad: number[][];
}

export interface SideReport {
    side: 'left' | 'right';
    label: string;
    score: number;
    raw_distance: number;
    report: {
        score_scale_degrees?: number | null;
        total_deduction: number;
        deciding_joints?: { label: string; share_percent: number }[];
        segments: ReportSegment[];
        motion?: ReportMotion;
    };
}

export interface GradingReport {
    average_score: number;
    sides: SideReport[];
}

/** Báo cáo giải thích điểm (điểm trừ từng đoạn + ảnh bộ xương). Bài chấm kiểu cũ chưa có thì trả undefined. */
export async function getGradingReport(postId: string, signal?: AbortSignal): Promise<GradingReport | undefined> {
    const report = await orIfNoData(
        apiRequest<GradingReport | undefined>('get_grading_report', { body: { id: postId } }),
        undefined,
    );
    signal?.throwIfAborted();
    if (!Array.isArray(report?.sides)) return;
    return {
        average_score: report.average_score,
        // Chỉ nhận ảnh có địa chỉ http(s) hợp lệ.
        sides: report.sides.map((side) => ({
            ...side,
            report: { ...side.report, segments: side.report.segments.map((s) => ({ ...s, image_url: reportUrl(s.image_url) })) },
        })),
    };
}

export async function regradePost(postId: string): Promise<void> {
    await apiRequest('regrade_post', { body: { id: postId } });
}

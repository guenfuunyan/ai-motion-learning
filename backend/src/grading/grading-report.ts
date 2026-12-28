import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Báo cáo giải thích điểm do media server tạo (điểm trừ theo từng đoạn + ảnh bộ xương GV/HV).
 * Lưu trên đĩa cạnh file zip kết quả: <GRADING_RESULT_DIR>/reports/<postId>.json và images/<uuid>.jpg,
 * không cần thêm cột trong database.
 */
export interface ReportSegment {
    image: string | null;
    [key: string]: unknown;
}

export interface SideReport {
    side: 'left' | 'right';
    label: string;
    score: number;
    raw_distance: number;
    report: { segments: ReportSegment[]; [key: string]: unknown };
}

export interface StoredReport {
    version: number;
    average_score: number;
    sides: SideReport[];
}

export interface MediaConnection {
    baseUrl: string;
    apiKey: string;
    subject: string;
}

const STORED_IMAGE = /^[0-9a-f-]{36}\.jpg$/;
const MEDIA_IMAGE = /^seg-\d{1,2}\.jpg$/;
const JOB_ID = /^[0-9a-f-]{36}$/;
const IMAGE_TIMEOUT_MS = 30_000;

export function gradingResultDir(): string {
    return path.resolve(
        process.env.GRADING_RESULT_DIR || path.join(process.cwd(), 'data', 'grading-results'),
    );
}

function reportFile(postId: string): string {
    // postId đã được kiểm tra tồn tại trong DB (UUID) nên không thể chứa ký tự đường dẫn.
    return path.join(gradingResultDir(), 'reports', `${postId}.json`);
}

export async function readGradingReport(postId: string): Promise<StoredReport | null> {
    try {
        return JSON.parse(await fs.promises.readFile(reportFile(postId), 'utf-8')) as StoredReport;
    } catch {
        return null;
    }
}

/** Đường dẫn ảnh đã lưu, hoặc null nếu tên không đúng dạng uuid.jpg hay file không có. */
export function gradingImagePath(name: string): string | null {
    if (!STORED_IMAGE.test(name)) {
        return null;
    }
    const file = path.join(gradingResultDir(), 'images', name);
    return fs.existsSync(file) ? file : null;
}

/**
 * Tải ảnh từ media server về, ghi báo cáo của bài nộp (thay báo cáo cũ nếu chấm lại).
 * `sides[].jobId` là job của media server; ảnh nào tải lỗi thì để image = null, vẫn giữ số liệu.
 */
export async function saveGradingReport(
    postId: string,
    media: MediaConnection,
    averageScore: number,
    sides: (SideReport & { jobId: string })[],
): Promise<void> {
    const directory = gradingResultDir();
    await fs.promises.mkdir(path.join(directory, 'images'), { recursive: true });
    await fs.promises.mkdir(path.join(directory, 'reports'), { recursive: true });

    const previous = await readGradingReport(postId);
    for (const side of sides) {
        const segments = side.report.segments;
        // Limit concurrent image downloads to keep memory and connections bounded.
        for (let index = 0; index < segments.length; index += 2) {
            await Promise.all(segments.slice(index, index + 2).map(async (segment) => {
                const name = segment.image;
                segment.image = null;
                if (typeof name !== 'string' || !MEDIA_IMAGE.test(name) || !JOB_ID.test(side.jobId)) {
                    return;
                }
                try {
                    const response = await fetch(
                        `${media.baseUrl}/v1/jobs/${side.jobId}/report/${name}`,
                        {
                            headers: {
                                'X-WHAM-Subject': media.subject,
                                'X-WHAM-Api-Key': media.apiKey,
                            },
                            signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
                        },
                    );
                    if (!response.ok) {
                        return;
                    }
                    const stored = `${randomUUID()}.jpg`;
                    await fs.promises.writeFile(
                        path.join(directory, 'images', stored),
                        Buffer.from(await response.arrayBuffer()),
                    );
                    segment.image = stored;
                } catch (error) {
                    console.error(`[PoseGrade] Cannot fetch report image ${name}:`, error);
                }
            }));
        }
    }

    const report: StoredReport = {
        version: 1,
        average_score: averageScore,
        sides: sides.map((s) => ({
            side: s.side,
            label: s.label,
            score: s.score,
            raw_distance: s.raw_distance,
            report: s.report,
        })),
    };
    await fs.promises.writeFile(reportFile(postId), JSON.stringify(report));

    // Chấm lại thì ảnh của lần trước không còn ai tham chiếu.
    for (const side of previous?.sides ?? []) {
        for (const segment of side.report.segments) {
            if (segment.image && STORED_IMAGE.test(segment.image)) {
                await fs.promises
                    .unlink(path.join(directory, 'images', segment.image))
                    .catch(() => undefined);
            }
        }
    }
}

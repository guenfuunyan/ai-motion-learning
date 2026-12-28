import { useEffect, useState, type ReactNode } from 'react';
import { segmentAdvice } from './advice';
import { Pose3D } from './Pose3D';
import { getGradingReport, type GradingReport, type ReportSegment, type SideReport } from './api';

const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const points = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const time = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

const span = (segment: ReportSegment) => `giây ${time.format(segment.student_start_s)} đến ${time.format(segment.student_end_s)}`;

function Segment({ segment, sideLabel }: { segment: ReportSegment; sideLabel: string }) {
    const advice = segmentAdvice(segment);
    return (
        <li>
            <h4>
                Đoạn {segment.index} <span className="grading-muted">{span(segment)}</span>
                <span className="grading-lost">−{points.format(segment.deduction)} điểm</span>
            </h4>
            {advice.length === 0 ? <p>Đoạn này giống bài mẫu, tiếp tục giữ như vậy.</p> : (
                <ul className="grading-advice">
                    {advice.map((item) => (
                        <li key={item.key}>{item.problem}. <strong>{item.fix}.</strong></li>
                    ))}
                </ul>
            )}
            {segment.image_url && (
                <figure>
                    <img
                        src={segment.image_url}
                        loading="lazy"
                        alt={`Đoạn ${segment.index} ${sideLabel.toLowerCase()}: bộ xương giáo viên bên trái, học viên bên phải, xương đỏ là phần lệch`}
                    />
                    <figcaption>Trái là giáo viên, phải là học viên. Chỗ tô đỏ là chỗ khác nhau.</figcaption>
                </figure>
            )}
            <details>
                <summary>Xem số đo</summary>
                <p>{segment.reason}</p>
                <p>Đoạn này chiếm {number.format(segment.share_percent)}% tổng số điểm bị trừ (đúng {number.format(segment.deduction)} điểm).</p>
            </details>
        </li>
    );
}

function Side({ side, single }: { side: SideReport; single: boolean }) {
    const { segments, motion } = side.report;
    const ranked = [...segments].sort((a, b) => b.deduction - a.deduction);
    const [worst] = ranked;
    const best = ranked[ranked.length - 1];
    return (
        <section className="grading-side" aria-label={side.label}>
            {!single && <h3>{side.label}: {number.format(side.score)} điểm</h3>}
            {worst && worst.deduction > 0 && (
                <div className="grading-summary">
                    <p>
                        Cần luyện nhiều nhất là <strong>đoạn {worst.index}</strong> ({span(worst)}), bị trừ {points.format(worst.deduction)} điểm.
                        {best.index !== worst.index && <> Giống bài mẫu nhất là đoạn {best.index}.</>}
                    </p>
                    {segmentAdvice(worst)[0] && <p>Nên sửa trước: <strong>{segmentAdvice(worst)[0].fix.toLowerCase()}</strong> ({segmentAdvice(worst)[0].problem.toLowerCase()}).</p>}
                </div>
            )}
            {!!motion?.teacher.length && segments.length > 0 && <Pose3D motion={motion} segments={segments} />}
            <ol className="grading-segments">
                {segments.map((segment) => <Segment key={segment.index} segment={segment} sideLabel={side.label} />)}
            </ol>
        </section>
    );
}

function Method({ sides }: { sides: SideReport[] }) {
    return (
        <details className="grading-method">
            <summary>Điểm được tính như thế nào?</summary>
            <p>
                Máy so tư thế của học viên với giáo viên ở từng khoảnh khắc. Giống hệt thì được 100 điểm, càng khác thì càng bị trừ nhiều.
                Tập nhanh hay chậm hơn giáo viên một chút không sao, vì máy tự ghép đúng động tác với nhau.
            </p>
            <h4>Chi tiết kỹ thuật</h4>
            <ol>
                <li>Từ mỗi video, hệ thống dựng bộ xương và đo 17 góc khớp ở từng khung hình: khuỷu tay, vai, hông, đầu gối, độ nghiêng tay, chân và thân người.</li>
                <li>Hai chuyển động được căn theo thời gian bằng thuật toán DTW.</li>
                <li>Mỗi cặp khung hình có một độ lệch: trung bình chênh lệch góc, khớp nào cử động nhiều trong bài thì tính nặng hơn. Lấy trung bình cả bài.</li>
                <li>Điểm = 100 × e<sup>−độ lệch / hệ số</sup>.{sides.length > 1 && ' Điểm cuối là trung bình của các góc quay.'}</li>
                <li>Điểm bị trừ được chia cho từng đoạn theo mức đóng góp vào độ lệch.</li>
            </ol>
            {sides.map(({ side, label, score, raw_distance, report }) => (
                <div key={side}>
                    <p>
                        <strong>{label}</strong>: độ lệch trung bình {number.format(raw_distance)}°
                        {report.score_scale_degrees ? <> → 100 × e<sup>−{number.format(raw_distance)}/{number.format(report.score_scale_degrees)}</sup> = {number.format(score)}</> : null}
                        , trừ {number.format(report.total_deduction)} điểm.
                    </p>
                    {!!report.deciding_joints?.length && <p>Khớp ảnh hưởng tới điểm nhiều nhất: {report.deciding_joints.map((joint) => joint.label).join('; ')}.</p>}
                </div>
            ))}
            <p>
                Bộ xương vẽ trên ảnh do MediaPipe dựng để minh họa; điểm tính từ các góc khớp của engine chấm
                {sides.some((side) => side.report.motion) && ' (GVHMR, cũng là khung xương ở phần xem lại 3D)'}.
            </p>
        </details>
    );
}

/** Nhận xét cho học viên: sai ở đâu, sửa thế nào, kèm ảnh và 3D; số đo và công thức nằm trong mục mở thêm. */
export function GradeReport({ postId, fallback }: { postId: string; /** Hiện khi bài chưa có báo cáo. */ fallback?: ReactNode }) {
    const [report, setReport] = useState<GradingReport | null>();

    useEffect(() => {
        const controller = new AbortController();
        getGradingReport(postId, controller.signal).then(
            (next) => !controller.signal.aborted && setReport(next ?? null),
            () => !controller.signal.aborted && setReport(null), // báo cáo chỉ là phần giải thích thêm, lỗi thì vẫn còn điểm
        );
        return () => controller.abort();
    }, [postId]);

    if (report === undefined) return null;
    if (!report || report.sides.length === 0) return <>{fallback}</>;
    return (
        <section className="grading-report" aria-label="Nhận xét bài tập">
            {report.sides.map((side) => <Side key={side.side} side={side} single={report.sides.length === 1} />)}
            <Method sides={report.sides} />
        </section>
    );
}

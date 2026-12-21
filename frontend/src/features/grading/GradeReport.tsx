import { useEffect, useState } from 'react';
import { getGradingReport, type GradingReport, type SideReport } from './api';

const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const seconds = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function Side({ side }: { side: SideReport }) {
    const { report } = side;
    return (
        <section className="grading-side" aria-label={side.label}>
            <h3>{side.label}: {number.format(side.score)} điểm, trừ {number.format(report.total_deduction)}</h3>
            <p>
                Chênh lệch góc trung bình {number.format(side.raw_distance)}°
                {report.score_scale_degrees ? <> → 100 × e<sup>−{number.format(side.raw_distance)}/{number.format(report.score_scale_degrees)}</sup> = {number.format(side.score)}</> : null}.
            </p>
            {report.deciding_joints && report.deciding_joints.length > 0 && (
                <p className="grading-muted">Các khớp quyết định điểm nhiều nhất (cử động nhiều trong bài): {report.deciding_joints.map((joint) => joint.label).join('; ')}.</p>
            )}
            <ol className="grading-segments">
                {report.segments.map((segment) => (
                    <li key={segment.index}>
                        <h4>
                            Đoạn {segment.index} (giây {seconds.format(segment.student_start_s)}–{seconds.format(segment.student_end_s)} của học viên):
                            {' '}trừ <strong>{number.format(segment.deduction)} điểm</strong> ({number.format(segment.share_percent)}% tổng điểm trừ)
                        </h4>
                        <p>{segment.reason}</p>
                        {segment.image_url && (
                            <img
                                src={segment.image_url}
                                loading="lazy"
                                alt={`Đoạn ${segment.index} ${side.label.toLowerCase()}: bộ xương giáo viên bên trái, học viên bên phải, xương đỏ là phần lệch`}
                            />
                        )}
                    </li>
                ))}
            </ol>
        </section>
    );
}

/** Giải thích điểm: cách tính, điểm bị trừ ở đoạn nào, vì sao, kèm ảnh so sánh bộ xương giáo viên và học viên. */
export function GradeReport({ postId }: { postId: string }) {
    const [report, setReport] = useState<GradingReport>();

    useEffect(() => {
        const controller = new AbortController();
        getGradingReport(postId, controller.signal).then(
            (next) => !controller.signal.aborted && setReport(next),
            () => undefined, // báo cáo chỉ là phần giải thích thêm, lỗi thì vẫn còn điểm
        );
        return () => controller.abort();
    }, [postId]);

    if (!report || report.sides.length === 0) return null;
    return (
        <section className="grading-report" aria-label="Giải thích điểm">
            <details open>
                <summary>Cách tính điểm</summary>
                <ol>
                    <li>Từ mỗi video, hệ thống dựng bộ xương và đo 17 góc khớp ở từng khung hình: khuỷu tay, vai, hông, đầu gối, độ nghiêng tay, chân và thân người.</li>
                    <li>Hai chuyển động được căn theo thời gian (DTW), nên học viên làm nhanh hay chậm hơn giáo viên vẫn được so đúng động tác với nhau.</li>
                    <li>Mỗi cặp khung hình có một độ lệch: trung bình chênh lệch góc, khớp nào cử động nhiều trong bài thì tính nặng hơn. Lấy trung bình cả bài.</li>
                    <li>Điểm = 100 × e<sup>−độ lệch / hệ số</sup>. Giống hệt giáo viên thì được 100, càng lệch điểm càng thấp.{report.sides.length > 1 && ' Điểm cuối là trung bình của các góc quay.'}</li>
                </ol>
            </details>
            {report.sides.map((side) => <Side key={side.side} side={side} />)}
            <p className="grading-muted">
                Điểm trừ của cả bài được chia cho từng đoạn theo mức đóng góp vào độ lệch. Ảnh lấy ở khung hình lệch nhiều nhất của đoạn: bên trái giáo viên, bên phải học viên, xương đỏ là phần lệch.
                Bộ xương trong ảnh do MediaPipe vẽ để minh họa; điểm tính từ các góc khớp của engine chấm.
            </p>
        </section>
    );
}

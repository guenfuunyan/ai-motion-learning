import './grading.css';

const distanceFormat = new Intl.NumberFormat('vi-VN', { maximumSignificantDigits: 8 });
const angleLabels = { left: 'Góc trái', right: 'Góc phải' };

export function GradeDetails({ detail }: { detail: string }) {
    const distances = (['left', 'right'] as const).flatMap((side) => {
        // Backend ghi hai khoảng cách vào detail_mistakes của bình luận Hệ thống.
        const number = new RegExp(`\\b${side} video raw distance:\\s*(\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?)(?=$|[\\s.,;])`, 'i').exec(detail)?.[1];
        const distance = Number(number);
        return Number.isFinite(distance) ? [{ side, distance }] : [];
    });

    if (distances.length === 0) return <p className="grading-detail">{detail}</p>;

    const maximum = Math.max(...distances.map(({ distance }) => distance));
    return (
        <>
            <figure className="grading-distances">
                <figcaption>Sai lệch theo góc quay</figcaption>
                {maximum > 0 && <small>Cùng thang đo từ 0 đến {distanceFormat.format(maximum)}.</small>}
                <ul>
                    {distances.map(({ side, distance }) => (
                        <li key={side}>
                            <span>{angleLabels[side]}</span>
                            <span className="grading-distance-track" aria-hidden>
                                <span style={{ width: `${maximum ? distance / maximum * 100 : 0}%` }} />
                            </span>
                            <span>{distanceFormat.format(distance)}</span>
                        </li>
                    ))}
                </ul>
            </figure>
            <details className="grading-original">
                <summary>Chi tiết từ hệ thống</summary>
                <p className="grading-detail">{detail}</p>
            </details>
        </>
    );
}

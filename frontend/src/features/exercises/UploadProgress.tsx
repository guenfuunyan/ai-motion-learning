import './exercises.css';

export function UploadProgress({ percent }: { percent: number | null }) {
    return (
        <div className="video-upload-progress">
            {percent === 100 ? (
                <p role="status">Đã gửi video. Đang chờ máy chủ xác nhận…</p>
            ) : (
                <>
                    <progress aria-label="Tiến độ tải video" max={100} value={percent ?? undefined} />
                    {percent != null && <span aria-hidden>{percent}%</span>}
                </>
            )}
        </div>
    );
}

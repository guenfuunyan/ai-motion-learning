export const MIN_VIDEO_SECONDS = 10;
export const DESCRIBED_MAX = 500;
const configuredLimit = Number(import.meta.env.VITE_MAX_UPLOAD_SIZE_MB);
export const MAX_VIDEO_MB = Number.isSafeInteger(configuredLimit) && configuredLimit > 0 ? configuredLimit : 500;
const extensions = ['mp4', 'mov', 'm4v', 'webm', 'avi', 'mkv'];
const unreadable = 'Không đọc được video. Hãy kiểm tra tệp hoặc thử MP4 (H.264).';

export function readVideoDuration(file: File): Promise<number> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const video = document.createElement('video');
        const timeout = setTimeout(() => finish(), 15_000);
        function finish(seconds?: number) {
            clearTimeout(timeout);
            video.onloadedmetadata = video.ondurationchange = video.onerror = null;
            video.removeAttribute('src');
            video.load();
            URL.revokeObjectURL(url);
            if (seconds === undefined) reject(new Error(unreadable));
            else resolve(seconds);
        }
        video.preload = 'metadata';
        video.onloadedmetadata = () => {
            if (!video.videoWidth || !video.videoHeight) return finish();
            if (video.duration !== Infinity) return finish(video.duration);
            // WebM do MediaRecorder tạo có thể thiếu thời lượng. Tua đến cuối để trình duyệt tính lại.
            video.ondurationchange = () => {
                if (Number.isFinite(video.duration)) finish(video.duration);
            };
            video.currentTime = Number.MAX_SAFE_INTEGER;
        };
        video.onerror = () => finish();
        video.src = url;
    });
}

export async function validateVideo(file: File, readDuration = readVideoDuration): Promise<string> {
    if (!file.size) return 'Tệp video trống. Hãy chọn tệp khác.';
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) return `Mỗi video tối đa ${MAX_VIDEO_MB} MB.`;
    if (!extensions.some((ext) => file.name.toLowerCase().endsWith(`.${ext}`))) {
        return `Chọn video định dạng ${extensions.join(', ').toUpperCase()}.`;
    }
    if (file.type && !file.type.startsWith('video/') && file.type !== 'application/octet-stream') return unreadable;
    try {
        const seconds = await readDuration(file);
        if (!Number.isFinite(seconds) || seconds <= 0) return unreadable;
        return seconds < MIN_VIDEO_SECONDS ? `Video phải dài ít nhất ${MIN_VIDEO_SECONDS} giây.` : '';
    } catch {
        return unreadable;
    }
}

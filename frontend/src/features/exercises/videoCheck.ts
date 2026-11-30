// [NOI:TRONG-02] Nếu Trọng đã có hàm kiểm tra video thì dùng chung và xóa file này.
export const MIN_VIDEO_SECONDS = 10;
export const DESCRIBED_MAX = 500;

export function readVideoDuration(file: File): Promise<number> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const video = document.createElement('video');
        const done = () => URL.revokeObjectURL(url);
        video.preload = 'metadata';
        video.onloadedmetadata = () => {
            done();
            resolve(video.duration);
        };
        video.onerror = () => {
            done();
            reject(new Error('Không đọc được video.'));
        };
        video.src = url;
    });
}

export async function validateVideo(file: File, readDuration = readVideoDuration): Promise<string> {
    if (!file.type.startsWith('video/')) return 'File phải là video.';
    try {
        const seconds = await readDuration(file);
        // WebM quay từ trình duyệt có thể không ghi thời lượng (Infinity): để server quyết định.
        return seconds < MIN_VIDEO_SECONDS ? `Video phải dài ít nhất ${MIN_VIDEO_SECONDS} giây.` : '';
    } catch {
        return 'Không đọc được video.';
    }
}

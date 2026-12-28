const formatter = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });

/** Kiểu Facebook: "Vừa xong", "5 phút", "3 giờ", "2 ngày"; quá một tuần thì ghi ngày giờ đầy đủ. */
export function formatRelative(value: string, now = Date.now()): string {
    const minutes = Math.floor((now - new Date(value).getTime()) / 60_000);
    if (Number.isNaN(minutes) || minutes < 0 || minutes >= 7 * 24 * 60) return formatDateTime(value);
    if (minutes < 1) return 'Vừa xong';
    if (minutes < 60) return `${minutes} phút`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} giờ`;
    return `${Math.floor(minutes / (24 * 60))} ngày`;
}

/** Ngày giờ kiểu Việt Nam; '' nếu server trả giá trị không đọc được (Intl ném lỗi với ngày không hợp lệ). */
export function formatDateTime(value: string): string {
    const date = new Date(value);
    return value && !Number.isNaN(date.getTime()) ? formatter.format(date) : '';
}

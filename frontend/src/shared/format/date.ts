const formatter = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });

/** Ngày giờ kiểu Việt Nam; '' nếu server trả giá trị không đọc được (Intl ném lỗi với ngày không hợp lệ). */
export function formatDateTime(value: string): string {
    const date = new Date(value);
    return value && !Number.isNaN(date.getTime()) ? formatter.format(date) : '';
}

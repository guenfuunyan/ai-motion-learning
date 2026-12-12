// Theo đúng rule trong auth.dto.ts của backend. Trả '' nghĩa là hợp lệ.
// [NOI:NHAN-03] Validation dùng chung toàn app (số điện thoại, mật khẩu, tin nhắn, báo cáo…).

export const CHAT_MESSAGE_MAX = 2000;

export function validatePhone(phone: string): string {
    if (!phone) return 'Vui lòng nhập số điện thoại.';
    if (!/^0\d{9}$/.test(phone)) return 'Số điện thoại phải đủ 10 số và bắt đầu bằng 0.';
    return '';
}

export function validatePassword(password: string, phone = ''): string {
    if (!password) return 'Vui lòng nhập mật khẩu.';
    if (phone && password.includes(phone)) return 'Mật khẩu không được chứa số điện thoại.';
    if (password.length < 6 || password.length > 10) return 'Mật khẩu phải từ 6 đến 10 ký tự.';
    if (!/^[a-zA-Z0-9]+$/.test(password)) return 'Mật khẩu chỉ gồm chữ không dấu và số.';
    return '';
}

export function validateRole(role: string): string {
    return role === 'HV' || role === 'GV' ? '' : 'Vui lòng chọn loại tài khoản.';
}

export function validateUsername(name: string, phone = ''): string {
    const value = name.normalize('NFC').trim();
    if (!value) return 'Vui lòng nhập tên hiển thị.';
    if (value.length > 50) return 'Tên tối đa 50 ký tự.';
    if (!/^[a-zA-Z0-9_À-ɏḀ-ỿ ]+$/.test(value)) return 'Tên không được chứa ký tự đặc biệt.';
    if (value === phone) return 'Tên không được trùng số điện thoại.';
    return '';
}

export function validateCover(file: File): string {
    if (!file.type.startsWith('image/')) return 'Ảnh bìa phải là file ảnh.';
    if (file.size > 5 * 1024 * 1024) return 'Ảnh tối đa 5 MB.';
    return '';
}

export function validateAvatar(file: File): string {
    if (!file.type.startsWith('image/')) return 'Ảnh đại diện phải là file ảnh.';
    if (file.size > 5 * 1024 * 1024) return 'Ảnh tối đa 5 MB.';
    return '';
}

export function validateChatMessage(text: string): string {
    const trimmed = text.trim();
    if (!trimmed) return 'Tin nhắn không được để trống.';
    if (Array.from(trimmed).length > CHAT_MESSAGE_MAX) return `Tin nhắn tối đa ${CHAT_MESSAGE_MAX} ký tự.`;
    return '';
}

export function validateRequiredText(text: string, label: string, max = 500): string {
    const trimmed = text.trim();
    if (!trimmed) return `Vui lòng nhập ${label}.`;
    if (Array.from(trimmed).length > max) return `${label} tối đa ${max} ký tự.`;
    return '';
}

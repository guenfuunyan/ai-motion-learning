// [NOI:CHUNG-01] Bảng màu theo "thông tin chung" mục 32. Cả nhóm chỉ giữ MỘT file này.
export const colors = {
    primary: '#1877F2',
    background: '#F0F2F5',
    textPrimary: '#050505',
    textSecondary: '#65676B',
    border: '#CED0D4',
    success: '#31A24C',
    warning: '#F7B928',
    error: '#FF3040',
    white: '#FFFFFF',
    black: '#050505',
};

/** Đưa bảng màu thành biến CSS (textPrimary -> --color-text-primary). */
export function applyColors(root: HTMLElement = document.documentElement) {
    for (const [name, value] of Object.entries(colors)) {
        const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
        root.style.setProperty(`--color-${kebab}`, value);
    }
}

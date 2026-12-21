/** Đường dẫn muốn quay lại sau khi đăng nhập/xác minh (location.state.from). Chỉ nhận đường dẫn nội bộ, loại "//host" và "/\host". */
export function safeFrom(state: unknown): string | undefined {
    const from = (state as { from?: unknown } | null)?.from;
    return typeof from === 'string' && /^\/(?![/\\])/.test(from) ? from : undefined;
}

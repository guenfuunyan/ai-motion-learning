// [NOI:NHAN-03] Thông báo lỗi thống nhất cho toàn app. Cần thêm/sửa câu chữ thì sửa Ở ĐÂY.
// Mã lấy từ src/enums/response-code.enum.ts của backend (khác docx: tài khoản khóa là 9991, không phải 9995).
export const Code = {
    OK: '1000',
    DB: '1001',
    MISSING_PARAM: '1002',
    BAD_TYPE: '1003',
    BAD_VALUE: '1004',
    NOT_ACCESS: '1009',
    DONE_PREVIOUSLY: '1010',
    LOCKED: '9991',
    POST_NOT_FOUND: '9992',
    BAD_VERIFY_CODE: '9993',
    NO_DATA: '9994',
    USER_NOT_VALIDATED: '9995',
    USER_EXISTED: '9996',
    TOKEN_INVALID: '9998',
    EXCEPTION: '9999',
    // Lỗi phía FE
    OFFLINE: 'OFFLINE',
    NETWORK: 'NETWORK',
    TIMEOUT: 'TIMEOUT',
    SERVER: 'HTTP_500',
    UPLOAD_TOO_LARGE: 'HTTP_413',
    UNSUPPORTED_MEDIA: 'HTTP_415',
    BAD_RESPONSE: 'BAD_RESPONSE',
} as const;

const MESSAGES: Record<string, string> = {
    [Code.DB]: 'Máy chủ không xử lý được (lỗi cơ sở dữ liệu).',
    [Code.NOT_ACCESS]: 'Bạn không có quyền thực hiện thao tác này.',
    [Code.DONE_PREVIOUSLY]: 'Thao tác này đã được thực hiện hoặc không còn được phép.',
    [Code.LOCKED]: 'Tài khoản đã bị khóa.',
    [Code.POST_NOT_FOUND]: 'Bài viết không tồn tại.',
    [Code.BAD_VERIFY_CODE]: 'Mã xác minh không đúng.',
    [Code.NO_DATA]: 'Không có dữ liệu.',
    [Code.USER_NOT_VALIDATED]: 'Tài khoản không tồn tại hoặc không hợp lệ.',
    [Code.USER_EXISTED]: 'Số điện thoại đã được đăng ký.',
    [Code.TOKEN_INVALID]: 'Phiên đăng nhập đã hết hạn.',
    [Code.EXCEPTION]: 'Lỗi hệ thống.',
    [Code.OFFLINE]: 'Không có kết nối Internet.',
    [Code.NETWORK]: 'Mất kết nối tới máy chủ.',
    [Code.TIMEOUT]: 'Máy chủ phản hồi quá lâu, vui lòng thử lại.',
    [Code.SERVER]: 'Lỗi hệ thống.',
    [Code.UPLOAD_TOO_LARGE]: 'Tệp tải lên vượt giới hạn của máy chủ. Hãy chọn tệp nhỏ hơn.',
    [Code.UNSUPPORTED_MEDIA]: 'Máy chủ không hỗ trợ định dạng tệp này. Hãy chọn tệp khác.',
    [Code.BAD_RESPONSE]: 'Dữ liệu trả về không hợp lệ.',
};

export class ApiError extends Error {
    readonly code: string;
    readonly serverMessage: string;

    constructor(code: string, serverMessage = '') {
        // 1002/1003/1004: message của server mô tả đúng trường sai nên hiển thị nguyên văn.
        const isValidation = code === Code.MISSING_PARAM || code === Code.BAD_TYPE || code === Code.BAD_VALUE;
        super((isValidation && serverMessage) || MESSAGES[code] || serverMessage || 'Có lỗi xảy ra.');
        this.name = 'ApiError';
        this.code = code;
        this.serverMessage = serverMessage;
    }
}

export const isCode = (error: unknown, code: string) => error instanceof ApiError && error.code === code;

export const isNetworkError = (error: unknown) =>
    error instanceof ApiError && (error.code === Code.OFFLINE || error.code === Code.NETWORK || error.code === Code.TIMEOUT);

export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : 'Có lỗi xảy ra.');

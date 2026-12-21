import { integration } from '../../integration/registry';
import { apiRequest } from '../../shared/api/http';
import type { Role } from '../../shared/api/types';
import { getDeviceId } from '../../shared/session/device';
import { clearSession, getSession, getSessionRevision, setSession, updateSession, type Session } from '../../shared/session/session';

interface LoginData {
    id: string;
    username: string;
    token: string;
    avatar: string;
    role: Role;
}

async function deviceToken() {
    try {
        return (await integration.getDeviceToken?.()) || getDeviceId();
    } catch {
        return getDeviceId(); // người dùng từ chối quyền thông báo vẫn phải đăng nhập được
    }
}

export async function login(phonenumber: string, password: string): Promise<Session> {
    const data = await apiRequest<LoginData>('login', {
        auth: false,
        body: { phonenumber, password, devtoken: await deviceToken() },
    });
    const session: Session = {
        token: data.token,
        userId: data.id,
        role: data.role,
        username: data.username,
        avatar: data.avatar,
        phonenumber,
        needsProfile: !data.username,
    };
    setSession(session);
    return session;
}

/** verifyCode chỉ có khi server bật EXPOSE_VERIFY_CODE; ngược lại mã được gửi riêng tới người dùng. */
export function signup(phonenumber: string, password: string, role: Role) {
    return apiRequest<{ verifyCode?: string }>('signup', {
        auth: false,
        body: { phonenumber, password, role, uuid: getDeviceId() },
    });
}

export function getVerifyCode(phonenumber: string) {
    return apiRequest<{ verifyCode?: string }>('get_verify_code', { auth: false, body: { phonenumber } });
}

/** Xác minh xong backend cấp token nhưng không trả role -> hỏi thêm get_user_info. */
export async function checkVerifyCode(phonenumber: string, codeVerify: string, roleHint?: Role): Promise<Session> {
    const data = await apiRequest<{ id: string; token: string }>('check_verify_code', {
        auth: false,
        body: { phonenumber, codeVerify },
    });
    let info: { role?: Role; username?: string; avatar?: string } = {};
    try {
        info = await apiRequest('get_user_info', { auth: true, token: data.token });
    } catch (error) {
        if (!roleHint) throw error;
    }
    const session: Session = {
        token: data.token,
        userId: data.id,
        role: info.role ?? roleHint ?? 'HV',
        username: info.username ?? '',
        avatar: info.avatar ?? '',
        phonenumber,
        needsProfile: !info.username,
    };
    setSession(session);
    return session;
}

export async function changeInfoAfterSignup(username: string, avatar?: File) {
    const data = await apiRequest<{ username: string; avatar: string }>('change_info_after_signup', {
        multipart: true,
        body: { username: username.normalize('NFC').trim(), avatar },
    });
    updateSession({ username: data.username, avatar: data.avatar, needsProfile: false });
}

/** Rule: 6–10 chữ và số, không quá giống mật khẩu cũ. Server vô hiệu token cũ và trả token mới -> thay vào session để vẫn đăng nhập. */
export async function changePassword(password: string, newPassword: string): Promise<void> {
    const sessionRevision = getSessionRevision();
    const data = await apiRequest<{ token?: string } | undefined>('change_password', { body: { password, newPassword } });
    if (data?.token && sessionRevision === getSessionRevision()) updateSession({ token: data.token });
}

/** Luôn xóa dữ liệu auth ở máy, kể cả khi server không phản hồi. */
export async function logout() {
    const token = getSession()?.token;
    const sessionRevision = getSessionRevision();
    try {
        if (token) await apiRequest('logout');
    } catch {
        // bỏ qua
    } finally {
        if (sessionRevision === getSessionRevision()) clearSession('logout');
    }
}

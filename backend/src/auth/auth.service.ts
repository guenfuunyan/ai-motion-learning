import { Injectable, Optional } from '@nestjs/common';
import { SignupDto, LoginDto, CheckVerifyCodeDto, ChangeInfoAfterSignupDto } from './auth.dto.ts';
import { ResponseCode } from '../enums/response-code.enum.ts';
import { UserStatus } from '@prisma/client';
import { TokenService } from './token.service.ts';
import { UsersService } from '../users/users.service.ts';
import { VerificationService } from './verification.service.ts';
import { IAuthActions, IVerificationActions } from './auth.interfaces.ts';
import { ApiException } from '../common/exceptions/api.exception.ts';
import { SYSTEM_BOT_USER_ID } from '../common/constants/system-bot.ts';
import { isLegacyPassword, verifyPassword } from '../common/password.ts';
import { EventsGateway } from '../events/events.gateway.ts';

@Injectable()
export class AuthService implements IAuthActions, IVerificationActions {
    constructor(
        private readonly usersService: UsersService,
        private readonly tokenService: TokenService,
        private readonly verificationService: VerificationService,
        @Optional() private readonly eventsGateway?: EventsGateway,
    ) {}

    async signup(dto: SignupDto) {
        if (dto.password === dto.phonenumber) {
            throw new ApiException(
                ResponseCode.INVALID_PARAMETER_VALUE,
                'Mật khẩu không được trùng với số điện thoại',
            );
        }

        const existingUser = await this.usersService.findByPhonenumber(dto.phonenumber);
        if (existingUser) {
            throw new ApiException(ResponseCode.USER_EXISTED, 'User existed');
        }

        // Chưa xác minh thì chưa đăng nhập được (xem login)
        await this.usersService.create(
            {
                phonenumber: dto.phonenumber,
                password: dto.password,
                role: dto.role,
            },
            { verified: false },
        );

        const verifyCode = await this.verificationService.generateAndStoreCode(dto.phonenumber);

        return this.codeResponse(verifyCode);
    }

    async login(dto: LoginDto) {
        if (dto.password === dto.phonenumber) {
            throw new ApiException(
                ResponseCode.INVALID_PARAMETER_VALUE,
                'Mật khẩu không được trùng với số điện thoại',
            );
        }

        const user = await this.usersService.findByPhonenumber(dto.phonenumber);
        if (!user) {
            throw new ApiException(ResponseCode.USER_NOT_VALIDATED, 'User is not validated');
        }
        if (user.id === SYSTEM_BOT_USER_ID) {
            throw new ApiException(ResponseCode.NOT_ACCESS, 'Not access');
        }

        if (user.status === UserStatus.LOCKED) {
            throw new ApiException(ResponseCode.ACCOUNT_LOCKED, 'Account is locked');
        }

        if (!verifyPassword(dto.password, user.password)) {
            throw new ApiException(
                ResponseCode.INVALID_PARAMETER_VALUE,
                'Mật khẩu không chính xác',
            );
        }
        if (!user.verified) {
            throw new ApiException(
                ResponseCode.USER_NOT_VALIDATED,
                'Tài khoản chưa xác minh. Hãy nhập mã xác minh trước khi đăng nhập.',
            );
        }
        if (isLegacyPassword(user.password)) {
            // Tài khoản cũ còn lưu mật khẩu rõ: băm lại ngay khi đăng nhập đúng
            try {
                await this.usersService.update(user.id, { password: dto.password });
            } catch (error) {
                console.error('[Auth] Could not upgrade legacy password hash:', error);
            }
        }

        const hadSession = !!user.token;
        const token = this.tokenService.generateToken();
        await this.usersService.updateToken(user.id, token, true);
        if (hadSession) {
            this.eventsGateway?.notifyLoggedInElsewhere(user.id, token);
        }

        return {
            id: user.id,
            username: user.username ?? '',
            token: token,
            avatar: user.avatar ?? '',
            role: user.role,
        };
    }

    async logout(token: string) {
        const user = await this.usersService.findByToken(token);
        if (!user) {
            throw new ApiException(ResponseCode.TOKEN_INVALID, 'Token is invalid');
        }

        await this.usersService.updateToken(user.id, null, false);

        return {};
    }

    async getVerifyCode(phonenumber: string) {
        const user = await this.usersService.findByPhonenumber(phonenumber);
        if (!user) {
            throw new ApiException(ResponseCode.USER_NOT_VALIDATED, 'User is not validated');
        }
        if (user.id === SYSTEM_BOT_USER_ID) {
            throw new ApiException(ResponseCode.NOT_ACCESS, 'Not access');
        }
        if (user.status === UserStatus.LOCKED) {
            throw new ApiException(ResponseCode.ACCOUNT_LOCKED, 'Account is locked');
        }

        if (user.token) {
            throw new ApiException(ResponseCode.ACTION_DONE_PREVIOUSLY, 'Action is not valid');
        }

        const existingCode = await this.verificationService.getRecentCode(phonenumber);
        if (existingCode) {
            const elapsed = Date.now() - existingCode.createdAt.getTime();
            if (elapsed < 120_000) {
                return this.codeResponse(existingCode.code);
            }
        }

        const verifyCode = await this.verificationService.generateAndStoreCode(phonenumber);

        return this.codeResponse(verifyCode);
    }

    /**
     * Chưa có kênh gửi mã (SMS) nên mặc định trả mã trong response để demo.
     * Đặt EXPOSE_VERIFY_CODE=false khi đã có kênh gửi: response không còn chứa mã.
     */
    private codeResponse(code: string): { verifyCode?: string } {
        return process.env.EXPOSE_VERIFY_CODE === 'false' ? {} : { verifyCode: code };
    }

    async checkVerifyCode(dto: CheckVerifyCodeDto) {
        const user = await this.usersService.findByPhonenumber(dto.phonenumber);
        if (!user) {
            throw new ApiException(ResponseCode.USER_NOT_VALIDATED, 'User is not validated');
        }
        if (user.id === SYSTEM_BOT_USER_ID) {
            throw new ApiException(ResponseCode.NOT_ACCESS, 'Not access');
        }
        if (user.status === UserStatus.LOCKED) {
            throw new ApiException(ResponseCode.ACCOUNT_LOCKED, 'Account is locked');
        }

        if (user.token) {
            throw new ApiException(ResponseCode.USER_EXISTED, 'User existed');
        }

        const isValid = await this.verificationService.validateCode(
            dto.phonenumber,
            dto.codeVerify,
        );
        if (!isValid) {
            throw new ApiException(ResponseCode.CODE_VERIFY_INCORRECT, 'Code verify is incorrect');
        }

        await this.verificationService.deleteCodes(dto.phonenumber);

        await this.usersService.markVerified(user.id);
        const token = this.tokenService.generateToken();
        await this.usersService.updateToken(user.id, token);

        return {
            id: user.id,
            token: token,
        };
    }

    async authenticateSignupProfile(token: string) {
        const user = await this.usersService.findByToken(token);
        if (!user || user.id === SYSTEM_BOT_USER_ID) {
            throw new ApiException(ResponseCode.TOKEN_INVALID, 'Token is invalid');
        }
        if (user.status === UserStatus.LOCKED) {
            throw new ApiException(ResponseCode.ACCOUNT_LOCKED, 'Account is locked');
        }
        return user;
    }

    async changeInfoAfterSignup(dto: ChangeInfoAfterSignupDto, avatarUrl?: string) {
        const user = await this.authenticateSignupProfile(dto.token);

        if (dto.username === user.phonenumber) {
            throw new ApiException(
                ResponseCode.INVALID_PARAMETER_VALUE,
                'Username không được trùng với số điện thoại',
            );
        }

        const updatedUser = await this.usersService.update(user.id, {
            username: dto.username,
            avatar: avatarUrl,
        });

        return {
            id: updatedUser.id,
            username: updatedUser.username ?? '',
            phonenumber: updatedUser.phonenumber,
            created: updatedUser.createdAt.toISOString(),
            avatar: updatedUser.avatar ?? '',
        };
    }
}

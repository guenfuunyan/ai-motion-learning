import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { User } from '@prisma/client';
import { ApiException } from '../exceptions/api.exception.ts';
import { ResponseCode } from '../../enums/response-code.enum.ts';

/**
 * Admin = số điện thoại nằm trong biến môi trường ADMIN_PHONES (phân tách bằng dấu phẩy).
 * Role GV KHÔNG phải admin vì signup cho phép tự chọn role. Thiếu/rỗng biến -> không ai là admin.
 */
export function isAdminPhone(phonenumber: string | undefined, rawAdminPhones: unknown): boolean {
    if (typeof rawAdminPhones !== 'string' || !phonenumber) {
        return false;
    }
    return rawAdminPhones
        .split(',')
        .map((phone) => phone.trim())
        .filter(Boolean)
        .includes(phonenumber);
}

/** Phải đặt SAU TokenGuard: `@UseGuards(TokenGuard, AdminGuard)` để request.user đã được gắn. */
@Injectable()
export class AdminGuard implements CanActivate {
    constructor(private readonly configService: ConfigService) {}

    canActivate(context: ExecutionContext): boolean {
        const request = context.switchToHttp().getRequest<{ user?: User }>();
        if (!isAdminPhone(request.user?.phonenumber, this.configService.get('ADMIN_PHONES'))) {
            throw new ApiException(ResponseCode.NOT_ACCESS, 'Permission denied');
        }
        return true;
    }
}

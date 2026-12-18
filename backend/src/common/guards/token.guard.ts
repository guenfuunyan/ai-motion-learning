import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service.ts';
import { User, UserStatus } from '@prisma/client';
import { SYSTEM_BOT_USER_ID } from '../constants/system-bot.ts';

interface CustomRequest extends Request {
    body: { token?: string };
    user?: User;
}

function extractToken(request: CustomRequest): string | undefined {
    const bodyToken: unknown = request.body?.token;
    if (typeof bodyToken === 'string' && bodyToken.trim().length > 0) {
        return bodyToken;
    }

    // Request không có body (GET/DELETE) hoặc DTO không cho phép field `token`:
    // chấp nhận `Authorization: Bearer <token>`.
    const authorization: unknown = request.headers?.authorization;
    if (typeof authorization === 'string') {
        const match = /^Bearer\s+(\S+)\s*$/i.exec(authorization.trim());
        if (match) {
            return match[1];
        }
    }
    return undefined;
}

@Injectable()
export class TokenGuard implements CanActivate {
    constructor(private readonly prisma: PrismaService) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest<CustomRequest>();
        const token = extractToken(request);

        if (!token) {
            throw new UnauthorizedException({
                code: '9998',
                message: 'Token is invalid',
            });
        }

        const user = await this.prisma.user.findFirst({
            where: { token: token },
        });

        if (!user || user.id === SYSTEM_BOT_USER_ID) {
            throw new UnauthorizedException({
                code: '9998',
                message: 'Token is invalid',
            });
        }

        if (user.status === UserStatus.LOCKED) {
            throw new UnauthorizedException({
                code: '9991',
                message: 'Account is locked',
            });
        }

        request.user = user;
        return true;
    }
}

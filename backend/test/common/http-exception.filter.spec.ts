import { ArgumentsHost, BadRequestException, ValidationPipe } from '@nestjs/common';
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter.ts';
import { LoginDto, SignupDto } from '../../src/auth/auth.dto.ts';
import { ResponseCode } from '../../src/enums/response-code.enum.ts';

describe('HttpExceptionFilter với lỗi validate DTO (BUG-12)', () => {
    const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
    });
    let errorSpy: jest.SpyInstance;
    beforeEach(() => {
        errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    });
    afterEach(() => errorSpy.mockRestore());

    // Chạy DTO qua ValidationPipe thật rồi đưa lỗi cho filter, giống một request thật.
    const respond = async (type: new () => object, body: object) => {
        let error: unknown;
        try {
            await pipe.transform(body, { type: 'body', metatype: type });
        } catch (e) {
            error = e;
        }
        expect(error).toBeInstanceOf(BadRequestException);
        const json = jest.fn<void, [{ code: ResponseCode; message: string }]>();
        const status = jest.fn().mockReturnValue({ json });
        const host = {
            switchToHttp: () => ({ getResponse: () => ({ status }) }),
        } as unknown as ArgumentsHost;
        new HttpExceptionFilter().catch(error, host);
        return json.mock.calls[0][0];
    };

    const login = { phonenumber: '0912345678', password: 'abc123', devtoken: 'dev' };

    it('login thiếu mật khẩu: MISSING_PARAMETER, nói mật khẩu không được để trống', async () => {
        const { password: _password, ...body } = login;
        expect(await respond(LoginDto, body)).toEqual({
            code: ResponseCode.MISSING_PARAMETER,
            message: 'Mật khẩu không được để trống',
        });
    });

    it('login mật khẩu rỗng: cũng báo để trống', async () => {
        expect(await respond(LoginDto, { ...login, password: '' })).toEqual({
            code: ResponseCode.MISSING_PARAMETER,
            message: 'Mật khẩu không được để trống',
        });
    });

    it('login mật khẩu có ký tự đặc biệt: vẫn INVALID_PARAMETER_VALUE với đúng câu cũ', async () => {
        expect(await respond(LoginDto, { ...login, password: 'abc!23' })).toEqual({
            code: ResponseCode.INVALID_PARAMETER_VALUE,
            message: 'Mật khẩu không được chứa ký tự đặc biệt',
        });
    });

    it('login mật khẩu quá ngắn: vẫn báo quá ngắn', async () => {
        expect(await respond(LoginDto, { ...login, password: 'ab1' })).toEqual({
            code: ResponseCode.INVALID_PARAMETER_VALUE,
            message: 'Mật khẩu phải có ít nhất 6 ký tự',
        });
    });

    it('signup thiếu mật khẩu cũng báo để trống', async () => {
        const body = { phonenumber: '0912345678', role: 'HV', uuid: 'u-1' };
        expect(await respond(SignupDto, body)).toEqual({
            code: ResponseCode.MISSING_PARAMETER,
            message: 'Mật khẩu không được để trống',
        });
    });
});

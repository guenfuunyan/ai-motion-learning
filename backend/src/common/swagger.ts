import { applyDecorators, type Type } from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiExtraModels, getSchemaPath } from '@nestjs/swagger';

/** Swagger UI: form multipart gồm các field của DTO cộng với các ô chọn file, để thử upload được ngay trên trang /docs. */
export function ApiMultipart(dto: Type<unknown>, ...files: string[]) {
    const fileFields = Object.fromEntries(files.map((name) => [name, { type: 'string', format: 'binary' }]));
    return applyDecorators(
        ApiConsumes('multipart/form-data'),
        ApiExtraModels(dto),
        ApiBody({ schema: { allOf: [{ $ref: getSchemaPath(dto) }, { type: 'object', properties: fileFields }] } }),
    );
}

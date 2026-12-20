import './polyfill.ts';

import { writeSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger, ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module.ts';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.ts';
import { corsOrigin } from './common/cors.ts';

process.on('uncaughtExceptionMonitor', (_error, origin) => {
    try {
        const diagnostic = {
            event: 'backend_fatal',
            timestamp: new Date().toISOString(),
            pid: process.pid,
            origin,
            uptimeSeconds: Math.round(process.uptime()),
            rssBytes: process.memoryUsage.rss(),
        };
        writeSync(2, `${JSON.stringify(diagnostic)}\n`);
    } catch {
        // Preserve Node's original fatal error if stderr is unavailable.
    }
});

async function bootstrap() {
    const app = await NestFactory.create<NestExpressApplication>(AppModule);
    // Pose3D của video chuẩn có thể lên tới vài MB khi gửi dạng JSON.
    app.useBodyParser('json', { limit: '20mb' });

    app.useGlobalPipes(
        new ValidationPipe({
            whitelist: true,
            forbidNonWhitelisted: true,
            transform: true,
        }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    app.enableCors({ origin: corsOrigin });
    app.setGlobalPrefix('it4788');

    const port = process.env.PORT ?? 3000;
    await app.listen(port);

    const logger = new Logger('Bootstrap');
    logger.log(`Server is running on: http://localhost:${port}/it4788`);
}
void bootstrap();

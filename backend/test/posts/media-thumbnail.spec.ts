import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { execFile } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import request from 'supertest';
import { EventsGateway } from '../../src/events/events.gateway';
import { MediaService } from '../../src/posts/media.service';
import { PostsController } from '../../src/posts/posts.controller';
import { PostsService } from '../../src/posts/posts.service';
import { SearchHistoryService } from '../../src/posts/search-history.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { SearchService } from '../../src/search/search.service';

jest.mock('node:child_process', () => ({
    ...jest.requireActual('node:child_process'),
    execFile: jest.fn(),
}));

type ExecCallback = (error: NodeJS.ErrnoException | null, stdout: string, stderr: string) => void;
const runFfmpeg = execFile as unknown as jest.Mock<void, [string, string[], object, ExecCallback]>;
const videoUrl = 'http://localhost:3000/it4788/videos/original/stream';
const video = { buffer: Buffer.from('test video') } as Express.Multer.File;

describe('MediaService thumbnail', () => {
    let media: MediaService;
    let workDir: string;
    let warn: jest.SpyInstance;

    beforeEach(() => {
        runFfmpeg.mockReset();
        warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        media = new MediaService(new ConfigService({ FFMPEG_BIN: 'test-ffmpeg' }));
    });

    afterEach(() => jest.restoreAllMocks());

    function captureThumbnailPath(args: string[]) {
        const outputPath = args[args.length - 1];
        workDir = dirname(outputPath);
        expect(existsSync(args[args.indexOf('-i') + 1])).toBe(true);
        return outputPath;
    }

    it('uploads the generated thumbnail and removes its temporary directory', async () => {
        runFfmpeg.mockImplementation((executable, args, options, callback) => {
            expect(executable).toBe('test-ffmpeg');
            expect(options).toMatchObject({ windowsHide: true, timeout: 30_000 });
            writeFileSync(captureThumbnailPath(args), 'thumbnail bytes');
            callback(null, '', '');
        });
        const upload = jest.spyOn(media, 'uploadFile').mockResolvedValue('http://media.test/thumb');

        await expect(media.generateAndUploadThumbnail(video, videoUrl)).resolves.toBe(
            'http://media.test/thumb?is_thumb=true',
        );
        expect(upload).toHaveBeenCalledWith(
            expect.objectContaining({ buffer: Buffer.from('thumbnail bytes') }),
        );
        expect(existsSync(workDir)).toBe(false);
    });

    it('uses the FFmpeg on PATH when ffmpeg-static did not download its binary', async () => {
        jest.replaceProperty(process, 'env', { ...process.env, FFMPEG_BIN: '' });
        media = new MediaService(new ConfigService({}));
        runFfmpeg.mockImplementation((_executable, args, _options, callback) => {
            writeFileSync(captureThumbnailPath(args), 'thumbnail bytes');
            callback(null, '', '');
        });
        jest.spyOn(media, 'uploadFile').mockResolvedValue('http://media.test/thumb');

        await media.generateAndUploadThumbnail(video, videoUrl);
        const bundled = ffmpegPath as unknown as string;
        expect(runFfmpeg.mock.calls[0][0]).toBe(existsSync(bundled) ? bundled : 'ffmpeg');
    });

    it.each(['ENOENT', 'EFTYPE', 1])(
        'continues after FFmpeg error %s and removes partial output',
        async (code) => {
            runFfmpeg.mockImplementation((_executable, args, _options, callback) => {
                const outputPath = captureThumbnailPath(args);
                const error = Object.assign(new Error('private subprocess details'), { code });
                if (code === 'EFTYPE') throw error;
                if (code === 1) writeFileSync(outputPath, 'partial thumbnail');
                callback(error as NodeJS.ErrnoException, '', 'private subprocess details');
            });
            const upload = jest.spyOn(media, 'uploadFile');

            await expect(media.generateAndUploadThumbnail(video, videoUrl)).resolves.toBe(videoUrl);
            expect(upload).not.toHaveBeenCalled();
            expect(existsSync(workDir)).toBe(false);
            expect(warn).toHaveBeenCalledWith(
                `Thumbnail failed: stage=encode code=${code} killed=false`,
            );
        },
    );

    it('cleans up when thumbnail storage fails', async () => {
        runFfmpeg.mockImplementation((_executable, args, _options, callback) => {
            writeFileSync(captureThumbnailPath(args), 'thumbnail bytes');
            callback(null, '', '');
        });
        jest.spyOn(media, 'uploadFile').mockRejectedValue(new Error('private response body'));

        await expect(media.generateAndUploadThumbnail(video, videoUrl)).resolves.toBe(videoUrl);
        expect(existsSync(workDir)).toBe(false);
        expect(warn).toHaveBeenCalledWith(
            'Thumbnail failed: stage=upload code=unknown killed=false',
        );
    });

    it('stores one post with the original video URLs and serves another HTTP request after the spawn error', async () => {
        runFfmpeg.mockImplementation((_executable, args) => {
            captureThumbnailPath(args);
            throw Object.assign(new Error('spawn failed'), { code: 'EFTYPE' });
        });
        const left = `${videoUrl}?side=left`;
        const right = `${videoUrl}?side=right`;
        jest.spyOn(media, 'uploadFile').mockResolvedValueOnce(left).mockResolvedValueOnce(right);
        const createPost = jest.fn().mockResolvedValue({ id: 'new-post' });
        const module = await Test.createTestingModule({
            controllers: [PostsController],
            providers: [
                PostsService,
                { provide: MediaService, useValue: media },
                { provide: EventsGateway, useValue: {} },
                { provide: SearchService, useValue: { indexPost: jest.fn() } },
                { provide: SearchHistoryService, useValue: {} },
                {
                    provide: PrismaService,
                    useValue: {
                        user: {
                            findFirst: jest
                                .fn()
                                .mockResolvedValue({ id: 'teacher', status: 'ACTIVE', role: 'GV' }),
                        },
                        post: { create: createPost },
                        enrollment: { findMany: jest.fn().mockResolvedValue([]) },
                    },
                },
            ],
        }).compile();
        const app: INestApplication = module.createNestApplication();
        app.useGlobalPipes(
            new ValidationPipe({
                whitelist: true,
                forbidNonWhitelisted: true,
                transform: true,
            }),
        );
        await app.init();
        try {
            await request(app.getHttpServer())
                .post('/add_post')
                .field('token', 'test-token')
                .field('device_master', 'test-device')
                .attach('left_video', video.buffer, 'left.mp4')
                .attach('right_video', video.buffer, 'right.mp4')
                .expect(200)
                .expect(({ body }) => expect(body.data).toEqual({ id: 'new-post' }));
            expect(createPost).toHaveBeenCalledTimes(1);
            expect(createPost).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    media: [left, right],
                    leftVideoThumb: left,
                    rightVideoThumb: right,
                }),
            });
            expect(runFfmpeg).toHaveBeenCalledTimes(2);
            expect(existsSync(workDir)).toBe(false);

            await request(app.getHttpServer())
                .post('/check_new_item')
                .send({ category_id: '0' })
                .expect(200)
                .expect(({ body }) => expect(body.data).toEqual({ new_items: '0' }));
        } finally {
            await app.close();
        }
    });
});

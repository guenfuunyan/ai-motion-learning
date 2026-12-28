import { PassThrough, Readable } from 'stream';
import { MediaController } from '../../src/posts/media.controller';
import type { MediaService } from '../../src/posts/media.service';

describe('MediaController: media server đóng kết nối giữa chừng', () => {
    it.each(['stream', 'download'] as const)('%s không làm sập tiến trình', async (method) => {
        const body = new ReadableStream<Uint8Array>({
            start(controller) {
                controller.enqueue(new Uint8Array([1, 2, 3]));
                controller.error(new Error('other side closed'));
            },
        });
        const mediaService = {
            getVideoResponse: jest
                .fn()
                .mockResolvedValue(
                    new Response(body, { status: 200, headers: { 'content-type': 'video/mp4' } }),
                ),
        };
        const res = Object.assign(new PassThrough(), {
            setHeader: jest.fn(),
            status: jest.fn().mockReturnThis(),
            send: jest.fn(),
        });
        const controller = new MediaController(mediaService as unknown as MediaService);

        const crashed = jest.fn();
        process.on('uncaughtException', crashed);
        try {
            if (method === 'stream') {
                await controller.stream('video-1', '', '', res as never);
            } else {
                await controller.download('video-1', '', res as never);
            }
            await new Promise((resolve) => setTimeout(resolve, 50));
        } finally {
            process.off('uncaughtException', crashed);
        }

        expect(crashed).not.toHaveBeenCalled();
    });

    it('handles an upstream error arriving after the client disconnects', async () => {
        const source = new PassThrough();
        const convert = jest.spyOn(Readable, 'fromWeb').mockReturnValue(source);
        const mediaService = { getVideoResponse: jest.fn().mockResolvedValue(new Response('video')) };
        const res = Object.assign(new PassThrough(), {
            setHeader: jest.fn(), status: jest.fn().mockReturnThis(), send: jest.fn(),
        });
        try {
            await new MediaController(mediaService as unknown as MediaService).stream('video-1', '', '', res as never);
            res.destroy();
            await new Promise<void>(resolve => setImmediate(resolve));
            expect(() => source.emit('error', new Error('late upstream error'))).not.toThrow();
        } finally {
            convert.mockRestore();
        }
    });
});

import { ConfigService } from '@nestjs/config';
import { MediaService } from '../../src/posts/media.service';

jest.mock('cloudinary', () => ({
    v2: { config: jest.fn(), uploader: { upload_stream: jest.fn() } },
}));

describe('MediaService.getVideoResponse - videoId tu URL cong khai', () => {
    const config = {
        MEDIA_BASE_URL: 'http://media.local:8000',
        MEDIA_API_KEY: 'fixture-key',
        MEDIA_API_SUBJECT: 'fixture-subject',
    };
    let service: MediaService;
    let fetchMock: jest.SpyInstance;

    beforeEach(() => {
        service = new MediaService({
            get: (key: string) => config[key as keyof typeof config],
        } as unknown as ConfigService);
        fetchMock = jest
            .spyOn(globalThis, 'fetch')
            .mockResolvedValue(new Response('ok', { status: 200 }));
    });

    afterEach(() => {
        fetchMock.mockRestore();
    });

    it.each(['../../admin/config', '..', 'a/b', 'abc?x=', 'abc#', 'abc%2F..', '', 'a'.repeat(129)])(
        'tu choi videoId %p, khong goi media server',
        async (videoId) => {
            await expect(service.getVideoResponse(videoId)).rejects.toThrow('Invalid video id');
            expect(fetchMock).not.toHaveBeenCalled();
        },
    );

    it.each(['vid_123', '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b'])(
        'van cho phep videoId hop le %p',
        async (videoId) => {
            await service.getVideoResponse(videoId, 'bytes=0-1');
            expect(fetchMock).toHaveBeenCalledWith(
                `http://media.local:8000/v1/videos/${videoId}/download`,
                expect.objectContaining({
                    headers: expect.objectContaining({ Range: 'bytes=0-1' }),
                }),
            );
        },
    );
});

import { PostsService } from '../../src/posts/posts.service';

// Hàm thuần, không cần dựng DI: gọi thẳng trên prototype.
const describe_ = (error: unknown): string =>
    (
        PostsService.prototype as unknown as { describeGradingError(e: unknown): string }
    ).describeGradingError(error);

describe('PostsService.describeGradingError: lý do chấm lỗi nói được cho người dùng', () => {
    it.each([
        [new TypeError('fetch failed'), /Không kết nối được máy chủ chấm điểm/],
        [new Error('Grading job j1 timed out after 4200000 ms.'), /quá thời gian chờ/],
        [new Error('RuntimeError: GVHMR did not finish within 1800s'), /quá thời gian chờ/],
        [new Error('Server restarted before this local job finished.'), /khởi động lại giữa chừng/],
        [
            new Error('PoseExtractionError: Could not detect a person clearly in the student video (usable in 3/90)'),
            /video của bạn/,
        ],
        [
            new Error('PoseExtractionError: Could not detect a person clearly in the reference video'),
            /video mẫu/,
        ],
        [new Error('PoseExtractionError: Cannot open the video file'), /Video không đọc được/],
        [
            new Error('RuntimeError: GVHMR runner failed (exit 1): iio.improps(video_path, plugin="pyav").shape'),
            /Video không đọc được/,
        ],
        [new Error('RuntimeError: GVHMR runner failed (exit 1): CUDA out of memory'), /xử lý video/],
    ])('%s', (error, expected) => {
        expect(describe_(error)).toMatch(expected);
    });

    it('lỗi lạ: bỏ đường dẫn nội bộ và cắt ngắn', () => {
        const message = describe_(
            new Error(`ValueError: cannot read G:\\data\\videos\\a.mp4 and /home/dumbe/x.npz ${'x'.repeat(300)}`),
        );
        expect(message).not.toMatch(/G:\\|\/home\//);
        expect(message.length).toBeLessThan(200);
    });
});

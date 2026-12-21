import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
    gradingImagePath,
    readGradingReport,
    saveGradingReport,
    type SideReport,
} from '../../src/grading/grading-report.ts';

const JOB = '11111111-1111-4111-8111-111111111111';
const media = { baseUrl: 'http://media', apiKey: 'key', subject: 'subject' };

const side = (images: (string | null)[]): SideReport & { jobId: string } => ({
    side: 'left',
    label: 'Video trái',
    score: 45.7,
    raw_distance: 11.7,
    jobId: JOB,
    report: { segments: images.map((image, index) => ({ index: index + 1, image })) },
});

describe('grading report storage', () => {
    let directory: string;
    let originalFetch: typeof global.fetch;
    const fetchMock = jest.fn();

    beforeEach(() => {
        directory = fs.mkdtempSync(path.join(os.tmpdir(), 'grading-report-'));
        process.env.GRADING_RESULT_DIR = directory;
        originalFetch = global.fetch;
        fetchMock.mockReset();
        global.fetch = fetchMock as unknown as typeof global.fetch;
    });

    afterEach(() => {
        global.fetch = originalFetch;
        fs.rmSync(directory, { recursive: true, force: true });
        delete process.env.GRADING_RESULT_DIR;
    });

    const imageResponse = (bytes: number[]) =>
        ({
            ok: true,
            arrayBuffer: () => Promise.resolve(new Uint8Array(bytes).buffer),
        }) as Response;

    it('tải ảnh từ media server kèm khóa, lưu theo uuid và ghi báo cáo không có jobId', async () => {
        fetchMock.mockResolvedValue(imageResponse([0xff, 0xd8, 1, 2]));

        await saveGradingReport('post-1', media, 45.7, [side(['seg-1.jpg', 'seg-2.jpg'])]);

        expect(fetchMock).toHaveBeenCalledWith(
            `http://media/v1/jobs/${JOB}/report/seg-1.jpg`,
            expect.objectContaining({
                headers: { 'X-WHAM-Subject': 'subject', 'X-WHAM-Api-Key': 'key' },
            }),
        );
        const report = await readGradingReport('post-1');
        expect(report?.average_score).toBe(45.7);
        expect(report?.sides[0]).not.toHaveProperty('jobId');
        const names = report!.sides[0].report.segments.map((segment) => segment.image);
        expect(names).toHaveLength(2);
        for (const name of names) {
            const file = gradingImagePath(name!);
            expect(file).not.toBeNull();
            expect([...fs.readFileSync(file!)]).toEqual([0xff, 0xd8, 1, 2]);
        }
    });

    it('ảnh tải lỗi thì để null, vẫn giữ số liệu', async () => {
        fetchMock
            .mockResolvedValueOnce({ ok: false } as Response)
            .mockRejectedValueOnce(new Error('network'));
        const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);

        await saveGradingReport('post-1', media, 45.7, [side(['seg-1.jpg', 'seg-2.jpg'])]);

        const report = await readGradingReport('post-1');
        expect(report?.sides[0].report.segments.map((segment) => segment.image)).toEqual([
            null,
            null,
        ]);
        expect(report?.sides[0].score).toBe(45.7);
        errors.mockRestore();
    });

    it('chỉ tải tên dạng seg-N.jpg, không tải đường dẫn lạ', async () => {
        await saveGradingReport('post-1', media, 45.7, [
            side(['../../secret.jpg', 'seg-1.png', null]),
        ]);

        expect(fetchMock).not.toHaveBeenCalled();
        const report = await readGradingReport('post-1');
        expect(report?.sides[0].report.segments.map((segment) => segment.image)).toEqual([
            null,
            null,
            null,
        ]);
    });

    it('jobId không đúng dạng uuid thì không tải gì', async () => {
        await saveGradingReport('post-1', media, 45.7, [{ ...side(['seg-1.jpg']), jobId: '../x' }]);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('chấm lại thì xóa ảnh của lần trước', async () => {
        fetchMock.mockResolvedValue(imageResponse([1]));
        await saveGradingReport('post-1', media, 40, [side(['seg-1.jpg'])]);
        const first = (await readGradingReport('post-1'))!.sides[0].report.segments[0].image!;

        await saveGradingReport('post-1', media, 80, [side(['seg-1.jpg'])]);

        expect(gradingImagePath(first)).toBeNull();
        const second = (await readGradingReport('post-1'))!;
        expect(second.average_score).toBe(80);
        expect(gradingImagePath(second.sides[0].report.segments[0].image!)).not.toBeNull();
    });

    it('chỉ đọc được ảnh có tên uuid.jpg và đang tồn tại', () => {
        expect(gradingImagePath('../reports/post-1.json')).toBeNull();
        expect(gradingImagePath('11111111-1111-4111-8111-111111111111.jpg')).toBeNull();
    });

    it('chưa có báo cáo thì đọc ra null', async () => {
        expect(await readGradingReport('khong-co')).toBeNull();
    });
});

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReportMotion, ReportSegment } from '../src/features/grading/api';
import { Pose3D, project, worstStep } from '../src/features/grading/Pose3D';

const STEPS = 20;
const times = Array.from({ length: STEPS }, (_, i) => i / 10);
const pose = Array.from({ length: 66 }, (_, i) => i);
const motion: ReportMotion = {
    bones: [[0, 1]], teacher: times.map(() => pose), student: times.map(() => pose), teacher_s: times, student_s: times, bad: times.map(() => [0]),
};
const segment = (index: number, deduction: number, worst: number) =>
    ({ index, deduction, worst_teacher_time_s: worst, worst_student_time_s: worst }) as ReportSegment;

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('xem lại động tác 3D', () => {
    it('mở ở chỗ lệch nhất của đoạn mất nhiều điểm nhất, bấm đoạn khác thì nhảy tới', () => {
        render(<Pose3D motion={motion} segments={[segment(1, 5, 0.3), segment(2, 9, 1.4)]} />);
        const time = screen.getByRole('slider', { name: 'Thời điểm' }) as HTMLInputElement;
        expect(time.value).toBe('14');
        fireEvent.click(screen.getByRole('button', { name: 'Đoạn 1' }));
        expect(time.value).toBe('3');
        expect(screen.getByText('Học viên · giây 0,3')).toBeTruthy();
    });

    it('phát từ chỗ đang đứng, hết thì quay về đầu', () => {
        vi.useFakeTimers();
        render(<Pose3D motion={motion} segments={[segment(1, 5, 1.8)]} />);
        const time = screen.getByRole('slider', { name: 'Thời điểm' }) as HTMLInputElement;
        fireEvent.click(screen.getByRole('button', { name: 'Phát' }));
        act(() => { vi.advanceTimersByTime(100); });
        expect(time.value).toBe('19');
        act(() => { vi.advanceTimersByTime(100); });
        expect(time.value).toBe('0');
        fireEvent.click(screen.getByRole('button', { name: 'Tạm dừng' }));
        act(() => { vi.advanceTimersByTime(500); });
        expect(time.value).toBe('0');
    });

    it('xoay 90 độ thì phía trước người thành bên cạnh', () => {
        expect(project([0, 0, 50], 0)[0]).toBeCloseTo(0);
        expect(project([0, 0, 50], 90)[0]).toBeCloseTo(50);
        expect(worstStep(motion, segment(1, 1, 0.72))).toBe(7);
    });
});

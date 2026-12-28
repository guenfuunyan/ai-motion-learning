import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { PauseIcon, PlayIcon } from '@phosphor-icons/react';
import { AppButton } from '../../shared/ui';
import type { ReportMotion, ReportSegment } from './api';

const STEP_MS = 100; // engine lấy mẫu khoảng 10 khung hình/giây
const HEIGHT_CM = 200;
const seconds = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Bước phát lại gần nhất với khung hình lệch nhiều nhất của đoạn. */
export function worstStep(motion: ReportMotion, segment: Pick<ReportSegment, 'worst_teacher_time_s' | 'worst_student_time_s'>): number {
    const distance = (step: number) =>
        Math.abs(motion.teacher_s[step] - segment.worst_teacher_time_s) + Math.abs(motion.student_s[step] - segment.worst_student_time_s);
    return motion.teacher_s.reduce((best, _, step) => (distance(step) < distance(best) ? step : best), 0);
}

/** Xoay điểm (cm, y hướng lên) quanh trục đứng rồi nghiêng nhẹ từ trên xuống; trả [ngang, dọc, độ gần]. */
export function project([x, y, z]: number[], yawDegrees: number): [number, number, number] {
    const yaw = (yawDegrees * Math.PI) / 180;
    const tilt = 0.17;
    const side = x * Math.cos(yaw) + z * Math.sin(yaw);
    const near = z * Math.cos(yaw) - x * Math.sin(yaw);
    return [side, y * Math.cos(tilt) - near * Math.sin(tilt), near * Math.cos(tilt) + y * Math.sin(tilt)];
}

function drawFigure(
    context: CanvasRenderingContext2D, pose: number[], motion: ReportMotion, bad: Set<number>,
    yaw: number, centre: number, floor: number, scale: number, colors: { bone: string; bad: string; joint: string; ground: string },
) {
    context.strokeStyle = colors.ground;
    context.lineWidth = 1;
    for (let line = -2; line <= 2; line++) {
        for (const [from, to] of [[[line * 30, 0, -60], [line * 30, 0, 60]], [[-60, 0, line * 30], [60, 0, line * 30]]]) {
            const [x1, y1] = project(from, yaw);
            const [x2, y2] = project(to, yaw);
            context.beginPath();
            context.moveTo(centre + x1 * scale, floor - y1 * scale);
            context.lineTo(centre + x2 * scale, floor - y2 * scale);
            context.stroke();
        }
    }

    const points = Array.from({ length: pose.length / 3 }, (_, joint) => project(pose.slice(joint * 3, joint * 3 + 3), yaw));
    const at = (joint: number): [number, number] => [centre + points[joint][0] * scale, floor - points[joint][1] * scale];
    context.lineCap = 'round';
    motion.bones
        .map(([a, b], index) => ({ a, b, wrong: bad.has(index), depth: points[a][2] + points[b][2] }))
        .sort((first, second) => first.depth - second.depth) // xương ở xa vẽ trước
        .forEach(({ a, b, wrong }) => {
            context.strokeStyle = wrong ? colors.bad : colors.bone;
            context.lineWidth = (wrong ? 9 : 6) * scale;
            context.beginPath();
            context.moveTo(...at(a));
            context.lineTo(...at(b));
            context.stroke();
        });
    context.fillStyle = colors.joint;
    for (let joint = 0; joint < points.length; joint++) {
        context.beginPath();
        context.arc(...at(joint), 2.6 * scale, 0, Math.PI * 2);
        context.fill();
    }
    context.fillStyle = colors.bone; // khớp cuối cột sống là đầu
    context.beginPath();
    context.arc(at(15)[0], at(15)[1] - 5 * scale, 10 * scale, 0, Math.PI * 2);
    context.fill();
}

/** Phát lại hai khung xương 3D (giáo viên | học viên) theo đúng cặp khung hình dùng để tính điểm. Kéo để xoay. */
export function Pose3D({ motion, segments }: { motion: ReportMotion; segments: ReportSegment[] }) {
    const last = motion.teacher.length - 1;
    const canvas = useRef<HTMLCanvasElement>(null);
    const drag = useRef<{ x: number; yaw: number }>(undefined);
    const [step, setStep] = useState(() => {
        const costliest = segments.reduce((a, b) => (b.deduction > a.deduction ? b : a));
        return worstStep(motion, costliest);
    });
    const [yaw, setYaw] = useState(25);
    const [playing, setPlaying] = useState(false);
    const [width, setWidth] = useState(0);
    const id = useId();

    useEffect(() => {
        const element = canvas.current;
        if (!element || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(() => setWidth(element.clientWidth));
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (!playing) return;
        const timer = setInterval(() => setStep((current) => (current >= last ? 0 : current + 1)), STEP_MS);
        return () => clearInterval(timer);
    }, [playing, last]);

    useEffect(() => {
        const element = canvas.current;
        if (!element || !width) return;
        const context = element.getContext('2d');
        if (!context) return;
        const ratio = window.devicePixelRatio || 1;
        const height = element.clientHeight;
        element.width = Math.round(width * ratio);
        element.height = Math.round(height * ratio);
        context.scale(ratio, ratio);
        const css = getComputedStyle(element);
        const color = (name: string) => css.getPropertyValue(name).trim();
        const shared = { bad: color('--color-error'), joint: color('--color-white'), ground: 'rgb(255 255 255 / 0.16)' };
        const scale = Math.min((height * 0.8) / HEIGHT_CM, width / 2 / 190);
        const bad = new Set(motion.bad[step]);
        const floor = height * 0.88;
        drawFigure(context, motion.teacher[step], motion, bad, yaw, width * 0.25, floor, scale, { ...shared, bone: color('--color-success') });
        drawFigure(context, motion.student[step], motion, bad, yaw, width * 0.75, floor, scale, { ...shared, bone: color('--color-primary') });
    }, [motion, step, yaw, width]);

    function move(event: PointerEvent) {
        if (!drag.current) return;
        const turned = drag.current.yaw + (event.clientX - drag.current.x) * 0.6;
        setYaw(((((turned + 180) % 360) + 360) % 360) - 180);
    }

    return (
        <figure className="pose3d">
            <figcaption>Xem lại động tác 3D <span className="muted">kéo ngang để xoay</span></figcaption>
            <div className="pose3d-stage">
                <span className="stage-label">Giáo viên · giây {seconds.format(motion.teacher_s[step])}</span>
                <span className="stage-label pose3d-student">Học viên · giây {seconds.format(motion.student_s[step])}</span>
                <canvas
                    ref={canvas}
                    role="img"
                    aria-label="Khung xương 3D: bên trái giáo viên, bên phải học viên, phần lệch tô đỏ"
                    onPointerDown={(event) => {
                        drag.current = { x: event.clientX, yaw };
                        event.currentTarget.setPointerCapture?.(event.pointerId);
                    }}
                    onPointerMove={move}
                    onPointerUp={() => { drag.current = undefined; }}
                    onPointerCancel={() => { drag.current = undefined; }}
                />
            </div>
            <div className="pose3d-controls">
                <AppButton variant="secondary" aria-label={playing ? 'Tạm dừng' : 'Phát'} onClick={() => setPlaying((value) => !value)}>
                    {playing ? <PauseIcon size={18} weight="fill" aria-hidden /> : <PlayIcon size={18} weight="fill" aria-hidden />}
                </AppButton>
                <label htmlFor={`${id}-time`} className="sr-only">Thời điểm</label>
                <input id={`${id}-time`} type="range" min={0} max={last} value={step}
                    aria-valuetext={`Học viên giây ${seconds.format(motion.student_s[step])}`}
                    onChange={(event) => { setPlaying(false); setStep(Number(event.target.value)); }} />
                <span className="pose3d-turn">
                    <label htmlFor={`${id}-yaw`}>Xoay</label>
                    <input id={`${id}-yaw`} className="pose3d-yaw" type="range" min={-180} max={180} value={Math.round(yaw)}
                        aria-valuetext={`${Math.round(yaw)} độ`} onChange={(event) => setYaw(Number(event.target.value))} />
                </span>
            </div>
            <div className="pose3d-jumps" role="group" aria-label="Tới chỗ lệch nhất của từng đoạn">
                <span className="muted">Chỗ lệch nhất:</span>
                {segments.map((segment) => (
                    <AppButton key={segment.index} variant="secondary" onClick={() => { setPlaying(false); setStep(worstStep(motion, segment)); }}>
                        Đoạn {segment.index}
                    </AppButton>
                ))}
            </div>
        </figure>
    );
}

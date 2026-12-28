import type { ReportJoint, ReportSegment } from './api';

export interface Advice {
    /** Cùng key là cùng một lỗi (ví dụ góc vai và độ nghiêng cánh tay đều là "nâng tay chưa đủ cao"). */
    key: string;
    problem: string;
    fix: string;
}

type Wording = { part: string; more: [problem: string, fix: string]; less: [problem: string, fix: string] };

const raiseArm: Wording = {
    part: 'cánh tay',
    more: ['nâng cao hơn bài mẫu', 'Hạ cánh tay xuống'],
    less: ['nâng chưa đủ cao', 'Nâng cánh tay lên'],
};

// Lấy từ góc của engine (media-grading-server/app/pose2d.py): khuỷu, gối, hông 180° là thẳng;
// tay và chân so với phương thẳng đứng 0° là buông xuống; RIÊNG thân người 180° là đứng thẳng.
const WORDING: Record<string, Wording> = {
    elbow: { part: 'khuỷu tay', more: ['duỗi thẳng hơn bài mẫu', 'Gập khuỷu tay lại'], less: ['gập nhiều hơn bài mẫu', 'Duỗi tay ra'] },
    shoulder: raiseArm,
    upper_arm_vert: raiseArm,
    forearm_vert: { part: 'cẳng tay', more: ['đưa lên cao hơn bài mẫu', 'Hạ bàn tay xuống'], less: ['đưa lên chưa đủ cao', 'Đưa bàn tay lên'] },
    hip: { part: 'hông bên', more: ['gập chưa đủ', 'Gập người ở hông'], less: ['gập nhiều hơn bài mẫu', 'Mở hông, đứng thẳng lên'] },
    knee: { part: 'đầu gối', more: ['thẳng hơn bài mẫu', 'Khuỵu gối xuống'], less: ['gập nhiều hơn bài mẫu', 'Duỗi thẳng chân ra'] },
    thigh_vert: { part: 'đùi', more: ['đưa ra xa hơn bài mẫu', 'Thu đùi về'], less: ['nâng hoặc mở chưa đủ', 'Nâng hoặc mở đùi ra'] },
    shank_vert: { part: 'cẳng chân', more: ['nghiêng hơn bài mẫu', 'Đưa cẳng chân về thẳng đứng'], less: ['chưa nghiêng đủ', 'Đưa cẳng chân nghiêng ra'] },
    torso_tilt: { part: 'thân người', more: ['thẳng hơn bài mẫu', 'Nghiêng người theo bài mẫu'], less: ['nghiêng hơn bài mẫu', 'Giữ lưng thẳng lên'] },
};
const SIDES: Record<string, string> = { L: ' trái', R: ' phải' };

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** Đổi một góc lệch thành câu dễ hiểu. undefined nếu engine có góc lạ. */
export function adviceFor(joint: Pick<ReportJoint, 'code' | 'teacher_deg' | 'student_deg' | 'difference_deg'>): Advice | undefined {
    const [, name, side = ''] = /^(.*?)(?:_([LR]))?$/.exec(joint.code ?? '') ?? [];
    const wording = WORDING[name];
    if (!wording) return;
    const more = joint.student_deg > joint.teacher_deg;
    const [problem, fix] = more ? wording.more : wording.less;
    const big = joint.difference_deg >= 30;
    const small = joint.difference_deg < 15;
    return {
        key: `${wording.part}${side}${more}`,
        problem: `${capital(wording.part)}${SIDES[side] ?? ''} ${problem}${big ? ' nhiều' : small ? ' một chút' : ''}`,
        fix: `${fix}${big ? ' nhiều hơn nữa' : small ? ' một chút' : ' thêm'}`,
    };
}

/** Các lỗi khác nhau của một đoạn, lỗi nặng nhất trước. */
export function segmentAdvice(segment: Pick<ReportSegment, 'joints'>): Advice[] {
    const seen = new Set<string>();
    return segment.joints.flatMap((joint) => {
        const advice = adviceFor(joint);
        if (!advice || seen.has(advice.key)) return [];
        seen.add(advice.key);
        return [advice];
    });
}

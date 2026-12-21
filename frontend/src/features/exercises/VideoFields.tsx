import { useEffect, useId, useRef, useState } from 'react';
import { ArrowsLeftRightIcon, VideoCameraIcon } from '@phosphor-icons/react';
import { AppButton } from '../../shared/ui';
import { MAX_VIDEO_MB, MIN_VIDEO_SECONDS, validateVideo } from './videoCheck';
import './exercises.css';

type Side = 'left' | 'right';
const SIDES: Side[] = ['left', 'right'];
const LABEL = { left: 'Video góc trái', right: 'Video góc phải' };
const NAME = { left: 'trái', right: 'phải' };

type PostVideo = { url: string; side?: Side };

/** Các góc bài mẫu có, nếu server cho biết; không biết thì undefined (khi đó chỉ cần ít nhất một video). */
export function videoSides(videos: PostVideo[]): Side[] | undefined {
    return videos.length > 0 && videos.every((video) => video.side) ? videos.map((video) => video.side as Side) : undefined;
}

/** Video hiện có theo góc. Server cũ không báo góc thì theo thứ tự: trái rồi phải. */
export function videosBySide(videos: PostVideo[]): Partial<Record<Side, string>> {
    return Object.fromEntries(videos.map((video, index) => [video.side ?? SIDES[index], video.url]));
}

interface Selection {
    file?: File;
    error?: string;
    checking?: boolean;
}

/** `sides`: chỉ các góc này được chọn video, và phải chọn đủ. Bỏ trống = góc nào cũng được, cần ít nhất một. */
export function useVideoSelection(onChange: () => void, sides?: Side[]) {
    const [slots, setSlots] = useState<Record<Side, Selection>>({ left: {}, right: {} });
    const revisions = useRef({ left: 0, right: 0 });

    async function pick(side: Side, file: File) {
        onChange();
        const revision = ++revisions.current[side];
        setSlots((current) => ({ ...current, [side]: { checking: true } }));
        const error = await validateVideo(file);
        if (revision !== revisions.current[side]) return;
        setSlots((current) => ({ ...current, [side]: error ? { error } : { file } }));
    }

    function swap() {
        onChange();
        setSlots((current) => ({ left: current.right, right: current.left }));
    }

    return {
        slots, pick, swap,
        left: slots.left.file,
        right: slots.right.file,
        sides,
        ready: sides ? sides.every((side) => slots[side].file) : Boolean(slots.left.file || slots.right.file),
        checking: Boolean(slots.left.checking || slots.right.checking),
        invalid: Boolean(slots.left.error || slots.right.error),
    };
}

function SelectedVideo({ file, label }: { file: File; label: string }) {
    const [url, setUrl] = useState('');
    useEffect(() => {
        const previewUrl = URL.createObjectURL(file);
        setUrl(previewUrl);
        return () => URL.revokeObjectURL(previewUrl);
    }, [file]);

    return url && <video src={url} controls playsInline preload="metadata" aria-label={`Xem trước ${label.toLowerCase()}`} />;
}

export function VideoFields({ selection, legend, currentVideos, disabled }: {
    selection: ReturnType<typeof useVideoSelection>;
    legend: string;
    currentVideos?: Partial<Record<Side, string>>;
    disabled: boolean;
}) {
    const id = useId();
    const { slots, pick, swap, left, right, checking, invalid, sides } = selection;
    const allowed = (side: Side) => !sides || sides.includes(side);
    const missing = sides && !checking && !invalid && !currentVideos ? sides.filter((side) => !slots[side].file) : [];
    const hint = currentVideos
        ? 'Giữ video cũ ở góc bạn không thay.'
        : sides?.length === 2
          ? 'Bài mẫu có hai góc: cần nộp đủ video góc trái và góc phải.'
          : sides
            ? `Bài mẫu chỉ có góc ${NAME[sides[0]]}: chỉ nộp video góc ${NAME[sides[0]]}, góc còn lại để trống.`
            : 'Cần ít nhất một video, góc trái hoặc góc phải; có thể thêm cả hai.';

    return (
        <fieldset className="field angle-picker" disabled={disabled}>
            <legend>{legend}</legend>
            <p className="field-hint">
                {hint}
                {' '}Mỗi video dài ít nhất {MIN_VIDEO_SECONDS} giây, tối đa {MAX_VIDEO_MB} MB.
            </p>
            <div className="stage stage-two video-inputs">
                {SIDES.map((side) => {
                    const { file, error, checking: pending } = slots[side];
                    const inputId = `${id}-${side}`;
                    return (
                        <div className="stage-half video-input" key={side}>
                            {file
                                ? <SelectedVideo file={file} label={LABEL[side]} />
                                : currentVideos?.[side] && <video src={currentVideos[side]} controls playsInline preload="metadata" aria-label={LABEL[side]} />}
                            <div className="video-input-controls">
                                <label className="file-pick" htmlFor={inputId}>
                                    <span className="btn btn-secondary">
                                        <VideoCameraIcon size={18} aria-hidden /> {LABEL[side]}
                                    </span>
                                    <input
                                        id={inputId}
                                        type="file"
                                        name={`${side}_video`}
                                        accept="video/*"
                                        disabled={!allowed(side)}
                                        aria-describedby={`${inputId}-status`}
                                        aria-invalid={Boolean(error)}
                                        onChange={(event) => {
                                            const selected = event.currentTarget.files?.[0];
                                            event.currentTarget.value = '';
                                            if (selected) void pick(side, selected);
                                        }}
                                    />
                                </label>
                                <span className={error ? 'angle-error' : 'angle-file'} id={`${inputId}-status`} role={error ? 'alert' : 'status'}>
                                    {error || (pending ? 'Đang kiểm tra video…' : file?.name ?? (!allowed(side) ? 'Bài mẫu không có góc này, để trống' : currentVideos?.[side] ? 'Đang giữ video cũ' : 'Chưa chọn video'))}
                                </span>
                            </div>
                        </div>
                    );
                })}
            </div>
            {missing.length > 0 && missing.length < sides!.length && (
                <p role="status">Còn thiếu video góc {missing.map((side) => NAME[side]).join(' và ')}.</p>
            )}
            {(left || right) && (!sides || sides.length === 2) && (
                <AppButton variant="secondary" disabled={disabled || checking || invalid} onClick={swap}>
                    <ArrowsLeftRightIcon size={18} aria-hidden /> Đổi góc trái và phải
                </AppButton>
            )}
        </fieldset>
    );
}

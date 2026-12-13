import { useEffect, useId, useRef, useState } from 'react';
import { ArrowsLeftRightIcon, VideoCameraIcon } from '@phosphor-icons/react';
import { AppButton } from '../../shared/ui';
import { MAX_VIDEO_MB, MIN_VIDEO_SECONDS, validateVideo } from './videoCheck';
import './exercises.css';

type Side = 'left' | 'right';
const SIDES: Side[] = ['left', 'right'];
const LABEL = { left: 'Video góc trái', right: 'Video góc phải' };

interface Selection {
    file?: File;
    error?: string;
    checking?: boolean;
}

export function useVideoSelection(onChange: () => void) {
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
        complete: Boolean(slots.left.file && slots.right.file),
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
    currentVideos?: string[];
    disabled: boolean;
}) {
    const id = useId();
    const { slots, pick, swap, left, right, checking, invalid } = selection;

    return (
        <fieldset className="field angle-picker" disabled={disabled}>
            <legend>{legend}</legend>
            <p className="field-hint">
                {currentVideos ? 'Giữ video cũ ở góc bạn không thay.' : 'Cần đủ hai góc trái và phải.'}
                {' '}Mỗi video dài ít nhất {MIN_VIDEO_SECONDS} giây, tối đa {MAX_VIDEO_MB} MB.
            </p>
            <div className="stage stage-two video-inputs">
                {SIDES.map((side, index) => {
                    const { file, error, checking: pending } = slots[side];
                    const inputId = `${id}-${side}`;
                    return (
                        <div className="stage-half video-input" key={side}>
                            {file
                                ? <SelectedVideo file={file} label={LABEL[side]} />
                                : currentVideos?.[index] && <video src={currentVideos[index]} controls playsInline preload="metadata" aria-label={LABEL[side]} />}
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
                                    {error || (pending ? 'Đang kiểm tra video…' : file?.name ?? (currentVideos?.[index] ? 'Đang giữ video cũ' : 'Chưa chọn video'))}
                                </span>
                            </div>
                        </div>
                    );
                })}
            </div>
            {!currentVideos && !checking && !invalid && Boolean(left) !== Boolean(right) && (
                <p role="status">Còn thiếu video góc {left ? 'phải' : 'trái'}.</p>
            )}
            {(left || right) && (
                <AppButton variant="secondary" disabled={disabled || checking || invalid} onClick={swap}>
                    <ArrowsLeftRightIcon size={18} aria-hidden /> Đổi góc trái và phải
                </AppButton>
            )}
        </fieldset>
    );
}

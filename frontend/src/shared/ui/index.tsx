// [NOI:NHAN-01] Component chung bản TỐI THIỂU để phần của Dũng chạy được.
// Khi có bản của Nhân: sửa file này thành re-export, giữ nguyên tên và props là không phải sửa chỗ khác.
// Kiểu dáng theo frontend/DESIGN.md.
import {
    useId,
    useLayoutEffect,
    useRef,
    useState,
    useSyncExternalStore,
    type ButtonHTMLAttributes,
    type InputHTMLAttributes,
    type ReactNode,
} from 'react';
import { ArrowClockwiseIcon, InfoIcon, WarningCircleIcon, WifiSlashIcon, XIcon } from '@phosphor-icons/react';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'danger' | 'link';
    loading?: boolean;
};

export function AppButton(props: ButtonProps) {
    const { variant = 'primary', loading, disabled, children, type = 'button', className = '', ...rest } = props;
    return (
        <button {...rest} type={type} className={`btn btn-${variant} ${className}`} disabled={disabled || loading} aria-busy={loading}>
            {loading && <span className="spinner" aria-hidden />}
            {children}
        </button>
    );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string };

export function AppInput({ label, error, hint, ...rest }: InputProps) {
    const id = useId();
    const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
    return (
        <div className="field">
            <label htmlFor={id}>{label}</label>
            <input id={id} {...rest} aria-invalid={!!error} aria-describedby={describedBy || undefined} />
            {hint && (
                <p className="field-hint" id={`${id}-hint`}>
                    {hint}
                </p>
            )}
            {error && (
                <p className="field-error" id={`${id}-error`} aria-live="polite">
                    {error}
                </p>
            )}
        </div>
    );
}

/** Dấu hiệu sản phẩm: hai khung quay (trái, phải) ngăn bằng một trục. */
export function Brand() {
    return (
        <>
            <svg width="26" height="22" viewBox="0 0 26 22" aria-hidden="true" fill="currentColor">
                <rect width="11" height="22" rx="3" />
                <rect x="15" width="11" height="22" rx="3" opacity="0.55" />
            </svg>
            <span translate="no">AI Motion Learning</span>
        </>
    );
}

export function Avatar({ src, name, size = 40 }: { src?: string; name?: string; size?: number }) {
    const [failed, setFailed] = useState('');
    const style = { width: size, height: size };
    if (src && /^(https?:|blob:|data:)/.test(src) && failed !== src) {
        return <img className="avatar" style={style} width={size} height={size} src={src} alt={name ?? ''} onError={() => setFailed(src)} />;
    }
    // Tên tiếng Việt gọi bằng từ cuối ("Nguyễn Thị Hạnh" -> H)
    const given = name?.trim().split(/\s+/).pop();
    return (
        <span className="avatar avatar-text" style={{ ...style, fontSize: Math.round(size * 0.42) }} aria-hidden>
            {(given?.[0] ?? '?').toUpperCase()}
        </span>
    );
}

export function Loading({ label = 'Đang tải…' }: { label?: string }) {
    return (
        <div className="loading" role="status">
            <span className="spinner" aria-hidden /> {label}
        </div>
    );
}

export function ErrorBanner({ message, onRetry }: { message?: string; onRetry?: () => void }) {
    if (!message) return null;
    return (
        <div className="banner banner-error" role="alert">
            <WarningCircleIcon size={18} aria-hidden />
            <span className="banner-body">{message}</span>
            {onRetry && (
                <AppButton variant="link" onClick={onRetry}>
                    Thử lại
                </AppButton>
            )}
        </div>
    );
}

export function Notice({ children }: { children: ReactNode }) {
    return (
        <div className="banner banner-info" role="status">
            <InfoIcon size={18} aria-hidden />
            <span className="banner-body">{children}</span>
        </div>
    );
}

export function EmptyState({ message, action }: { message: string; action?: ReactNode }) {
    return (
        <div className="empty">
            <p>{message}</p>
            {action}
        </div>
    );
}

function subscribeOnline(onChange: () => void) {
    window.addEventListener('online', onChange);
    window.addEventListener('offline', onChange);
    return () => {
        window.removeEventListener('online', onChange);
        window.removeEventListener('offline', onChange);
    };
}

export function OfflineBanner() {
    const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine);
    return online ? null : (
        <div className="banner banner-warning" role="status">
            <WifiSlashIcon size={18} aria-hidden />
            <span className="banner-body">Không có kết nối Internet. Dữ liệu hiển thị có thể đã cũ.</span>
        </div>
    );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
    const ref = useRef<HTMLDialogElement>(null);
    useLayoutEffect(() => {
        const dialog = ref.current;
        if (dialog && !dialog.open) dialog.showModal?.();
        // close() khi còn trong DOM thì trình duyệt trả focus về nút đã mở hộp thoại
        return () => dialog?.close?.();
    }, []);
    return (
        <dialog
            ref={ref}
            className="modal"
            aria-label={title}
            onCancel={(e) => {
                e.preventDefault();
                onClose();
            }}
        >
            <header>
                <h2>{title}</h2>
                <AppButton variant="link" onClick={onClose} aria-label="Đóng">
                    <XIcon size={20} aria-hidden />
                </AppButton>
            </header>
            {children}
        </dialog>
    );
}

/** Chân danh sách: spinner lần đầu, lỗi, trạng thái rỗng, nút tải thêm. */
export function ListStatus(props: {
    loading: boolean;
    loadingMore: boolean;
    hasMore: boolean;
    error: string;
    count: number;
    emptyMessage: string;
    emptyAction?: ReactNode;
    onRetry: () => void;
    onLoadMore: () => void;
}) {
    return (
        <>
            <ErrorBanner message={props.error} onRetry={props.onRetry} />
            {props.loading && props.count === 0 && <Loading />}
            {!props.loading && !props.error && props.count === 0 && <EmptyState message={props.emptyMessage} action={props.emptyAction} />}
            {props.hasMore && (
                <div className="load-more">
                    <AppButton variant="secondary" loading={props.loadingMore} disabled={props.loading} onClick={props.onLoadMore}>
                        Tải thêm
                    </AppButton>
                </div>
            )}
        </>
    );
}

export function PageHeader({ title, description, onRefresh, refreshing, children }: {
    title: string;
    description?: string;
    onRefresh?: () => void;
    refreshing?: boolean;
    children?: ReactNode;
}) {
    return (
        <div className="page-header">
            <div>
                <h1>{title}</h1>
                {description && <p>{description}</p>}
            </div>
            <div className="row">
                {onRefresh && (
                    <AppButton variant="secondary" loading={refreshing} onClick={onRefresh}>
                        <ArrowClockwiseIcon size={18} aria-hidden />
                        Làm mới
                    </AppButton>
                )}
                {children}
            </div>
        </div>
    );
}

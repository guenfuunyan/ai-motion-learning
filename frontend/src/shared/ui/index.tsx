// [NOI:NHAN-01] Component chung bản TỐI THIỂU để phần của Dũng chạy được.
// Khi có bản của Nhân: sửa file này thành re-export, giữ nguyên tên và props là không phải sửa chỗ khác.
import {
    useEffect,
    useId,
    useRef,
    useState,
    useSyncExternalStore,
    type ButtonHTMLAttributes,
    type InputHTMLAttributes,
    type ReactNode,
} from 'react';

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

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string };

export function AppInput({ label, error, ...rest }: InputProps) {
    const id = useId();
    return (
        <div className="field">
            <label htmlFor={id}>{label}</label>
            <input id={id} {...rest} aria-invalid={!!error} />
            {error && <p className="field-error">{error}</p>}
        </div>
    );
}

export function Avatar({ src, name, size = 40 }: { src?: string; name?: string; size?: number }) {
    const [failed, setFailed] = useState('');
    const style = { width: size, height: size };
    if (src && /^(https?:|blob:|data:)/.test(src) && failed !== src) {
        return <img className="avatar" style={style} src={src} alt={name ?? ''} onError={() => setFailed(src)} />;
    }
    return (
        <span className="avatar avatar-text" style={style} aria-hidden>
            {(name?.trim()[0] ?? '?').toUpperCase()}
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
            <span>{message}</span>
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
            {children}
        </div>
    );
}

export function EmptyState({ message }: { message: string }) {
    return <p className="empty">{message}</p>;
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
            Không có kết nối Internet. Dữ liệu hiển thị có thể đã cũ.
        </div>
    );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const dialog = ref.current;
        if (dialog && !dialog.open) dialog.showModal?.();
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
                    ✕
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
    onRetry: () => void;
    onLoadMore: () => void;
}) {
    return (
        <>
            <ErrorBanner message={props.error} onRetry={props.onRetry} />
            {props.loading && props.count === 0 && <Loading />}
            {!props.loading && !props.error && props.count === 0 && <EmptyState message={props.emptyMessage} />}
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

export function PageHeader({ title, onRefresh, refreshing, children }: {
    title: string;
    onRefresh?: () => void;
    refreshing?: boolean;
    children?: ReactNode;
}) {
    return (
        <div className="page-header">
            <h1>{title}</h1>
            <div className="row">
                {children}
                {onRefresh && (
                    <AppButton variant="secondary" loading={refreshing} onClick={onRefresh}>
                        Làm mới
                    </AppButton>
                )}
            </div>
        </div>
    );
}

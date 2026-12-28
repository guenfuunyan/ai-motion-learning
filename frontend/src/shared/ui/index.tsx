// [NOI:NHAN-01] Component chung bản đầy đủ (UI dùng chung của Nhân).
// Giữ nguyên tên và props của các component trước đó để các module khác dùng ổn định.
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
    type TouchEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
    ArrowClockwiseIcon,
    ArrowDownIcon,
    CheckCircleIcon,
    InfoIcon,
    WarningCircleIcon,
    WifiSlashIcon,
    XIcon,
} from '@phosphor-icons/react';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'danger' | 'link';
    loading?: boolean;
};

export function AppButton(props: ButtonProps) {
    const { variant = 'primary', loading, disabled, children, type = 'button', className = '', ...rest } = props;
    return (
        <button {...rest} type={type} className={`btn btn-${variant} ${className}`.trim()} disabled={disabled || loading} aria-busy={loading}>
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

export type BadgeVariant = 'default' | 'hv' | 'gv' | 'success' | 'warning' | 'error';

export function Badge({ children, variant = 'default', className = '' }: {
    children: ReactNode;
    variant?: BadgeVariant;
    className?: string;
}) {
    const tone = variant === 'default' ? '' : `badge-${variant}`;
    return <span className={`badge ${tone} ${className}`.trim()}>{children}</span>;
}

export function Toggle({ label, description, checked, onChange, disabled, id: customId }: {
    label: string;
    description?: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
    id?: string;
}) {
    const autoId = useId();
    const id = customId ?? autoId;
    const descId = description ? `${id}-desc` : undefined;
    return (
        <div className="toggle-row">
            <div className="toggle-text">
                <label htmlFor={id} className="toggle-label">
                    {label}
                </label>
                {description && (
                    <small id={descId} className="toggle-desc">
                        {description}
                    </small>
                )}
            </div>
            <button
                id={id}
                type="button"
                role="switch"
                aria-checked={checked}
                aria-describedby={descId}
                disabled={disabled}
                className={`toggle ${checked ? 'is-on' : ''}`}
                onClick={() => onChange(!checked)}
            >
                <span className="toggle-thumb" aria-hidden />
            </button>
        </div>
    );
}

export function Loading({ label = 'Đang tải…' }: { label?: string }) {
    return (
        <div className="loading" role="status">
            <span className="spinner" aria-hidden /> {label}
        </div>
    );
}

export function Skeleton({ variant = 'card', count = 2, className = '' }: {
    variant?: 'card' | 'row' | 'text';
    count?: number;
    className?: string;
}) {
    const items = Array.from({ length: count }, (_, i) => i);
    if (variant === 'text') {
        return (
            <div className={`skeleton-stack ${className}`.trim()} aria-hidden="true">
                {items.map((i) => (
                    <span key={i} className="skeleton skeleton-line" />
                ))}
            </div>
        );
    }
    if (variant === 'row') {
        return (
            <ul className={`sheet ${className}`.trim()} aria-hidden="true">
                {items.map((i) => (
                    <li key={i} className="sheet-row skeleton-row">
                        <span className="skeleton skeleton-avatar" />
                        <span className="skeleton-row-lines">
                            <span className="skeleton skeleton-line skeleton-short" />
                            <span className="skeleton skeleton-line" />
                        </span>
                    </li>
                ))}
            </ul>
        );
    }
    return (
        <div className={`skeleton-cards ${className}`.trim()} aria-hidden="true">
            {items.map((i) => (
                <div key={i} className="card skeleton-card">
                    <div className="row">
                        <span className="skeleton skeleton-avatar" />
                        <span className="skeleton-row-lines">
                            <span className="skeleton skeleton-line skeleton-short" />
                            <span className="skeleton skeleton-line skeleton-xs" />
                        </span>
                    </div>
                    <span className="skeleton skeleton-line" />
                    <span className="skeleton skeleton-line skeleton-mid" />
                </div>
            ))}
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
    // Đưa ra body: hộp thoại mở từ menu "…" không bị ẩn theo khi menu đóng lại
    return createPortal(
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
        </dialog>,
        document.body,
    );
}

export function ConfirmDialog({
    title,
    message,
    confirmLabel = 'Xác nhận',
    cancelLabel = 'Hủy',
    danger = false,
    loading = false,
    error = '',
    onConfirm,
    onClose,
}: {
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    loading?: boolean;
    error?: string;
    onConfirm: () => void | Promise<void>;
    onClose: () => void;
}) {
    return (
        <Modal title={title} onClose={onClose}>
            <p className="confirm-message">{message}</p>
            <ErrorBanner message={error} />
            <div className="row end confirm-actions">
                <AppButton variant="secondary" disabled={loading} onClick={onClose}>
                    {cancelLabel}
                </AppButton>
                <AppButton variant={danger ? 'danger' : 'primary'} loading={loading} onClick={() => void onConfirm()}>
                    {confirmLabel}
                </AppButton>
            </div>
        </Modal>
    );
}

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
    id: string;
    message: string;
    variant: ToastVariant;
}

let toasts: ToastItem[] = [];
const toastListeners = new Set<() => void>();
let toastSeq = 0;

function publishToasts() {
    toastListeners.forEach((listener) => listener());
}

export function dismissToast(id: string) {
    const next = toasts.filter((t) => t.id !== id);
    if (next.length === toasts.length) return;
    toasts = next;
    publishToasts();
}

export function clearToasts() {
    if (toasts.length === 0) return;
    toasts = [];
    publishToasts();
}

export function showToast(message: string, variant: ToastVariant = 'info', durationMs = 4000): string {
    const id = `toast-${++toastSeq}`;
    toasts = [...toasts.slice(-3), { id, message, variant }];
    publishToasts();
    if (durationMs > 0 && typeof window !== 'undefined') {
        window.setTimeout(() => dismissToast(id), durationMs);
    }
    return id;
}

function subscribeToasts(listener: () => void) {
    toastListeners.add(listener);
    return () => {
        toastListeners.delete(listener);
    };
}

const getToastsSnapshot = () => toasts;

export function ToastViewport() {
    const items = useSyncExternalStore(subscribeToasts, getToastsSnapshot);
    if (items.length === 0) return null;
    return (
        <div className="toast-stack" aria-live="polite" aria-label="Thông báo nhanh">
            {items.map((item) => {
                const Icon =
                    item.variant === 'error'
                        ? WarningCircleIcon
                        : item.variant === 'success'
                          ? CheckCircleIcon
                          : item.variant === 'warning'
                            ? WarningCircleIcon
                            : InfoIcon;
                return (
                    <div key={item.id} className={`toast toast-${item.variant}`} role={item.variant === 'error' ? 'alert' : 'status'}>
                        <Icon size={18} aria-hidden />
                        <span className="toast-body">{item.message}</span>
                        <AppButton variant="link" aria-label="Đóng thông báo" onClick={() => dismissToast(item.id)}>
                            <XIcon size={16} aria-hidden />
                        </AppButton>
                    </div>
                );
            })}
        </div>
    );
}

const PTR_THRESHOLD = 60;
const PTR_MAX = 96;

export function PullToRefresh({ onRefresh, refreshing = false, children, className = '' }: {
    onRefresh: () => void | Promise<unknown>;
    refreshing?: boolean;
    children: ReactNode;
    className?: string;
}) {
    const startY = useRef<number | null>(null);
    const [pull, setPull] = useState(0);
    const [triggered, setTriggered] = useState(false);

    function canStartPull(target: EventTarget | null) {
        if (refreshing) return false;
        if (typeof window !== 'undefined' && window.scrollY > 0) return false;
        const container = target instanceof HTMLElement ? target.closest('[data-ptr-scroll]') : null;
        if (container && container.scrollTop > 0) return false;
        return true;
    }

    function onTouchStart(event: TouchEvent<HTMLDivElement>) {
        if (event.touches.length !== 1 || !canStartPull(event.target)) {
            startY.current = null;
            return;
        }
        startY.current = event.touches[0].clientY;
        setTriggered(false);
    }

    function onTouchMove(event: TouchEvent<HTMLDivElement>) {
        if (startY.current === null || event.touches.length !== 1) return;
        const delta = event.touches[0].clientY - startY.current;
        if (delta <= 0) {
            setPull(0);
            return;
        }
        setPull(Math.min(PTR_MAX, Math.round(delta * 0.55)));
    }

    function onTouchEnd() {
        if (startY.current === null) return;
        startY.current = null;
        if (pull >= PTR_THRESHOLD && !refreshing) {
            setTriggered(true);
            setPull(0);
            void Promise.resolve(onRefresh()).finally(() => setTriggered(false));
        } else {
            setPull(0);
        }
    }

    const active = pull > 8 || (triggered && refreshing);
    const ready = pull >= PTR_THRESHOLD;

    return (
        <div
            className={`ptr ${className}`.trim()}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            onTouchCancel={onTouchEnd}
        >
            {active && (
                <div className="ptr-status" role="status" aria-live="polite">
                    {triggered && refreshing ? (
                        <>
                            <span className="spinner" aria-hidden /> Đang làm mới…
                        </>
                    ) : ready ? (
                        <>
                            <ArrowClockwiseIcon size={16} aria-hidden /> Thả để làm mới
                        </>
                    ) : (
                        <>
                            <ArrowDownIcon size={16} aria-hidden /> Kéo để làm mới
                        </>
                    )}
                </div>
            )}
            {children}
        </div>
    );
}

export function LoadMoreFooter({ loading = false, loadingMore, hasMore, count, endMessage = 'Đã hiển thị tất cả.', onLoadMore }: {
    loading?: boolean;
    loadingMore: boolean;
    hasMore: boolean;
    count: number;
    endMessage?: string;
    onLoadMore: () => void;
}) {
    if (hasMore) {
        return (
            <div className="load-more">
                <AppButton variant="secondary" loading={loadingMore} disabled={loading} onClick={onLoadMore}>
                    Tải thêm
                </AppButton>
            </div>
        );
    }
    if (count > 0 && !loading && endMessage) {
        return <p className="load-more-end">{endMessage}</p>;
    }
    return null;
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
    endMessage?: string;
    onRetry: () => void;
    onLoadMore: () => void;
}) {
    return (
        <>
            <ErrorBanner message={props.error} onRetry={props.onRetry} />
            {props.loading && props.count === 0 && <Loading />}
            {!props.loading && !props.error && props.count === 0 && <EmptyState message={props.emptyMessage} action={props.emptyAction} />}
            <LoadMoreFooter
                loading={props.loading}
                loadingMore={props.loadingMore}
                hasMore={props.hasMore}
                count={props.count}
                endMessage={props.endMessage}
                onLoadMore={props.onLoadMore}
            />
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

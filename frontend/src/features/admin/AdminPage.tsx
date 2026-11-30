import { useCallback, useEffect, useState, type KeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowClockwiseIcon, LockSimpleIcon, LockSimpleOpenIcon, TrashIcon } from '@phosphor-icons/react';
import { errorMessage } from '../../shared/api/errors';
import type { PostSummary } from '../../shared/api/types';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { RoleBadge } from '../../shared/permissions/RoleBadge';
import { deletePost, listPosts } from '../../shared/posts/api';
import { useSession } from '../../shared/session/session';
import { AppButton, Avatar, EmptyState, ErrorBanner, ListStatus, Loading, PageHeader } from '../../shared/ui';
import { approveEnrollment, listCourses, listEnrollmentRequests, listStudents } from '../courses/api';
import { formatDateTime } from '../../shared/format/date';
import { listAccounts, listReports, setAccountStatus, type AdminAccount } from './api';
import { AdminActionModal } from './AdminActionModal';
import { AdminTable } from './AdminTable';
import './admin.css';

type Pending = { title: string; message: string; confirmLabel: string; danger?: boolean; run: () => Promise<void> };

/** Giữ thao tác đang chờ xác nhận và render AdminActionModal. */
function useConfirm() {
    const [pending, setPending] = useState<Pending | null>(null);
    const modal = pending && (
        <AdminActionModal {...pending} onConfirm={pending.run} onClose={() => setPending(null)} />
    );
    return { ask: setPending, modal };
}

function useAccounts() {
    const [accounts, setAccounts] = useState<AdminAccount[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const reload = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            setAccounts(await listAccounts());
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setLoading(false);
        }
    }, []);
    useEffect(() => void reload(), [reload]);
    return { accounts, loading, error, reload };
}

const short = (text: string) => (text.length > 80 ? `${text.slice(0, 80)}…` : text);

function AccountsTab() {
    const me = useSession()!.userId;
    const { accounts, loading, error, reload } = useAccounts();
    const [filter, setFilter] = useState('');
    const { ask, modal } = useConfirm();
    const needle = filter.trim().toLowerCase();
    const rows = accounts.filter((a) => `${a.username} ${a.phonenumber}`.toLowerCase().includes(needle));

    return (
        <>
            <div className="admin-toolbar">
                <input
                    type="search"
                    name="account-filter"
                    autoComplete="off"
                    aria-label="Lọc tài khoản"
                    placeholder="Tên, số điện thoại…"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                />
                <AppButton variant="secondary" loading={loading} onClick={reload}>
                    {!loading && <ArrowClockwiseIcon size={18} aria-hidden />}
                    Làm mới
                </AppButton>
            </div>
            <ErrorBanner message={error} onRetry={reload} />
            {loading && accounts.length === 0 && <Loading />}
            {!loading && !error && rows.length === 0 && (
                <EmptyState message={needle ? `Không có tài khoản nào khớp “${filter.trim()}”.` : 'Chưa có tài khoản.'} />
            )}
            {rows.length > 0 && <p className="admin-count">{rows.length} tài khoản</p>}
            <AdminTable
                label="Danh sách tài khoản"
                rows={rows}
                rowKey={(a) => a.id}
                columns={[
                    {
                        header: 'Tên',
                        render: (a) => (
                            <Link to={`/profile/${a.id}`} className="person">
                                <Avatar src={a.avatar} name={a.username || a.phonenumber} size={28} />
                                <strong>{a.username || '(chưa đặt tên)'}</strong>
                            </Link>
                        ),
                    },
                    { header: 'Số điện thoại', render: (a) => <span className="num">{a.phonenumber}</span> },
                    { header: 'Vai trò', render: (a) => <RoleBadge role={a.role} /> },
                    {
                        header: 'Trạng thái',
                        render: (a) =>
                            a.status === 'LOCKED' ? (
                                <span className="badge badge-error">Đã khóa</span>
                            ) : (
                                <span className="badge badge-success">Đang hoạt động</span>
                            ),
                    },
                ]}
                actions={(a) => {
                    const locked = a.status === 'LOCKED';
                    const name = a.username || a.phonenumber;
                    return (
                        <AppButton
                            variant={locked ? 'secondary' : 'danger'}
                            disabled={a.id === me}
                            title={a.id === me ? 'Không thể khóa tài khoản đang đăng nhập' : undefined}
                            onClick={() =>
                                ask({
                                    title: locked ? 'Mở khóa tài khoản' : 'Khóa tài khoản',
                                    message: locked
                                        ? `Mở khóa tài khoản ${name}?`
                                        : `Khóa tài khoản ${name}? Người này sẽ không dùng được app cho tới khi được mở khóa.`,
                                    confirmLabel: locked ? 'Mở khóa' : 'Khóa tài khoản',
                                    danger: !locked,
                                    run: async () => {
                                        await setAccountStatus(a.id, locked ? 'ACTIVE' : 'LOCKED');
                                        await reload();
                                    },
                                })
                            }
                        >
                            {locked ? <LockSimpleOpenIcon size={16} aria-hidden /> : <LockSimpleIcon size={16} aria-hidden />}
                            {locked ? 'Mở khóa' : 'Khóa'}
                        </AppButton>
                    );
                }}
            />
            {modal}
        </>
    );
}

function PostsTab() {
    const list = usePagedList({ key: 'admin-posts', fetchPage: (page) => listPosts(page), getId: (p: PostSummary) => p.id });
    const { ask, modal } = useConfirm();
    return (
        <>
            <p className="admin-note">
                Máy chủ chưa hỗ trợ khóa hoặc mở bài nên hiện chỉ xóa được. Danh sách không gồm bài của người có quan hệ chặn với bạn.
            </p>
            <AdminTable
                label="Danh sách bài viết"
                rows={list.items}
                rowKey={(p) => p.id}
                columns={[
                    { header: 'Người đăng', render: (p) => <Link to={`/profile/${p.author.id}`}>{p.author.name}</Link> },
                    { header: 'Nội dung', render: (p) => (p.described ? <span className="cell-text">{short(p.described)}</span> : <span className="muted">(không có)</span>) },
                    { header: 'Video', render: (p) => <span className="num">{p.videos.length}</span> },
                    {
                        header: 'Trạng thái',
                        render: (p) =>
                            p.canComment ? (
                                <span className="badge badge-success">Đang mở</span>
                            ) : (
                                <span className="badge badge-error">Đã khóa</span>
                            ),
                    },
                ]}
                actions={(p) => (
                    <>
                        <AppButton variant="secondary" disabled title="Máy chủ chưa hỗ trợ khóa hoặc mở bài">
                            {p.canComment ? 'Khóa' : 'Mở'}
                        </AppButton>
                        <AppButton
                            variant="danger"
                            onClick={() =>
                                ask({
                                    title: 'Xóa bài viết',
                                    message: `Bài viết của ${p.author.name} sẽ bị xóa vĩnh viễn.`,
                                    confirmLabel: 'Xóa bài',
                                    danger: true,
                                    run: async () => {
                                        await deletePost(p.id);
                                        list.setItems((items) => items.filter((x) => x.id !== p.id));
                                    },
                                })
                            }
                        >
                            <TrashIcon size={16} aria-hidden />
                            Xóa
                        </AppButton>
                    </>
                )}
            />
            <ListStatus {...list} count={list.items.length} emptyMessage="Chưa có bài viết." onRetry={list.refresh} onLoadMore={list.loadMore} />
            {modal}
        </>
    );
}

function ReportsTab() {
    const list = usePagedList({ key: 'admin-reports', fetchPage: listReports, getId: (r) => r.id });
    const { ask, modal } = useConfirm();
    return (
        <>
            <AdminTable
                label="Danh sách báo cáo"
                rows={list.items}
                rowKey={(r) => r.id}
                columns={[
                    { header: 'Người báo cáo', render: (r) => <Link to={`/profile/${r.reporter.id}`}>{r.reporter.username || '(không rõ)'}</Link> },
                    { header: 'Lý do', render: (r) => r.subject },
                    { header: 'Chi tiết', render: (r) => <span className="cell-text">{r.details}</span> },
                    { header: 'Bài bị báo cáo', render: (r) => short(r.post.content) || <code>{r.post.id}</code> },
                    { header: 'Thời gian', render: (r) => <span className="cell-date">{formatDateTime(r.created)}</span> },
                ]}
                actions={(r) => (
                    <AppButton
                        variant="danger"
                        onClick={() =>
                            ask({
                                title: 'Xóa bài bị báo cáo',
                                message: 'Bài viết này sẽ bị xóa vĩnh viễn, mọi báo cáo của bài cũng bị xóa.',
                                confirmLabel: 'Xóa bài',
                                danger: true,
                                run: async () => {
                                    await deletePost(r.post.id);
                                    await list.refresh();
                                    list.setItems((items) => items.filter((x) => x.post.id !== r.post.id));
                                },
                            })
                        }
                    >
                        <TrashIcon size={16} aria-hidden />
                        Xóa bài
                    </AppButton>
                )}
            />
            <ListStatus {...list} count={list.items.length} emptyMessage="Không có báo cáo nào cần xử lý." onRetry={list.refresh} onLoadMore={list.loadMore} />
            {modal}
        </>
    );
}

function CoursesTab() {
    const list = usePagedList({ key: 'admin-courses', fetchPage: listCourses, getId: (c) => c.teacherId });
    return (
        <>
            <p className="admin-note">Mỗi khóa học là một giảng viên. Chỉ hiện giảng viên đã có bài đăng.</p>
            <AdminTable
                label="Danh sách khóa học"
                rows={list.items}
                rowKey={(c) => c.teacherId}
                columns={[
                    { header: 'Giảng viên', render: (c) => <Link to={`/profile/${c.teacherId}`}>{c.teacherName}</Link> },
                    { header: 'Mô tả', render: (c) => <span className="cell-text">{short(c.description)}</span> },
                    { header: 'Mã khóa học', render: (c) => <code translate="no">{c.teacherId}</code> },
                ]}
            />
            <ListStatus {...list} count={list.items.length} emptyMessage="Chưa có khóa học." onRetry={list.refresh} onLoadMore={list.loadMore} />
        </>
    );
}

function EnrollmentList({ teacherId, mine }: { teacherId: string; mine: boolean }) {
    const target = mine ? undefined : teacherId;
    const requests = usePagedList({ key: `req:${teacherId}`, fetchPage: (p) => listEnrollmentRequests(p, target), getId: (r) => r.studentId });
    const students = usePagedList({ key: `stu:${teacherId}`, fetchPage: (p) => listStudents(p, target), getId: (s) => s.id });
    const { ask, modal } = useConfirm();

    const decide = (studentId: string, name: string, accept: boolean) =>
        ask({
            title: accept ? 'Duyệt yêu cầu' : 'Từ chối yêu cầu',
            message: `${accept ? 'Duyệt' : 'Từ chối'} yêu cầu đăng ký của ${name}?`,
            confirmLabel: accept ? 'Duyệt' : 'Từ chối',
            danger: !accept,
            run: async () => {
                await approveEnrollment(studentId, accept);
                requests.setItems([]);
                await Promise.all([requests.refresh(), students.refresh()]);
            },
        });

    return (
        <>
            <h3>Đang chờ duyệt</h3>
            <AdminTable
                label="Yêu cầu đang chờ duyệt"
                rows={requests.items}
                rowKey={(r) => r.studentId}
                columns={[
                    { header: 'Học viên', render: (r) => <Link to={`/profile/${r.studentId}`}>{r.name}</Link> },
                    { header: 'Gửi lúc', render: (r) => <span className="cell-date">{formatDateTime(r.created)}</span> },
                ]}
                actions={(r) => (
                    <>
                        <AppButton disabled={!mine} onClick={() => decide(r.studentId, r.name, true)}>
                            Duyệt
                        </AppButton>
                        <AppButton variant="secondary" disabled={!mine} onClick={() => decide(r.studentId, r.name, false)}>
                            Từ chối
                        </AppButton>
                    </>
                )}
            />
            <ListStatus {...requests} count={requests.items.length} emptyMessage="Không có yêu cầu đang chờ." onRetry={requests.refresh} onLoadMore={requests.loadMore} />
            <h3>Đã tham gia</h3>
            <AdminTable
                label="Học viên đã tham gia"
                rows={students.items}
                rowKey={(s) => s.id}
                columns={[{ header: 'Học viên', render: (s) => <Link to={`/profile/${s.id}`}>{s.name || s.id}</Link> }]}
            />
            <ListStatus {...students} count={students.items.length} emptyMessage="Chưa có học viên." onRetry={students.refresh} onLoadMore={students.loadMore} />
            {modal}
        </>
    );
}

function EnrollmentsTab() {
    const me = useSession()!.userId;
    const { accounts, error, reload } = useAccounts();
    const [teacherId, setTeacherId] = useState(me);
    return (
        <>
            <div className="field admin-teacher">
                <label htmlFor="admin-teacher">Giảng viên</label>
                <select id="admin-teacher" name="teacher" value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
                    <option value={me}>Tôi</option>
                    {accounts
                        .filter((a) => a.role === 'GV' && a.id !== me)
                        .map((a) => (
                            <option key={a.id} value={a.id}>
                                {a.username || a.phonenumber}
                            </option>
                        ))}
                </select>
            </div>
            <ErrorBanner message={error} onRetry={reload} />
            {teacherId !== me && <p className="admin-note">Máy chủ chỉ cho giảng viên duyệt yêu cầu của chính mình.</p>}
            <EnrollmentList key={teacherId} teacherId={teacherId} mine={teacherId === me} />
        </>
    );
}

const TABS = {
    accounts: { label: 'Tài khoản', Component: AccountsTab },
    posts: { label: 'Bài viết', Component: PostsTab },
    reports: { label: 'Báo cáo', Component: ReportsTab },
    courses: { label: 'Khóa học', Component: CoursesTab },
    enrollments: { label: 'Đăng ký khóa', Component: EnrollmentsTab },
};
type TabKey = keyof typeof TABS;
const TAB_KEYS = Object.keys(TABS) as TabKey[];

export function AdminPage() {
    // Tab nằm trên URL (?tab=reports) để gửi link và quay lại đúng chỗ
    const [params, setParams] = useSearchParams();
    const requested = params.get('tab');
    const tab = TAB_KEYS.find((key) => key === requested) ?? 'accounts';
    const select = (key: TabKey) => setParams(key === 'accounts' ? {} : { tab: key }, { replace: true });
    const { Component } = TABS[tab];

    // Màn hẹp: hàng tab cuộn ngang, mở bằng link thì tab đang chọn vẫn phải thấy
    useEffect(() => {
        document.getElementById(`admin-tab-${tab}`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }, [tab]);

    function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        const at = TAB_KEYS.indexOf(tab);
        const next = {
            ArrowRight: (at + 1) % TAB_KEYS.length,
            ArrowLeft: (at + TAB_KEYS.length - 1) % TAB_KEYS.length,
            Home: 0,
            End: TAB_KEYS.length - 1,
        }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        select(TAB_KEYS[next]);
        event.currentTarget.querySelectorAll('button')[next]?.focus();
    }

    return (
        <section>
            <PageHeader title="Quản trị" />
            <div className="tabs" role="tablist" aria-label="Mục quản trị" onKeyDown={onKeyDown}>
                {TAB_KEYS.map((key) => (
                    <button
                        key={key}
                        id={`admin-tab-${key}`}
                        type="button"
                        role="tab"
                        aria-selected={tab === key}
                        aria-controls="admin-panel"
                        tabIndex={tab === key ? 0 : -1}
                        onClick={() => select(key)}
                    >
                        {TABS[key].label}
                    </button>
                ))}
            </div>
            <div id="admin-panel" role="tabpanel" aria-labelledby={`admin-tab-${tab}`}>
                <Component />
            </div>
        </section>
    );
}

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '../../shared/api/errors';
import type { PostSummary } from '../../shared/api/types';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { RoleBadge } from '../../shared/permissions/RoleBadge';
import { deletePost, listPosts } from '../../shared/posts/api';
import { useSession } from '../../shared/session/session';
import { AppButton, EmptyState, ErrorBanner, ListStatus, Loading, PageHeader } from '../../shared/ui';
import { approveEnrollment, listCourses, listEnrollmentRequests, listStudents } from '../courses/api';
import { listAccounts, listReports, setAccountStatus, type AdminAccount } from './api';
import { AdminActionModal } from './AdminActionModal';
import { AdminTable } from './AdminTable';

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
            <div className="row between">
                <input aria-label="Lọc tài khoản" placeholder="Lọc theo tên / SĐT" value={filter} onChange={(e) => setFilter(e.target.value)} />
                <AppButton variant="secondary" loading={loading} onClick={reload}>
                    Làm mới
                </AppButton>
            </div>
            <ErrorBanner message={error} onRetry={reload} />
            {loading && accounts.length === 0 && <Loading />}
            {!loading && !error && rows.length === 0 && <EmptyState message="Không có tài khoản." />}
            <AdminTable
                rows={rows}
                rowKey={(a) => a.id}
                columns={[
                    { header: 'Tên', render: (a) => <Link to={`/profile/${a.id}`}>{a.username || '(chưa đặt tên)'}</Link> },
                    { header: 'SĐT', render: (a) => a.phonenumber },
                    { header: 'Vai trò', render: (a) => <RoleBadge role={a.role} /> },
                    {
                        header: 'Trạng thái',
                        render: (a) => (
                            <span className={`badge badge-${a.status === 'LOCKED' ? 'error' : 'success'}`}>{a.status}</span>
                        ),
                    },
                ]}
                actions={(a) => {
                    const locked = a.status === 'LOCKED';
                    return (
                        <AppButton
                            variant={locked ? 'secondary' : 'danger'}
                            disabled={a.id === me}
                            onClick={() =>
                                ask({
                                    title: locked ? 'Mở khóa tài khoản' : 'Khóa tài khoản',
                                    message: `${locked ? 'Mở khóa' : 'Khóa'} tài khoản ${a.username || a.phonenumber}?`,
                                    confirmLabel: locked ? 'Mở khóa' : 'Khóa',
                                    danger: !locked,
                                    run: async () => {
                                        await setAccountStatus(a.id, locked ? 'ACTIVE' : 'LOCKED');
                                        await reload();
                                    },
                                })
                            }
                        >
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
            <p className="muted">
                Backend chưa có API khóa/mở bài nên chỉ xóa được. Danh sách không gồm bài của người có quan hệ chặn với bạn.
            </p>
            <AdminTable
                rows={list.items}
                rowKey={(p) => p.id}
                columns={[
                    { header: 'Người đăng', render: (p) => <Link to={`/profile/${p.author.id}`}>{p.author.name}</Link> },
                    { header: 'Nội dung', render: (p) => short(p.described) || '(không có)' },
                    { header: 'Video', render: (p) => p.videos.length },
                    { header: 'Trạng thái', render: (p) => (p.canComment ? 'Đang mở' : 'Đã khóa') },
                ]}
                actions={(p) => (
                    <>
                        <AppButton variant="secondary" disabled title="Backend chưa có API khóa/mở bài">
                            {p.canComment ? 'Khóa' : 'Mở'}
                        </AppButton>
                        <AppButton
                            variant="danger"
                            onClick={() =>
                                ask({
                                    title: 'Xóa bài viết',
                                    message: `Xóa vĩnh viễn bài của ${p.author.name}?`,
                                    confirmLabel: 'Xóa',
                                    danger: true,
                                    run: async () => {
                                        await deletePost(p.id);
                                        list.setItems((items) => items.filter((x) => x.id !== p.id));
                                    },
                                })
                            }
                        >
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
                rows={list.items}
                rowKey={(r) => r.id}
                columns={[
                    { header: 'Người báo cáo', render: (r) => <Link to={`/profile/${r.reporter.id}`}>{r.reporter.username || '—'}</Link> },
                    { header: 'Lý do', render: (r) => r.subject },
                    { header: 'Chi tiết', render: (r) => r.details },
                    { header: 'Bài bị báo cáo', render: (r) => short(r.post.content) || r.post.id },
                    { header: 'Thời gian', render: (r) => new Date(r.created).toLocaleString('vi-VN') },
                ]}
                actions={(r) => (
                    <AppButton
                        variant="danger"
                        onClick={() =>
                            ask({
                                title: 'Xóa bài bị báo cáo',
                                message: 'Xóa vĩnh viễn bài viết này? Mọi báo cáo của bài cũng bị xóa.',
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
                        Xóa bài
                    </AppButton>
                )}
            />
            <ListStatus {...list} count={list.items.length} emptyMessage="Không có báo cáo." onRetry={list.refresh} onLoadMore={list.loadMore} />
            {modal}
        </>
    );
}

function CoursesTab() {
    const list = usePagedList({ key: 'admin-courses', fetchPage: listCourses, getId: (c) => c.teacherId });
    return (
        <>
            <p className="muted">Mỗi khóa học là một giảng viên. Chỉ hiện giảng viên đã có bài đăng.</p>
            <AdminTable
                rows={list.items}
                rowKey={(c) => c.teacherId}
                columns={[
                    { header: 'Giảng viên', render: (c) => <Link to={`/profile/${c.teacherId}`}>{c.teacherName}</Link> },
                    { header: 'Mô tả', render: (c) => short(c.description) },
                    { header: 'Course ID', render: (c) => <code>{c.teacherId}</code> },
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
            message: `${accept ? 'Duyệt' : 'Từ chối'} yêu cầu của ${name}?`,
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
                rows={requests.items}
                rowKey={(r) => r.studentId}
                columns={[
                    { header: 'Học viên', render: (r) => <Link to={`/profile/${r.studentId}`}>{r.name}</Link> },
                    { header: 'Gửi lúc', render: (r) => (r.created ? new Date(r.created).toLocaleString('vi-VN') : '') },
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
            <ListStatus {...requests} count={requests.items.length} emptyMessage="Không có yêu cầu." onRetry={requests.refresh} onLoadMore={requests.loadMore} />
            <h3>Đã tham gia</h3>
            <AdminTable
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
            <div className="field">
                <label htmlFor="admin-teacher">Giảng viên</label>
                <select id="admin-teacher" value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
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
            {teacherId !== me && <p className="muted">Backend chỉ cho giảng viên duyệt yêu cầu của chính mình.</p>}
            <EnrollmentList key={teacherId} teacherId={teacherId} mine={teacherId === me} />
        </>
    );
}

const TABS = {
    accounts: { label: 'Tài khoản', Component: AccountsTab },
    posts: { label: 'Bài viết', Component: PostsTab },
    reports: { label: 'Báo cáo', Component: ReportsTab },
    courses: { label: 'Khóa học', Component: CoursesTab },
    enrollments: { label: 'Enrollment', Component: EnrollmentsTab },
};

export function AdminPage() {
    const [tab, setTab] = useState<keyof typeof TABS>('accounts');
    const { Component } = TABS[tab];
    return (
        <section>
            <PageHeader title="Quản trị" />
            <div className="tabs" role="tablist">
                {Object.entries(TABS).map(([key, { label }]) => (
                    <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key as keyof typeof TABS)}>
                        {label}
                    </button>
                ))}
            </div>
            <Component />
        </section>
    );
}

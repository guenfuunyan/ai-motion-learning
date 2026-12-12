import { useState } from 'react';
import { Link } from 'react-router-dom';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { useSession } from '../../shared/session/session';
import { ListStatus, PageHeader, PullToRefresh } from '../../shared/ui';
import { listCourses, listCoursesOfStudent, listEnrollmentRequests, listStudents } from './api';
import { CourseCard } from './CourseCard';
import { EnrollmentRequestCard } from './EnrollmentRequestCard';
import { StudentList } from './StudentList';
import './courses.css';

export function CoursesPage() {
    const { userId, role } = useSession()!;
    const list = usePagedList({
        key: userId,
        cacheKey: `courses:all:${userId}`,
        fetchPage: listCourses,
        getId: (c) => c.teacherId,
    });
    return (
        <section>
            <PageHeader title="Khóa học" description="Mỗi khóa học là một giảng viên." onRefresh={list.refresh} refreshing={list.loading} />
            <PullToRefresh onRefresh={list.refresh} refreshing={list.loading}>
                <ul className="sheet">
                    {list.items.map((course) => (
                        // key gồm status để nút cập nhật khi server đổi trạng thái
                        <CourseCard key={`${course.teacherId}:${course.status}`} course={course} />
                    ))}
                </ul>
                <ListStatus
                    {...list}
                    count={list.items.length}
                    emptyMessage="Chưa có khóa học. Khóa xuất hiện khi giảng viên đăng bài đầu tiên."
                    emptyAction={role === 'GV' ? <Link to="/exercises">Tạo bài tập đầu tiên</Link> : undefined}
                    onRetry={list.refresh}
                    onLoadMore={list.loadMore}
                />
            </PullToRefresh>
        </section>
    );
}

export function MyCoursesPage() {
    const { userId } = useSession()!;
    const list = usePagedList({
        key: userId,
        cacheKey: `courses:${userId}`,
        fetchPage: (page) => listCoursesOfStudent(userId, page),
        getId: (u) => u.id,
    });
    return (
        <section>
            <PageHeader title="Khóa học của tôi" onRefresh={list.refresh} refreshing={list.loading} />
            <StudentList students={list.items} />
            <ListStatus
                {...list}
                count={list.items.length}
                emptyMessage="Bạn chưa tham gia khóa học nào."
                emptyAction={<Link to="/courses">Chọn giảng viên để đăng ký</Link>}
                onRetry={list.refresh}
                onLoadMore={list.loadMore}
            />
        </section>
    );
}

export function StudentsPage() {
    const { userId } = useSession()!;
    const list = usePagedList({ key: userId, fetchPage: (page) => listStudents(page), getId: (u) => u.id });
    return (
        <section>
            <PageHeader title="Học viên của tôi" onRefresh={list.refresh} refreshing={list.loading} />
            <StudentList students={list.items} />
            <ListStatus
                {...list}
                count={list.items.length}
                emptyMessage="Chưa có học viên. Học viên xuất hiện sau khi bạn duyệt yêu cầu đăng ký."
                emptyAction={<Link to="/requests">Xem yêu cầu đăng ký</Link>}
                onRetry={list.refresh}
                onLoadMore={list.loadMore}
            />
        </section>
    );
}

export function EnrollmentRequestsPage() {
    const { userId } = useSession()!;
    const [handled, setHandled] = useState(false);
    const list = usePagedList({
        key: userId,
        fetchPage: (page) => listEnrollmentRequests(page),
        getId: (r) => r.studentId,
    });
    const reload = () => {
        setHandled(false);
        list.setItems([]);
        void list.refresh();
    };
    return (
        <section>
            <PageHeader title="Yêu cầu đăng ký" onRefresh={reload} refreshing={list.loading} />
            <ul className="sheet">
                {list.items.map((request) => (
                    <EnrollmentRequestCard key={request.studentId} request={request} onHandled={() => setHandled(true)} />
                ))}
            </ul>
            <ListStatus
                {...list}
                count={list.items.length}
                emptyMessage="Không có yêu cầu nào đang chờ."
                onRetry={list.refresh}
                // Đã duyệt/từ chối thì danh sách trên server ngắn lại; tải trang kế sẽ sót nên tải lại từ đầu.
                onLoadMore={handled ? reload : list.loadMore}
            />
        </section>
    );
}

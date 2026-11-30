import { useState } from 'react';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { useSession } from '../../shared/session/session';
import { ListStatus, PageHeader } from '../../shared/ui';
import { listCourses, listCoursesOfStudent, listEnrollmentRequests, listStudents } from './api';
import { CourseCard } from './CourseCard';
import { EnrollmentRequestCard } from './EnrollmentRequestCard';
import { StudentList } from './StudentList';

export function CoursesPage() {
    const { userId } = useSession()!;
    const list = usePagedList({
        key: userId,
        cacheKey: `courses:all:${userId}`,
        fetchPage: listCourses,
        getId: (c) => c.teacherId,
    });
    return (
        <section>
            <PageHeader title="Khóa học" onRefresh={list.refresh} refreshing={list.loading} />
            <div className="grid">
                {list.items.map((course) => (
                    // key gồm status để nút cập nhật khi server đổi trạng thái
                    <CourseCard key={`${course.teacherId}:${course.status}`} course={course} />
                ))}
            </div>
            <ListStatus {...list} count={list.items.length} emptyMessage="Chưa có khóa học." onRetry={list.refresh} onLoadMore={list.loadMore} />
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
            <ListStatus {...list} count={list.items.length} emptyMessage="Bạn chưa tham gia khóa học nào." onRetry={list.refresh} onLoadMore={list.loadMore} />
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
            <ListStatus {...list} count={list.items.length} emptyMessage="Chưa có học viên." onRetry={list.refresh} onLoadMore={list.loadMore} />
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
            <div className="list">
                {list.items.map((request) => (
                    <EnrollmentRequestCard key={request.studentId} request={request} onHandled={() => setHandled(true)} />
                ))}
            </div>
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

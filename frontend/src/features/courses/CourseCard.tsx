import { Link } from 'react-router-dom';
import { Avatar } from '../../shared/ui';
import type { Course } from './api';
import { RequestCourseButton } from './RequestCourseButton';

export function CourseCard({ course }: { course: Course }) {
    return (
        <article className="card course-card">
            {/^https?:/.test(course.thumb) && <img className="course-thumb" src={course.thumb} alt="" loading="lazy" />}
            <Link to={`/profile/${course.teacherId}`} className="row person">
                <Avatar src={course.avatar} name={course.teacherName} />
                <strong>{course.teacherName}</strong>
            </Link>
            {course.description && <p className="clamp">{course.description}</p>}
            <RequestCourseButton teacherId={course.teacherId} status={course.status} />
        </article>
    );
}

import { Link } from 'react-router-dom';
import { VideoCameraIcon } from '@phosphor-icons/react';
import { Avatar } from '../../shared/ui';
import type { Course } from './api';
import { RequestCourseButton } from './RequestCourseButton';
import './courses.css';

// Cắt ảnh bìa hỏng thì backend trả địa chỉ video (…/stream, không có ?is_thumb=true)
const isImage = (url: string) => /^https?:/.test(url) && !url.endsWith('/stream');

/** Khung hai góc thu nhỏ; chỉ có một ảnh thì dùng cả khung. */
function CourseThumb({ thumbs }: { thumbs: Course['thumbs'] }) {
    const shown = [
        { url: thumbs.left, label: 'Góc trái' },
        { url: thumbs.right, label: 'Góc phải' },
    ].filter((t) => isImage(t.url));

    return (
        <div className={`stage stage-thumb ${shown.length > 1 ? 'stage-two' : ''}`}>
            {shown.map((t) => (
                <div className="stage-half" key={t.label}>
                    <img src={t.url} alt={t.label} width={60} height={90} loading="lazy" />
                </div>
            ))}
            {shown.length === 0 && (
                <div className="stage-half stage-empty">
                    <VideoCameraIcon size={24} aria-hidden />
                    <span className="sr-only">Chưa có ảnh bìa</span>
                </div>
            )}
        </div>
    );
}

/** Một dòng trong danh sách khóa; đặt bên trong <ul className="sheet">. */
export function CourseCard({ course }: { course: Course }) {
    return (
        <li className="sheet-row course-row">
            <CourseThumb thumbs={course.thumbs ?? { left: course.thumb, right: '' }} />
            <div className="course-info">
                <Link to={`/profile/${course.teacherId}`} className="person">
                    <Avatar src={course.avatar} name={course.teacherName} size={32} />
                    <strong>{course.teacherName}</strong>
                </Link>
                {course.description && <p className="course-desc">{course.description}</p>}
            </div>
            <div className="course-action">
                <RequestCourseButton teacherId={course.teacherId} status={course.status} />
            </div>
        </li>
    );
}

import { Link } from 'react-router-dom';
import { integration } from '../../integration/registry';
import type { UserBrief } from '../../shared/api/types';
import { Avatar } from '../../shared/ui';

/** Danh sách người (học viên của GV, hoặc giảng viên mà HV theo học). */
export function StudentList({ students }: { students: UserBrief[] }) {
    const ChatButton = integration.ChatButton;
    return (
        <ul className="sheet">
            {students.map((student) => (
                <li key={student.id} className="sheet-row">
                    <Link to={`/profile/${student.id}`} className="person">
                        <Avatar src={student.avatar} name={student.name} />
                        <strong>{student.name || 'Người dùng'}</strong>
                    </Link>
                    {ChatButton && <ChatButton userId={student.id} userName={student.name} />}
                </li>
            ))}
        </ul>
    );
}

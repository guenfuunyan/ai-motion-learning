import { useNavigate } from 'react-router-dom';
import { ChatCircleDotsIcon } from '@phosphor-icons/react';
import { useSession } from '../../shared/session/session';
import { AppButton } from '../../shared/ui';

export function ChatButton({ userId, userName }: { userId: string; userName: string }) {
    const navigate = useNavigate();
    const me = useSession()?.userId;
    if (!userId || userId === me) return null;

    const params = new URLSearchParams({ partner: userId });
    if (userName) params.set('name', userName);

    return (
        <AppButton variant="secondary" onClick={() => navigate(`/chat?${params.toString()}`)}>
            <ChatCircleDotsIcon size={18} aria-hidden />
            Nhắn tin
        </AppButton>
    );
}

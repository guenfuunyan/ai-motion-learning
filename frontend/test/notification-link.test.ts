import { describe, expect, it } from 'vitest';
import { notificationLink, type NotificationItem } from '../src/features/notifications';

const item = (type: string, objectId = 'p1') => ({ type, objectId, actorId: 'u1' }) as unknown as NotificationItem;

describe('notificationLink', () => {
    it.each(['like', 'comment', 'new_post', 'post_graded', 'post_grading_failed'])('%s mở bài viết', (type) => {
        expect(notificationLink(item(type))).toBe('/posts/p1');
    });

    it('tin nhắn mở cuộc chat với người gửi', () => {
        expect(notificationLink(item('message'))).toBe('/chat?partner=u1');
    });
});

import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { PostCard } from '../src/features/newsfeed/PostCard';
import type { PostSummary } from '../src/shared/api/types';

afterEach(cleanup);

const post: PostSummary = {
    id: 'p1',
    described: '#khoahoc_b0959963 #baitap_58613a04 Quay hai góc',
    videos: [],
    author: { id: 'u1', name: 'GV Demo', avatar: '', role: 'GV' },
    likeCount: 0,
    commentCount: 0,
    isLiked: false,
    isBlocked: false,
    canComment: true,
    canEdit: false,
    banned: false,
    exerciseId: '',
    created: '2026-12-20T10:00:00.000Z',
};

describe('hashtag tự động trong bài viết', () => {
    it('mỗi hashtag là liên kết sang trang tìm kiếm, phần chữ còn lại giữ nguyên', () => {
        render(<MemoryRouter><PostCard post={post} actions={null} /></MemoryRouter>);

        expect(screen.getByRole('link', { name: '#khoahoc_b0959963' }).getAttribute('href')).toBe('/search?q=%23khoahoc_b0959963');
        expect(screen.getByRole('link', { name: '#baitap_58613a04' }).getAttribute('href')).toBe('/search?q=%23baitap_58613a04');
        expect(document.querySelector('.described')?.textContent).toBe(post.described);
    });
});

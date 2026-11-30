import { PAGE_SIZE } from '../../config';
import { apiRequest, orIfNoData } from '../../shared/api/http';
import type { PostSummary, UserBrief } from '../../shared/api/types';
import { toPostSummary, type RawPost } from '../../shared/posts/normalize';

export interface SearchQuery {
    keyword: string;
    categoryId?: string;
    durationMin?: string;
    durationMax?: string;
    userId?: string;
}

export interface SearchResult {
    items: PostSummary[];
    users: UserBrief[];
    hasMore: boolean;
}

export interface SavedSearch {
    id: string;
    keyword: string;
    created: string;
}

export async function search(query: SearchQuery, page: number): Promise<SearchResult> {
    type Raw = { posts: RawPost[]; users: { id: string; username: string; avatar: string; role: UserBrief['role'] }[] };
    const data = await orIfNoData(
        apiRequest<Raw>('search', {
            body: {
                keyword: query.keyword,
                category_id: query.categoryId || undefined,
                duration_min: query.durationMin || undefined,
                duration_max: query.durationMax || undefined,
                user_id: query.userId || undefined,
                index: String(page),
                count: String(PAGE_SIZE),
            },
        }),
        { posts: [], users: [] },
    );
    return {
        items: data.posts.map(toPostSummary),
        users: data.users.map((u) => ({ id: u.id, name: u.username, avatar: u.avatar, role: u.role })),
        hasMore: data.posts.length >= PAGE_SIZE,
    };
}

export function getSavedSearches(): Promise<SavedSearch[]> {
    return orIfNoData(apiRequest<SavedSearch[]>('get_saved_search', { body: { index: '0', count: '50' } }), []);
}

export async function deleteSavedSearch(searchId: string): Promise<void> {
    await apiRequest('del_saved_search', { body: { search_id: searchId, all: '0' } });
}

export async function deleteAllSavedSearches(): Promise<void> {
    await orIfNoData(apiRequest('del_saved_search', { body: { all: '1' } }), null);
}

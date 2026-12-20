import { PAGE_SIZE } from '../../config';
import { apiRequest, orIfNoData } from '../../shared/api/http';
import type { PostSummary, UserBrief } from '../../shared/api/types';
import { toPostSummary, type RawPost } from '../../shared/posts/normalize';
import { getSession } from '../../shared/session/session';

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

// Mỗi lần gọi `search` server ghi thêm một dòng lịch sử. Effect chạy hai lần (React StrictMode ở bản dev) hay bấm
// "Làm mới" khi đang tải sẽ gửi hai request y hệt -> gộp các request giống hệt đang bay thành một.
const inFlight = new Map<string, Promise<unknown>>();
function once<T>(key: string, send: () => Promise<T>): Promise<T> {
    const running = inFlight.get(key) as Promise<T> | undefined;
    if (running) return running;
    const request = send();
    inFlight.set(key, request);
    const clear = () => void inFlight.delete(key);
    request.then(clear, clear);
    return request;
}

export function search(query: SearchQuery, page: number): Promise<SearchResult> {
    return once(JSON.stringify(['search', getSession()?.token, query, page]), () => sendSearch(query, page));
}

async function sendSearch(query: SearchQuery, page: number): Promise<SearchResult> {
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
    return once(JSON.stringify(['saved', getSession()?.token]), () =>
        orIfNoData(apiRequest<SavedSearch[]>('get_saved_search', { body: { index: '0', count: '50' } }), []),
    );
}

export async function deleteSavedSearch(searchId: string): Promise<void> {
    await apiRequest('del_saved_search', { body: { search_id: searchId, all: '0' } });
}

export async function deleteAllSavedSearches(): Promise<void> {
    await orIfNoData(apiRequest('del_saved_search', { body: { all: '1' } }), null);
}

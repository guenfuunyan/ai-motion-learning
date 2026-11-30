import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { errorMessage } from '../../shared/api/errors';
import type { PostSummary, UserBrief } from '../../shared/api/types';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { RoleBadge } from '../../shared/permissions/RoleBadge';
import { AppButton, Avatar, ErrorBanner, ListStatus, PageHeader } from '../../shared/ui';
import { PostItem } from '../interactions/PostItem';
import { deleteAllSavedSearches, deleteSavedSearch, getSavedSearches, search, type SavedSearch, type SearchQuery } from './api';
import { SearchBar } from './SearchBar';

function SearchResults({ query }: { query: SearchQuery }) {
    const [users, setUsers] = useState<UserBrief[]>([]);
    const list = usePagedList({
        key: JSON.stringify(query),
        getId: (p: PostSummary) => p.id,
        fetchPage: async (page) => {
            const result = await search(query, page);
            if (page === 0) setUsers(result.users);
            return result;
        },
    });
    return (
        <>
            <div className="row end">
                <AppButton variant="secondary" loading={list.loading} onClick={list.refresh}>
                    Làm mới
                </AppButton>
            </div>
            {users.length > 0 && (
                <div className="card">
                    <h2>Người dùng</h2>
                    {users.map((u) => (
                        <Link key={u.id} to={`/profile/${u.id}`} className="row person">
                            <Avatar src={u.avatar} name={u.name} />
                            <strong>{u.name}</strong>
                            <RoleBadge role={u.role} />
                        </Link>
                    ))}
                </div>
            )}
            <div className="list">
                {list.items.map((post) => (
                    <PostItem key={post.id} post={post} />
                ))}
            </div>
            <ListStatus
                {...list}
                count={list.items.length + users.length}
                emptyMessage="Không tìm thấy kết quả."
                onRetry={list.refresh}
                onLoadMore={list.loadMore}
            />
        </>
    );
}

function SearchHistory({ onPick }: { onPick: (keyword: string) => void }) {
    const [history, setHistory] = useState<SavedSearch[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const run = useCallback(async (task?: () => Promise<unknown>) => {
        setBusy(true);
        setError('');
        try {
            await task?.();
            setHistory(await getSavedSearches());
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setBusy(false);
        }
    }, []);
    useEffect(() => void run(), [run]);

    // Server lưu một dòng cho mỗi lần gọi search (kể cả tải thêm) nên gộp theo từ khóa.
    const groups = new Map<string, string[]>();
    for (const h of history) groups.set(h.keyword, [...(groups.get(h.keyword) ?? []), h.id]);

    if (groups.size === 0 && !error) return null;
    return (
        <div className="card">
            <div className="row between">
                <h2>Tìm kiếm gần đây</h2>
                <AppButton variant="link" disabled={busy || groups.size === 0} onClick={() => run(deleteAllSavedSearches)}>
                    Xóa tất cả
                </AppButton>
            </div>
            <ErrorBanner message={error} onRetry={() => run()} />
            <ul className="list">
                {[...groups].map(([keyword, ids]) => (
                    <li key={keyword} className="row between">
                        <AppButton variant="link" onClick={() => onPick(keyword)}>
                            {keyword}
                        </AppButton>
                        <AppButton
                            variant="link"
                            aria-label={`Xóa "${keyword}"`}
                            disabled={busy}
                            onClick={() =>
                                run(async () => {
                                    for (const id of ids) await deleteSavedSearch(id);
                                })
                            }
                        >
                            ✕
                        </AppButton>
                    </li>
                ))}
            </ul>
        </div>
    );
}

export function SearchPage() {
    const [params, setParams] = useSearchParams();
    const query: SearchQuery = {
        keyword: params.get('q') ?? '',
        categoryId: params.get('category') ?? '',
        durationMin: params.get('min') ?? '',
        durationMax: params.get('max') ?? '',
    };

    function go(next: SearchQuery) {
        const entries = { q: next.keyword, category: next.categoryId, min: next.durationMin, max: next.durationMax };
        setParams(Object.fromEntries(Object.entries(entries).filter(([, v]) => v)) as Record<string, string>);
    }

    return (
        <section>
            <PageHeader title="Tìm kiếm" />
            <SearchBar key={params.toString()} initial={query} onSearch={go} />
            {query.keyword ? <SearchResults query={query} /> : <SearchHistory onPick={(keyword) => go({ keyword })} />}
        </section>
    );
}

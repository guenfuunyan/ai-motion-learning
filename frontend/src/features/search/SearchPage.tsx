import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowClockwiseIcon, ClockCounterClockwiseIcon, XIcon } from '@phosphor-icons/react';
import { errorMessage } from '../../shared/api/errors';
import type { PostSummary, UserBrief } from '../../shared/api/types';
import { readCache, writeCache } from '../../shared/cache/cache';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { RoleBadge } from '../../shared/permissions/RoleBadge';
import { getSession, useSession } from '../../shared/session/session';
import { AppButton, Avatar, ErrorBanner, ListStatus, PageHeader, PullToRefresh } from '../../shared/ui';
import { PostItem } from '../interactions/PostItem';
import { deleteAllSavedSearches, deleteSavedSearch, getSavedSearches, search, type SavedSearch, type SearchQuery } from './api';
import { SearchBar } from './SearchBar';
import './search.css';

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
            <div className="section-head">
                <h2>Kết quả cho “{query.keyword}”</h2>
                <AppButton variant="link" loading={list.loading} onClick={list.refresh}>
                    {!list.loading && <ArrowClockwiseIcon size={18} aria-hidden />}
                    Làm mới
                </AppButton>
            </div>
            {users.length > 0 && (
                <>
                    <h3>Người dùng</h3>
                    <ul className="sheet">
                        {users.map((u) => (
                            <li key={u.id} className="sheet-row">
                                <Link to={`/profile/${u.id}`} className="person">
                                    <Avatar src={u.avatar} name={u.name} />
                                    <strong>{u.name}</strong>
                                </Link>
                                <RoleBadge role={u.role} />
                            </li>
                        ))}
                    </ul>
                </>
            )}
            {users.length > 0 && list.items.length > 0 && <h3>Bài viết</h3>}
            <PullToRefresh onRefresh={list.refresh} refreshing={list.loading}>
                <div className="list">
                    {list.items.map((post) => (
                        <PostItem key={post.id} post={post} />
                    ))}
                </div>
                <ListStatus
                    {...list}
                    count={list.items.length + users.length}
                    emptyMessage="Không tìm thấy kết quả. Thử từ khóa khác hoặc ngắn hơn."
                    onRetry={list.refresh}
                    onLoadMore={list.loadMore}
                />
            </PullToRefresh>
        </>
    );
}

function SearchHistory({ onPick }: { onPick: (keyword: string) => void }) {
    const { userId } = useSession()!;
    const key = `search:history:${userId}`;
    const [history, setHistory] = useState(() => readCache<SavedSearch[]>(key) ?? []);
    const generation = useRef(0);
    const [loaded, setLoaded] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const run = useCallback(async (remove?: 'all' | { ids: string[]; history: SavedSearch[] }) => {
        const request = ++generation.current;
        const active = () => request === generation.current && getSession()?.userId === userId;
        const save = (items: SavedSearch[]) => {
            if (!active()) return;
            writeCache(key, items);
            setHistory(items);
        };
        setBusy(true);
        setError('');
        try {
            if (remove === 'all') {
                await deleteAllSavedSearches();
                save([]);
            } else if (remove) {
                let remaining = remove.history;
                for (const id of remove.ids) {
                    await deleteSavedSearch(id);
                    if (!active()) return;
                    remaining = remaining.filter((entry) => entry.id !== id);
                    save(remaining);
                }
            }
            if (active()) save(await getSavedSearches());
        } catch (e) {
            if (active()) setError(errorMessage(e));
        } finally {
            if (active()) {
                setBusy(false);
                setLoaded(true);
            }
        }
    }, [key, userId]);
    useEffect(() => {
        void run();
        return () => { generation.current++; };
    }, [run]);

    // Server lưu một dòng cho mỗi lần gọi search (kể cả tải thêm) nên gộp theo từ khóa.
    const groups = new Map<string, string[]>();
    for (const h of history) groups.set(h.keyword, [...(groups.get(h.keyword) ?? []), h.id]);

    if (groups.size === 0 && !error) {
        return loaded ? <p className="search-hint">Gõ tên động tác, bài tập hoặc người dùng để bắt đầu.</p> : null;
    }
    return (
        <>
            <div className="section-head">
                <h2>Tìm kiếm gần đây</h2>
                <AppButton variant="link" disabled={busy || groups.size === 0} onClick={() => run('all')}>
                    Xóa tất cả
                </AppButton>
            </div>
            <ErrorBanner message={error} onRetry={() => run()} />
            <ul className="sheet">
                {[...groups].map(([keyword, ids]) => (
                    <li key={keyword} className="sheet-row history-row">
                        <button type="button" className="history-pick" onClick={() => onPick(keyword)}>
                            <ClockCounterClockwiseIcon size={18} aria-hidden />
                            <span>{keyword}</span>
                        </button>
                        <AppButton
                            variant="link"
                            aria-label={`Xóa “${keyword}” khỏi lịch sử`}
                            disabled={busy}
                            onClick={() => run({ ids, history })}
                        >
                            <XIcon size={18} aria-hidden />
                        </AppButton>
                    </li>
                ))}
            </ul>
        </>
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

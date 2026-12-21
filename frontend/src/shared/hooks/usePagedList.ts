// [NOI:NHAN-06] Load-more / làm mới dùng chung. Nhân gắn pull-to-refresh bằng cách gọi refresh().
import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../api/errors';
import type { Page } from '../api/types';
import { readCache, writeCache } from '../cache/cache';
import { getSessionRevision } from '../session/session';

export function mergeById<T>(previous: T[], next: T[], getId: (item: T) => string): T[] {
    const seen = new Set(previous.map(getId));
    const added = next.filter((item) => {
        const id = getId(item);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
    });
    return [...previous, ...added];
}

type LoadedPage<T> = Page<T> & { loadedPages?: number; badge?: number };

interface Options<T> {
    /** Đổi key -> tải lại từ đầu. */
    key: string;
    fetchPage: (page: number) => Promise<LoadedPage<T>>;
    getId: (item: T) => string;
    cacheKey?: string;
    /** Tải lại liên tục từ đầu đến hết các trang đã mở với một truy vấn. */
    fetchPrefix?: (pages: number, previous: readonly T[]) => Promise<LoadedPage<T>>;
    onPage?: (page: LoadedPage<T>) => void;
}

export function usePagedList<T>(options: Options<T>) {
    const latest = useRef(options);
    latest.current = options;
    const renderedSession = useRef(getSessionRevision());
    renderedSession.current = getSessionRevision();
    const generation = useRef(0);
    const busy = useRef(false);
    const nextPage = useRef(1);
    const revalidation = useRef<{ dirty: boolean } | undefined>(undefined);

    const [items, setItems] = useState<T[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(false);
    const [error, setError] = useState('');
    const currentItems = useRef(items);
    currentItems.current = items;

    const refreshRange = useCallback(async (keepPages: boolean, isCurrent: () => boolean = () => true) => {
        if (renderedSession.current !== getSessionRevision()) return;
        const mine = ++generation.current;
        const sessionRevision = getSessionRevision();
        busy.current = true;
        if (!keepPages) setLoading(true);
        setLoadingMore(false);
        setError('');
        const { fetchPage, fetchPrefix, getId, cacheKey, onPage } = latest.current;
        const pages = keepPages ? nextPage.current : 1;
        try {
            const page = await (keepPages && fetchPrefix ? fetchPrefix(pages, currentItems.current) : fetchPage(0));
            if (mine !== generation.current || sessionRevision !== getSessionRevision() || !isCurrent()) return;
            const fresh = mergeById([], page.items, getId);
            currentItems.current = fresh;
            setItems(fresh);
            setHasMore(page.hasMore);
            nextPage.current = page.loadedPages ?? pages;
            if (cacheKey) writeCache(cacheKey, fresh);
            onPage?.(page);
        } catch (e) {
            if (mine === generation.current && sessionRevision === getSessionRevision() && isCurrent()) setError(errorMessage(e));
        } finally {
            if (mine === generation.current) {
                busy.current = false;
                setLoading(false);
            }
        }
    }, []);

    const refresh = useCallback(() => refreshRange(false), [refreshRange]);

    const revalidate = useCallback(() => {
        if (renderedSession.current !== getSessionRevision() || !latest.current.fetchPrefix) return;
        if (revalidation.current) {
            revalidation.current.dirty = true;
            return;
        }
        const pending = { dirty: false };
        const sessionRevision = getSessionRevision();
        const key = latest.current.key;
        revalidation.current = pending;
        void Promise.resolve().then(async () => {
            while (revalidation.current === pending && sessionRevision === getSessionRevision() && latest.current.key === key) {
                pending.dirty = false;
                await refreshRange(true, () => revalidation.current === pending && !pending.dirty);
                if (!pending.dirty) break;
            }
            if (revalidation.current === pending) revalidation.current = undefined;
        });
    }, [refreshRange]);

    const loadMore = useCallback(async () => {
        if (renderedSession.current !== getSessionRevision() || busy.current) return;
        const mine = generation.current;
        const sessionRevision = getSessionRevision();
        busy.current = true;
        setLoadingMore(true);
        setError('');
        const { fetchPage, fetchPrefix, getId, cacheKey, onPage } = latest.current;
        try {
            const page = await fetchPage(nextPage.current);
            if (mine !== generation.current || sessionRevision !== getSessionRevision()) return;
            nextPage.current += 1;
            if (fetchPrefix) {
                const merged = mergeById(currentItems.current, page.items, getId);
                currentItems.current = merged;
                setItems(merged);
                if (cacheKey) writeCache(cacheKey, merged);
            } else {
                setItems((previous) => mergeById(previous, page.items, getId));
            }
            setHasMore(page.hasMore);
            onPage?.(page);
        } catch (e) {
            if (mine === generation.current && sessionRevision === getSessionRevision()) setError(errorMessage(e));
        } finally {
            if (mine === generation.current) {
                busy.current = false;
                setLoadingMore(false);
            }
        }
    }, []);

    useEffect(() => {
        const cached = latest.current.cacheKey ? readCache<T[]>(latest.current.cacheKey) : undefined;
        nextPage.current = 1;
        currentItems.current = cached ?? [];
        setItems(cached ?? []);
        setHasMore(false);
        void refresh();
        return () => {
            generation.current++;
            revalidation.current = undefined;
        };
    }, [options.key, refresh]);

    return { items, setItems, loading, loadingMore, hasMore, error, refresh, loadMore, revalidate };
}

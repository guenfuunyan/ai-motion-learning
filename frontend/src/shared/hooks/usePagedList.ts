// [NOI:NHAN-06] Load-more / làm mới dùng chung. Nhân gắn pull-to-refresh bằng cách gọi refresh().
import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../api/errors';
import type { Page } from '../api/types';
import { readCache, writeCache } from '../cache/cache';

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

interface Options<T> {
    /** Đổi key -> tải lại từ đầu. */
    key: string;
    fetchPage: (page: number) => Promise<Page<T>>;
    getId: (item: T) => string;
    cacheKey?: string;
}

export function usePagedList<T>(options: Options<T>) {
    const latest = useRef(options);
    latest.current = options;
    const generation = useRef(0);
    const busy = useRef(false);
    const nextPage = useRef(1);

    const [items, setItems] = useState<T[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(false);
    const [error, setError] = useState('');

    const refresh = useCallback(async () => {
        const mine = ++generation.current;
        busy.current = true;
        setLoading(true);
        setLoadingMore(false);
        setError('');
        const { fetchPage, getId, cacheKey } = latest.current;
        try {
            const page = await fetchPage(0);
            if (mine !== generation.current) return;
            const fresh = mergeById([], page.items, getId);
            setItems(fresh);
            setHasMore(page.hasMore);
            nextPage.current = 1;
            if (cacheKey) writeCache(cacheKey, fresh);
        } catch (e) {
            if (mine === generation.current) setError(errorMessage(e));
        } finally {
            if (mine === generation.current) {
                busy.current = false;
                setLoading(false);
            }
        }
    }, []);

    const loadMore = useCallback(async () => {
        if (busy.current) return;
        const mine = generation.current;
        busy.current = true;
        setLoadingMore(true);
        setError('');
        const { fetchPage, getId } = latest.current;
        try {
            const page = await fetchPage(nextPage.current);
            if (mine !== generation.current) return;
            nextPage.current += 1;
            setItems((previous) => mergeById(previous, page.items, getId));
            setHasMore(page.hasMore);
        } catch (e) {
            if (mine === generation.current) setError(errorMessage(e));
        } finally {
            if (mine === generation.current) {
                busy.current = false;
                setLoadingMore(false);
            }
        }
    }, []);

    useEffect(() => {
        const cached = latest.current.cacheKey ? readCache<T[]>(latest.current.cacheKey) : undefined;
        setItems(cached ?? []);
        setHasMore(false);
        void refresh();
        return () => {
            generation.current++;
        };
    }, [options.key, refresh]);

    return { items, setItems, loading, loadingMore, hasMore, error, refresh, loadMore };
}

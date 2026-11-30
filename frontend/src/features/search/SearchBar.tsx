import { useState, type FormEvent } from 'react';
import { MagnifyingGlassIcon, SlidersHorizontalIcon } from '@phosphor-icons/react';
import { AppButton, AppInput } from '../../shared/ui';
import type { SearchQuery } from './api';
import './search.css';

export function SearchBar({ initial, onSearch }: { initial?: SearchQuery; onSearch: (query: SearchQuery) => void }) {
    const [query, setQuery] = useState<SearchQuery>(initial ?? { keyword: '' });
    const set = (patch: Partial<SearchQuery>) => setQuery((q) => ({ ...q, ...patch }));
    const filtered = !!(initial?.categoryId || initial?.durationMin || initial?.durationMax);

    function submit(event: FormEvent) {
        event.preventDefault();
        const keyword = query.keyword.trim();
        if (keyword) onSearch({ ...query, keyword });
    }

    const number = (value: string) => value.replace(/\D/g, '');

    return (
        <form className="search-bar" onSubmit={submit} role="search">
            <div className="search-line">
                <div className="search-field">
                    <MagnifyingGlassIcon size={20} aria-hidden />
                    <input
                        type="search"
                        name="q"
                        aria-label="Từ khóa"
                        autoComplete="off"
                        enterKeyHint="search"
                        placeholder="Từ khóa hoặc #hashtag…"
                        value={query.keyword}
                        onChange={(e) => set({ keyword: e.target.value })}
                    />
                </div>
                <AppButton type="submit" disabled={!query.keyword.trim()}>
                    Tìm
                </AppButton>
            </div>
            <details className="search-filters" open={filtered}>
                <summary>
                    <SlidersHorizontalIcon size={18} aria-hidden />
                    Bộ lọc nâng cao
                </summary>
                <div className="filter-grid">
                    <AppInput label="Mã danh mục" name="category" autoComplete="off" value={query.categoryId ?? ''} onChange={(e) => set({ categoryId: e.target.value.trim() })} />
                    <AppInput label="Dài từ (giây)" name="min" autoComplete="off" inputMode="numeric" value={query.durationMin ?? ''} onChange={(e) => set({ durationMin: number(e.target.value) })} />
                    <AppInput label="Đến (giây)" name="max" autoComplete="off" inputMode="numeric" value={query.durationMax ?? ''} onChange={(e) => set({ durationMax: number(e.target.value) })} />
                </div>
                <small>Lọc theo danh mục và thời lượng chưa hoạt động trên máy chủ.</small>
            </details>
        </form>
    );
}

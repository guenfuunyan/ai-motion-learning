import { useState, type FormEvent } from 'react';
import { AppButton, AppInput } from '../../shared/ui';
import type { SearchQuery } from './api';

export function SearchBar({ initial, onSearch }: { initial?: SearchQuery; onSearch: (query: SearchQuery) => void }) {
    const [query, setQuery] = useState<SearchQuery>(initial ?? { keyword: '' });
    const set = (patch: Partial<SearchQuery>) => setQuery((q) => ({ ...q, ...patch }));

    function submit(event: FormEvent) {
        event.preventDefault();
        const keyword = query.keyword.trim();
        if (keyword) onSearch({ ...query, keyword });
    }

    const number = (value: string) => value.replace(/\D/g, '');

    return (
        <form className="card search-bar" onSubmit={submit} role="search">
            <div className="row">
                <input
                    type="search"
                    aria-label="Từ khóa"
                    placeholder="Tìm bài viết, người dùng, #hashtag"
                    value={query.keyword}
                    onChange={(e) => set({ keyword: e.target.value })}
                />
                <AppButton type="submit" disabled={!query.keyword.trim()}>
                    Tìm
                </AppButton>
            </div>
            <details>
                <summary>Bộ lọc nâng cao</summary>
                <AppInput label="Mã danh mục" value={query.categoryId ?? ''} onChange={(e) => set({ categoryId: e.target.value.trim() })} />
                <div className="row">
                    <AppInput label="Thời lượng từ (giây)" inputMode="numeric" value={query.durationMin ?? ''} onChange={(e) => set({ durationMin: number(e.target.value) })} />
                    <AppInput label="đến (giây)" inputMode="numeric" value={query.durationMax ?? ''} onChange={(e) => set({ durationMax: number(e.target.value) })} />
                </div>
                <small className="muted">Lưu ý: server hiện nhận nhưng chưa lọc theo danh mục / thời lượng.</small>
            </details>
        </form>
    );
}

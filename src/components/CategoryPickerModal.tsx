import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, ChevronRight, FolderTree, Search, X } from 'lucide-react';
import { NEWS_SOURCES } from '../shared/types';
import type { CrawledArticle, NewsSourceId } from '../shared/types';
import {
  getCategoryCatalog,
  getParentSlugForSelection,
  matchesCategoryFilter,
  stripVietnameseDiacritics,
} from '../shared/categoryCatalog';

interface Props {
  mode: 'crawler' | 'library';
  sourceId: NewsSourceId | 'all';
  selectedSlug: string;
  articles?: CrawledArticle[];
  onSelect: (slug: string, nextSource?: NewsSourceId | 'all') => void;
  onClose: () => void;
}

export const CategoryPickerModal: React.FC<Props> = ({
  mode,
  sourceId,
  selectedSlug,
  articles = [],
  onSelect,
  onClose,
}) => {
  const [activeSource, setActiveSource] = useState<NewsSourceId | 'all'>(sourceId);
  const [query, setQuery] = useState('');
  const [expandedParents, setExpandedParents] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    if (sourceId !== 'all') {
      const parent = getParentSlugForSelection(sourceId, selectedSlug);
      if (parent) initial.add(parent);
    }
    return initial;
  });

  const displaySource: NewsSourceId = activeSource === 'all' ? 'vnexpress' : activeSource;

  const sourceCounts = useMemo(() => {
    const counts: Record<NewsSourceId | 'all', number> = {
      all: articles.length,
      vnexpress: 0,
      dantri: 0,
      vietnamnet: 0,
    };
    for (const a of articles) {
      if (a.sourceId in counts) counts[a.sourceId] += 1;
    }
    return counts;
  }, [articles]);

  const countArticlesForSlug = useMemo(() => {
    if (mode !== 'library') return () => 0;
    const relevant = activeSource === 'all' ? articles : articles.filter((a) => a.sourceId === activeSource);
    return (slug: string, targetSrc: NewsSourceId) => {
      let count = 0;
      for (const a of relevant) {
        if (a.sourceId === targetSrc && matchesCategoryFilter(a.categorySlug, slug, targetSrc)) {
          count += 1;
        }
      }
      return count;
    };
  }, [articles, activeSource, mode]);

  const catalogList = useMemo(() => {
    if (mode === 'library' && activeSource === 'all') {
      return (['vnexpress', 'dantri', 'vietnamnet'] as NewsSourceId[]).map((id) => getCategoryCatalog(id));
    }
    return [getCategoryCatalog(displaySource)];
  }, [activeSource, displaySource, mode]);

  const normalizedQuery = stripVietnameseDiacritics(query.trim().toLowerCase());

  const toggleExpand = (key: string) => {
    setExpandedParents((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleChoose = (slug: string, chosenSrc?: NewsSourceId) => {
    if (mode === 'library') {
      onSelect(slug, chosenSrc || activeSource);
    } else {
      onSelect(slug);
    }
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-picker-title"
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-xl flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl dark:border dark:border-slate-800 dark:bg-slate-900"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FolderTree className="h-4 w-4 text-red-700 dark:text-red-400" />
              <h3 id="category-picker-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {mode === 'crawler'
                  ? `Chọn chuyên mục (${NEWS_SOURCES[displaySource].displayName})`
                  : 'Lọc theo cây chuyên mục'}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Search input (Vietnamese diacritic-insensitive) */}
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm chuyên mục (hỗ trợ tiếng Việt không dấu)..."
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-700 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {/* Source tabs in Library mode */}
          {mode === 'library' && (
            <div className="mt-3 flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {(
                [
                  { id: 'all' as const, label: `Tất cả (${sourceCounts.all})` },
                  { id: 'vnexpress' as const, label: `VNExpress (${sourceCounts.vnexpress})` },
                  { id: 'dantri' as const, label: `Dân Trí (${sourceCounts.dantri})` },
                  { id: 'vietnamnet' as const, label: `VietNamNet (${sourceCounts.vietnamnet})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSource(tab.id)}
                  className={`min-h-[34px] shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    activeSource === tab.id
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-50'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Scrollable Category Tree */}
        <div className="flex-1 space-y-2 overflow-y-auto px-5 py-3">
          {/* Special quick actions */}
          {!normalizedQuery && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {mode === 'crawler' ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleChoose('trang-chu')}
                    className={`flex min-h-[42px] items-center justify-between rounded-xl border px-3.5 py-2 text-left text-xs font-semibold transition-colors ${
                      selectedSlug === 'trang-chu'
                        ? 'border-red-700 bg-red-50 text-red-900 dark:border-red-500 dark:bg-red-950/40 dark:text-red-100'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200'
                    }`}
                  >
                    <span>Trang chủ (1 trang)</span>
                    {selectedSlug === 'trang-chu' && <Check className="h-4 w-4 text-red-700 dark:text-red-400" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChoose('all')}
                    className={`flex min-h-[42px] items-center justify-between rounded-xl border px-3.5 py-2 text-left text-xs font-semibold transition-colors ${
                      selectedSlug === 'all'
                        ? 'border-red-700 bg-red-50 text-red-900 dark:border-red-500 dark:bg-red-950/40 dark:text-red-100'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200'
                    }`}
                  >
                    <span>Tất cả ({getCategoryCatalog(displaySource).parents.length} mục cha)</span>
                    {selectedSlug === 'all' && <Check className="h-4 w-4 text-red-700 dark:text-red-400" />}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onSelect('all', activeSource);
                    onClose();
                  }}
                  className={`flex min-h-[42px] items-center justify-between rounded-xl border px-3.5 py-2 text-left text-xs font-semibold sm:col-span-2 ${
                    selectedSlug === 'all'
                      ? 'border-red-700 bg-red-50 text-red-900 dark:border-red-500 dark:bg-red-950/40 dark:text-red-100'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200'
                  }`}
                >
                  <span>Tất cả chuyên mục ({sourceCounts[activeSource]} bài)</span>
                  {selectedSlug === 'all' && <Check className="h-4 w-4 text-red-700 dark:text-red-400" />}
                </button>
              )}
            </div>
          )}

          {/* Parent -> Subcategory Tree */}
          {catalogList.map((cat) => {
            const visibleParents = cat.parents.filter((parent) => {
              if (!normalizedQuery) return true;
              const pName = stripVietnameseDiacritics(parent.name.toLowerCase());
              const pSlug = parent.slug.toLowerCase();
              if (pName.includes(normalizedQuery) || pSlug.includes(normalizedQuery)) return true;
              return parent.subcategories.some(
                (sub) =>
                  stripVietnameseDiacritics(sub.name.toLowerCase()).includes(normalizedQuery) ||
                  sub.slug.toLowerCase().includes(normalizedQuery),
              );
            });

            if (visibleParents.length === 0) return null;

            return (
              <div key={cat.sourceId} className="space-y-1.5 pt-1">
                {catalogList.length > 1 && (
                  <div className="px-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {NEWS_SOURCES[cat.sourceId].displayName}
                  </div>
                )}

                {visibleParents.map((parent) => {
                  const key = `${cat.sourceId}:${parent.slug}`;
                  const matchingSubs = normalizedQuery
                    ? parent.subcategories.filter(
                        (s) =>
                          stripVietnameseDiacritics(s.name.toLowerCase()).includes(normalizedQuery) ||
                          s.slug.toLowerCase().includes(normalizedQuery) ||
                          stripVietnameseDiacritics(parent.name.toLowerCase()).includes(normalizedQuery),
                      )
                    : parent.subcategories;

                  const hasChildren = matchingSubs.length > 0;
                  const isExpanded = Boolean(normalizedQuery) || expandedParents.has(parent.slug);
                  const isParentSelected =
                    selectedSlug === parent.slug && (activeSource === 'all' || activeSource === cat.sourceId);
                  const parentCount = mode === 'library' ? countArticlesForSlug(parent.slug, cat.sourceId) : 0;

                  return (
                    <div
                      key={key}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div
                        className={`flex items-center justify-between gap-2 px-3 py-2 ${
                          isParentSelected ? 'bg-red-50/90 dark:bg-red-950/40' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            handleChoose(parent.slug, mode === 'library' && activeSource === 'all' ? cat.sourceId : undefined)
                          }
                          className="flex min-h-[36px] min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <span
                            className={`truncate text-sm font-semibold ${
                              isParentSelected
                                ? 'text-red-800 dark:text-red-300'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {parent.name}
                          </span>
                          {hasChildren && (
                            <span className="shrink-0 text-[11px] font-medium text-slate-400">
                              ({matchingSubs.length})
                            </span>
                          )}
                          {mode === 'library' && parentCount > 0 && (
                            <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-mono-data font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              {parentCount}
                            </span>
                          )}
                        </button>

                        <div className="flex items-center gap-1">
                          {isParentSelected && <Check className="h-4 w-4 text-red-700 dark:text-red-400" />}
                          {hasChildren && (
                            <button
                              type="button"
                              onClick={() => toggleExpand(parent.slug)}
                              aria-label={isExpanded ? 'Thu gọn mục con' : 'Mở rộng mục con'}
                              className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                            >
                              {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                            </button>
                          )}
                        </div>
                      </div>

                      {hasChildren && isExpanded && (
                        <div className="border-t border-slate-100 bg-slate-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60">
                          <div className="flex flex-wrap gap-1.5">
                            {matchingSubs.map((sub) => {
                              const subSelected =
                                selectedSlug === sub.slug &&
                                (activeSource === 'all' || activeSource === cat.sourceId);
                              const subCount = mode === 'library' ? countArticlesForSlug(sub.slug, cat.sourceId) : 0;

                              return (
                                <button
                                  key={`${key}:${sub.slug}`}
                                  type="button"
                                  onClick={() =>
                                    handleChoose(
                                      sub.slug,
                                      mode === 'library' && activeSource === 'all' ? cat.sourceId : undefined,
                                    )
                                  }
                                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                                    subSelected
                                      ? 'border-red-700 bg-red-700 text-white'
                                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                                  }`}
                                >
                                  <span>{sub.name}</span>
                                  {mode === 'library' && subCount > 0 && (
                                    <span className="font-mono-data text-[10px] opacity-80">({subCount})</span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
};

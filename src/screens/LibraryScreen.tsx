import React, { useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckSquare,
  Copy,
  FilterX,
  FolderTree,
  Image as ImageIcon,
  MoreVertical,
  Newspaper,
  Search,
  Share2,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { CategoryPickerModal } from '../components/CategoryPickerModal';
import { LibraryDateFilterModal } from '../components/LibraryDateFilterModal';
import {
  buildLibraryArticleCounts,
  formatDayKeyVi,
  getCategoryCatalog,
  getParentSlugForSelection,
  matchesLibraryArticleFilter,
  resolveCategoryLabel,
} from '../shared/categoryCatalog';
import { NEWS_SOURCES, getDisplayTimestamp } from '../shared/types';
import type { ArticleSortOrder, CrawledArticle, NewsSourceId } from '../shared/types';
import {
  buildFullArticleText,
  copyTextToClipboard,
  formatDateTime,
  formatRelativeTime,
  getRawFileUrl,
  shareArticleContent,
} from '../lib/shareUtils';

interface Props {
  articles: CrawledArticle[];
  search: string;
  sourceFilter: NewsSourceId | 'all';
  categoryFilter: string;
  dateFilter: string;
  sortOrder: ArticleSortOrder;
  onChangeSearch: (value: string) => void;
  onChangeSourceFilter: (source: NewsSourceId | 'all') => void;
  onChangeCategoryFilter: (slug: string) => void;
  onChangeDateFilter: (dayKey: string) => void;
  onChangeSortOrder: (sort: ArticleSortOrder) => void;
  onSelectArticle: (article: CrawledArticle) => void;
  onDeleteArticles: (ids: string[]) => Promise<void>;
  onNotify: (type: 'success' | 'info' | 'warning' | 'error', message: string) => void;
  onGoCrawl: () => void;
}

export const LibraryScreen: React.FC<Props> = ({
  articles,
  search,
  sourceFilter,
  categoryFilter,
  dateFilter,
  sortOrder,
  onChangeSearch,
  onChangeSourceFilter,
  onChangeCategoryFilter,
  onChangeDateFilter,
  onChangeSortOrder,
  onSelectArticle,
  onDeleteArticles,
  onNotify,
  onGoCrawl,
}) => {
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[] | null>(null);
  const [brokenThumbs, setBrokenThumbs] = useState<Set<string>>(new Set());
  const [showMobileSearch, setShowMobileSearch] = useState(() => Boolean(search));
  const [showOverflowMenu, setShowOverflowMenu] = useState(false);
  const [openCardMenuId, setOpenCardMenuId] = useState<string | null>(null);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showDateModal, setShowDateModal] = useState(false);
  const longPressTimer = useRef<number | null>(null);

  const counts = useMemo(() => buildLibraryArticleCounts(articles), [articles]);

  const filteredArticles = useMemo(() => {
    const list = articles.filter((a) =>
      matchesLibraryArticleFilter(a, {
        search,
        sourceFilter,
        categoryFilter,
        dateFilter,
      }),
    );

    return [...list].sort((a, b) => {
      if (sortOrder === 'crawled') return b.crawledAt - a.crawledAt;
      const ta = getDisplayTimestamp(a);
      const tb = getDisplayTimestamp(b);
      if (sortOrder === 'oldest') return ta - tb || a.crawledAt - b.crawledAt;
      return tb - ta || b.crawledAt - a.crawledAt;
    });
  }, [articles, search, sourceFilter, categoryFilter, dateFilter, sortOrder]);

  // Inline subcategories strip when an active category belongs to a parent with children
  const activeParentInfo = useMemo(() => {
    if (categoryFilter === 'all') return null;
    const sourcesToCheck: NewsSourceId[] =
      sourceFilter !== 'all' ? [sourceFilter] : ['vnexpress', 'dantri', 'vietnamnet'];
    for (const src of sourcesToCheck) {
      const parentSlug = getParentSlugForSelection(src, categoryFilter);
      if (!parentSlug) continue;
      const parentNode = getCategoryCatalog(src).parents.find((p) => p.slug === parentSlug);
      if (parentNode && parentNode.subcategories.length > 0) {
        return { sourceId: src, parentNode };
      }
    }
    return null;
  }, [categoryFilter, sourceFilter]);

  const activeCategoryLabel = useMemo(() => {
    if (categoryFilter === 'all') return 'Tất cả chuyên mục';
    if (sourceFilter !== 'all') return resolveCategoryLabel(sourceFilter, categoryFilter);
    if (activeParentInfo) return resolveCategoryLabel(activeParentInfo.sourceId, categoryFilter);
    return categoryFilter;
  }, [categoryFilter, sourceFilter, activeParentInfo]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    sourceFilter !== 'all' ||
    categoryFilter !== 'all' ||
    dateFilter !== 'all';

  const clearAllFilters = () => {
    onChangeSearch('');
    onChangeSourceFilter('all');
    onChangeCategoryFilter('all');
    onChangeDateFilter('all');
    setShowOverflowMenu(false);
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  const handleSelectAll = () => {
    if (selectedIds.size === filteredArticles.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredArticles.map((a) => a.id)));
    }
  };

  const startLongPress = (articleId: string) => {
    longPressTimer.current = window.setTimeout(() => {
      if (navigator.vibrate) navigator.vibrate(15);
      setSelectionMode(true);
      setSelectedIds((prev) => new Set(prev).add(articleId));
    }, 450);
  };

  const cancelLongPress = () => {
    if (longPressTimer.current !== null) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const handleCopyArticle = async (e: React.MouseEvent, article: CrawledArticle) => {
    e.stopPropagation();
    setOpenCardMenuId(null);
    const ok = await copyTextToClipboard(buildFullArticleText(article));
    onNotify(ok ? 'success' : 'error', ok ? 'Đã sao chép toàn bộ nội dung bài viết' : 'Không thể sao chép');
  };

  const handleShareArticle = async (e: React.MouseEvent, article: CrawledArticle) => {
    e.stopPropagation();
    setOpenCardMenuId(null);
    try {
      const res = await shareArticleContent(article);
      if (res === 'copied') {
        onNotify('success', 'Đã sao chép nội dung và liên kết bài viết');
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      onNotify('error', 'Không thể chia sẻ bài viết');
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteIds || confirmDeleteIds.length === 0) return;
    await onDeleteArticles(confirmDeleteIds);
    setConfirmDeleteIds(null);
    exitSelectionMode();
  };

  return (
    <div className="space-y-3.5" onClick={() => openCardMenuId && setOpenCardMenuId(null)}>
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-50">
              Kho bài viết
            </h1>
            <span className="text-xs font-mono-data font-semibold text-slate-500 tabular-nums dark:text-slate-400">
              ({filteredArticles.length}/{articles.length})
            </span>
          </div>
          <p className="hidden text-xs text-slate-500 sm:block dark:text-slate-400">
            Lọc theo ngày đăng, cây chuyên mục cha–con hoặc nhấn giữ thẻ để chọn xóa nhiều bài
          </p>
        </div>

        <div className="relative flex items-center gap-1.5">
          {/* Mobile Search Toggle */}
          <button
            type="button"
            onClick={() => setShowMobileSearch((v) => !v)}
            aria-label="Tìm kiếm bài viết"
            className={`flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border sm:hidden ${
              showMobileSearch || search
                ? 'border-red-700 bg-red-50 text-red-700 dark:border-red-500 dark:bg-red-950/40 dark:text-red-300'
                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <Search className="h-4 w-4" />
          </button>

          {filteredArticles.length > 0 && (
            <button
              type="button"
              onClick={() => (selectionMode ? exitSelectionMode() : setSelectionMode(true))}
              className="hidden min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:inline-flex dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {selectionMode ? <X className="h-3.5 w-3.5" /> : <CheckSquare className="h-3.5 w-3.5" />}
              <span>{selectionMode ? 'Đóng chọn' : 'Chọn xóa'}</span>
            </button>
          )}

          {/* Mobile Overflow Menu (MoreVert) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowOverflowMenu((v) => !v);
            }}
            aria-label="Tùy chọn kho bài viết"
            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 sm:hidden dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <MoreVertical className="h-4 w-4" />
          </button>

          {showOverflowMenu && (
            <div
              className="absolute top-11 right-0 z-30 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl sm:hidden dark:border-slate-700 dark:bg-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => {
                  setShowOverflowMenu(false);
                  setShowDateModal(true);
                }}
                className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Calendar className="h-3.5 w-3.5 text-slate-500" />
                <span>Lọc theo ngày đăng</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowOverflowMenu(false);
                  setShowCategoryModal(true);
                }}
                className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <FolderTree className="h-3.5 w-3.5 text-slate-500" />
                <span>Chọn chuyên mục</span>
              </button>
              {filteredArticles.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowOverflowMenu(false);
                    if (selectionMode) exitSelectionMode();
                    else setSelectionMode(true);
                  }}
                  className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <CheckSquare className="h-3.5 w-3.5 text-slate-500" />
                  <span>{selectionMode ? 'Đóng chọn xóa' : 'Chọn nhiều để xóa'}</span>
                </button>
              )}
              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
              <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Sắp xếp
              </div>
              {(
                [
                  { id: 'newest' as const, label: 'Mới nhất (ngày đăng)' },
                  { id: 'crawled' as const, label: 'Mới tải' },
                  { id: 'oldest' as const, label: 'Cũ nhất' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChangeSortOrder(opt.id);
                    setShowOverflowMenu(false);
                  }}
                  className={`flex min-h-[34px] w-full items-center justify-between rounded-xl px-3 text-left text-xs ${
                    sortOrder === opt.id
                      ? 'bg-red-50 font-semibold text-red-800 dark:bg-red-950/40 dark:text-red-300'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{opt.label}</span>
                </button>
              ))}
              {hasActiveFilters && (
                <>
                  <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                  >
                    <FilterX className="h-3.5 w-3.5" />
                    <span>Xóa tất cả bộ lọc</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Multi-select action bar */}
      {selectionMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50/80 px-4 py-2.5 dark:border-red-900/60 dark:bg-red-950/30">
          <span className="text-xs font-semibold text-red-900 sm:text-sm dark:text-red-100 tabular-nums">
            Đã chọn {selectedIds.size}/{filteredArticles.length} bài viết
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSelectAll}
              className="min-h-[36px] rounded-lg border border-red-200 bg-white px-3 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-red-800 dark:bg-slate-900 dark:text-slate-100"
            >
              {selectedIds.size === filteredArticles.length ? 'Bỏ chọn' : 'Chọn tất cả'}
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={() => setConfirmDeleteIds(Array.from(selectedIds))}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Xóa ({selectedIds.size})</span>
            </button>
          </div>
        </div>
      )}

      {/* Search bar: collapsible on mobile, always visible on >=640px */}
      <div className={`${showMobileSearch || search ? 'block' : 'hidden'} sm:block`}>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Tìm tiêu đề, tóm tắt hoặc chuyên mục (hỗ trợ không dấu)..."
            className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white py-2 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-700 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
          {search && (
            <button
              type="button"
              onClick={() => onChangeSearch('')}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Unified Horizontal Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {/* Date Filter Chip */}
        <button
          type="button"
          onClick={() => setShowDateModal(true)}
          className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
            dateFilter !== 'all'
              ? 'border-red-700 bg-red-700 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
          }`}
        >
          <Calendar className="h-3.5 w-3.5" />
          <span>{dateFilter === 'all' ? 'Tất cả ngày' : formatDayKeyVi(dateFilter)}</span>
        </button>

        {/* Hierarchical Category Filter Chip */}
        <button
          type="button"
          onClick={() => setShowCategoryModal(true)}
          className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
            categoryFilter !== 'all'
              ? 'border-red-700 bg-red-700 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
          }`}
        >
          <FolderTree className="h-3.5 w-3.5" />
          <span className="max-w-[160px] truncate">{activeCategoryLabel}</span>
        </button>

        {/* Source Chips with Counts */}
        {(
          [
            { id: 'all' as const, label: 'Tất cả', count: counts.total },
            { id: 'vnexpress' as const, label: 'VNExpress', count: counts.bySource.vnexpress },
            { id: 'dantri' as const, label: 'Dân Trí', count: counts.bySource.dantri },
            { id: 'vietnamnet' as const, label: 'VietNamNet', count: counts.bySource.vietnamnet },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onChangeSourceFilter(item.id);
              onChangeCategoryFilter('all');
            }}
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              sourceFilter === item.id
                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <span>{item.label}</span>
            <span className="font-mono-data text-[11px] opacity-75">({item.count})</span>
          </button>
        ))}

        {/* Sort pills (hidden on xs since overflow menu handles them, shown sm+) */}
        <div className="hidden shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white p-0.5 sm:inline-flex dark:border-slate-800 dark:bg-slate-900">
          {(
            [
              { id: 'newest' as const, label: 'Mới nhất' },
              { id: 'crawled' as const, label: 'Mới tải' },
              { id: 'oldest' as const, label: 'Cũ nhất' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeSortOrder(opt.id)}
              className={`min-h-[30px] rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                sortOrder === opt.id
                  ? 'bg-slate-900 text-white dark:bg-slate-700 dark:text-slate-50'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Clear All Filters */}
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 whitespace-nowrap dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
          >
            <FilterX className="h-3.5 w-3.5" />
            <span>Xóa lọc</span>
          </button>
        )}
      </div>

      {/* Inline Subcategory Strip when an active parent category has children */}
      {activeParentInfo && (
        <div className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900/70">
          <button
            type="button"
            onClick={() => onChangeCategoryFilter(activeParentInfo.parentNode.slug)}
            className={`min-h-[30px] shrink-0 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
              categoryFilter === activeParentInfo.parentNode.slug
                ? 'border-red-700 bg-red-700 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            Tất cả {activeParentInfo.parentNode.name}
          </button>
          {activeParentInfo.parentNode.subcategories.map((sub) => (
            <button
              key={sub.slug}
              type="button"
              onClick={() => onChangeCategoryFilter(sub.slug)}
              className={`min-h-[30px] shrink-0 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                categoryFilter === sub.slug
                  ? 'border-red-700 bg-red-700 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {sub.name}
            </button>
          ))}
        </div>
      )}

      {/* Article Grid (1 col mobile -> 2 cols >=768px -> 3 cols >=1280px) */}
      {filteredArticles.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900">
          <Newspaper className="h-10 w-10 text-slate-400" aria-hidden="true" />
          <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            {articles.length === 0 ? 'Kho bài viết đang trống' : 'Không có bài viết khớp bộ lọc'}
          </h3>
          <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
            {articles.length === 0
              ? 'Hãy sang mục Thu thập để tải tin tức từ VNExpress, Dân Trí hoặc VietNamNet.'
              : 'Thử thay đổi ngày đăng, chuyên mục hoặc xóa bộ lọc hiện tại.'}
          </p>
          {articles.length === 0 ? (
            <button
              type="button"
              onClick={onGoCrawl}
              className="mt-5 min-h-[44px] rounded-xl bg-red-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-800"
            >
              Thu thập ngay
            </button>
          ) : (
            <button
              type="button"
              onClick={clearAllFilters}
              className="mt-5 min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {filteredArticles.map((article) => {
            const isSelected = selectedIds.has(article.id);
            const thumbPath = article.localImagePaths[0];
            const thumbBroken = brokenThumbs.has(article.id);
            const displayTs = getDisplayTimestamp(article);
            const timeLabel = article.publishedAt > 0 ? 'Đăng' : 'Tải';
            const sourceName = NEWS_SOURCES[article.sourceId]?.displayName || article.sourceId;
            const catLabel = resolveCategoryLabel(article.sourceId, article.categorySlug);
            const cardMenuOpen = openCardMenuId === article.id;

            return (
              <article
                key={article.id}
                onClick={() => (selectionMode ? toggleSelectId(article.id) : onSelectArticle(article))}
                onPointerDown={() => startLongPress(article.id)}
                onPointerUp={cancelLongPress}
                onPointerLeave={cancelLongPress}
                onPointerCancel={cancelLongPress}
                className={`group relative flex cursor-pointer flex-col justify-between rounded-2xl border bg-white p-3.5 transition-colors dark:bg-slate-900 ${
                  isSelected
                    ? 'border-red-700 bg-red-50/40 dark:border-red-500 dark:bg-red-950/20'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                }`}
              >
                <div>
                  {/* Thumbnail */}
                  <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
                    {thumbPath && !thumbBroken ? (
                      <img
                        src={getRawFileUrl(thumbPath)}
                        alt={article.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        onError={() => setBrokenThumbs((prev) => new Set(prev).add(article.id))}
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-slate-100 to-slate-200 text-slate-400 dark:from-slate-800 dark:to-slate-900 dark:text-slate-500">
                        <ImageIcon className="h-6 w-6" aria-hidden="true" />
                        <span className="text-[11px] font-medium">{sourceName}</span>
                      </div>
                    )}

                    {selectionMode && (
                      <div className="absolute top-2.5 left-2.5 rounded-lg bg-white/90 p-1.5 shadow-sm dark:bg-slate-900/90">
                        {isSelected ? (
                          <CheckSquare className="h-5 w-5 text-red-700 dark:text-red-400" />
                        ) : (
                          <Square className="h-5 w-5 text-slate-500" />
                        )}
                      </div>
                    )}
                  </div>

                  {/* Clean unboxed metadata */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-red-700 dark:text-red-400">{sourceName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[160px]">{catLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {timeLabel} {formatDateTime(displayTs)} ({formatRelativeTime(displayTs)})
                    </span>
                  </div>

                  <h3 className="mt-1.5 line-clamp-2 text-base font-bold leading-snug text-slate-900 dark:text-slate-100">
                    {article.title}
                  </h3>

                  {article.sapo && (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-slate-400">
                      {article.sapo}
                    </p>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                  <span className="text-xs font-mono-data tabular-nums text-slate-500 dark:text-slate-400">
                    {article.wordCount} từ · {article.localImagePaths.length} ảnh
                  </span>

                  {!selectionMode && (
                    <>
                      {/* Desktop / Tablet Quick Actions */}
                      <div className="hidden items-center gap-1 sm:flex">
                        <button
                          type="button"
                          onClick={(e) => handleCopyArticle(e, article)}
                          title="Sao chép nội dung"
                          aria-label="Sao chép nội dung"
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>Sao chép</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleShareArticle(e, article)}
                          title="Chia sẻ"
                          aria-label="Chia sẻ bài viết"
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteIds([article.id]);
                          }}
                          title="Xóa bài viết"
                          aria-label="Xóa bài viết"
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* Compact Card Overflow Menu on Mobile */}
                      <div className="relative sm:hidden">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenCardMenuId(cardMenuOpen ? null : article.id);
                          }}
                          aria-label="Tác vụ bài viết"
                          className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                        {cardMenuOpen && (
                          <div
                            className="absolute right-0 bottom-9 z-20 w-40 rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={(e) => handleCopyArticle(e, article)}
                              className="flex min-h-[34px] w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              <span>Sao chép</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleShareArticle(e, article)}
                              className="flex min-h-[34px] w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <Share2 className="h-3.5 w-3.5" />
                              <span>Chia sẻ</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenCardMenuId(null);
                                setConfirmDeleteIds([article.id]);
                              }}
                              className="flex min-h-[34px] w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Xóa bài</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteIds && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setConfirmDeleteIds(null)}
        >
          <div
            className="w-full max-w-sm rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-2xl dark:bg-slate-900 dark:border dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Xác nhận xóa bài viết
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Bạn chắc chắn muốn xóa {confirmDeleteIds.length} bài viết cùng tệp .txt và ảnh cục bộ trong thư mục result/?
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteIds(null)}
                className="min-h-[44px] flex-1 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="min-h-[44px] flex-1 rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800"
              >
                Xóa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Category Filter Picker Modal */}
      {showCategoryModal && (
        <CategoryPickerModal
          mode="library"
          sourceId={sourceFilter}
          selectedSlug={categoryFilter}
          articles={articles}
          onSelect={(slug, nextSource) => {
            if (nextSource) onChangeSourceFilter(nextSource);
            onChangeCategoryFilter(slug);
          }}
          onClose={() => setShowCategoryModal(false)}
        />
      )}

      {/* Date Filter Modal */}
      {showDateModal && (
        <LibraryDateFilterModal
          selectedDate={dateFilter}
          dateEntries={counts.byDate}
          totalArticles={counts.total}
          onSelectDate={onChangeDateFilter}
          onClose={() => setShowDateModal(false)}
        />
      )}
    </div>
  );
};

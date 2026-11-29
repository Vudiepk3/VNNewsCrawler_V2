import vnexpressRaw from '../data/categories/vnexpress_categories.json';
import dantriRaw from '../data/categories/dantri_categories.json';
import vietnamnetRaw from '../data/categories/vietnamnet_categories.json';
import { NEWS_SOURCES, getDisplayTimestamp } from './types';
import type { CategoryOption, CrawledArticle, NewsSourceId } from './types';

interface RawSubcategoryJson {
  name?: string;
  url?: string;
}

interface RawCategoryJson {
  name?: string;
  url?: string;
  subcategories?: RawSubcategoryJson[];
}

export interface CategorySubNode {
  slug: string;
  name: string;
  url: string;
  parentSlug: string;
}

export interface CategoryParentNode {
  slug: string;
  name: string;
  url: string;
  subcategories: CategorySubNode[];
}

export interface ResolvedCategoryMeta {
  slug: string;
  name: string;
  url: string;
  parentSlug?: string;
  parentName?: string;
  isParent: boolean;
}

export interface SourceCategoryCatalog {
  sourceId: NewsSourceId;
  parents: CategoryParentNode[];
  topLevelCrawlSlugs: string[];
  bySlug: Map<string, ResolvedCategoryMeta>;
  flatOptions: CategoryOption[];
}

export function stripVietnameseDiacritics(input: string): string {
  return input
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function slugifyName(name: string): string {
  return stripVietnameseDiacritics(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function sanitizeCategoryFilename(slug: string): string {
  const cleaned = stripVietnameseDiacritics(slug)
    .replace(/[\\/]+/g, '_')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'category';
}

function cleanCategoryUrl(rawUrl: string): string {
  return rawUrl.trim().split('#')[0];
}

function extractSlugFromUrl(rawUrl: string, name: string, sourceDomain: string): string {
  const clean = cleanCategoryUrl(rawUrl);
  try {
    const parsed = new URL(clean);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname
      .replace(/^\/+|\/+$/g, '')
      .replace(/\.(html|htm|aspx|php)$/i, '');
    if (host !== sourceDomain && host !== `www.${sourceDomain}`) {
      const subHost = host.split('.')[0] || 'ext';
      return pathname ? `${subHost}-${pathname}` : slugifyName(name) || subHost;
    }
    if (pathname) return pathname;
  } catch {
    // fallback below
  }
  return slugifyName(name) || 'chuyen-muc';
}

function buildCatalogForSource(sourceId: NewsSourceId, rawList: RawCategoryJson[]): SourceCategoryCatalog {
  const domain = NEWS_SOURCES[sourceId].domain;
  const parents: CategoryParentNode[] = [];
  const bySlug = new Map<string, ResolvedCategoryMeta>();
  const flatOptions: CategoryOption[] = [
    { slug: 'trang-chu', label: 'Trang chủ' },
    { slug: 'all', label: 'Tất cả (all)' },
  ];

  for (const item of rawList) {
    const name = (item.name || '').trim();
    const url = cleanCategoryUrl(item.url || '');
    if (!name || !url) continue;

    let parentSlug = extractSlugFromUrl(url, name, domain);
    if (bySlug.has(parentSlug)) {
      parentSlug = `${parentSlug}-${slugifyName(name) || parents.length + 1}`;
    }

    const subNodes: CategorySubNode[] = [];
    const rawSubs = Array.isArray(item.subcategories) ? item.subcategories : [];

    for (const sub of rawSubs) {
      const subName = (sub.name || '').trim();
      const subUrl = cleanCategoryUrl(sub.url || '');
      if (!subName || !subUrl) continue;

      let subSlug = extractSlugFromUrl(subUrl, subName, domain);
      if (bySlug.has(subSlug) || subSlug === parentSlug) {
        const suffix = slugifyName(subName) || `${subNodes.length + 1}`;
        subSlug = `${parentSlug}/${suffix}`;
      }

      const subNode: CategorySubNode = {
        slug: subSlug,
        name: subName,
        url: subUrl,
        parentSlug,
      };
      subNodes.push(subNode);
      bySlug.set(subSlug, {
        slug: subSlug,
        name: subName,
        url: subUrl,
        parentSlug,
        parentName: name,
        isParent: false,
      });
    }

    const parentNode: CategoryParentNode = {
      slug: parentSlug,
      name,
      url,
      subcategories: subNodes,
    };
    parents.push(parentNode);
    flatOptions.push({ slug: parentSlug, label: name });
    bySlug.set(parentSlug, {
      slug: parentSlug,
      name,
      url,
      isParent: true,
    });
  }

  return {
    sourceId,
    parents,
    topLevelCrawlSlugs: parents.map((p) => p.slug),
    bySlug,
    flatOptions,
  };
}

export const CATEGORY_CATALOGS: Record<NewsSourceId, SourceCategoryCatalog> = {
  vnexpress: buildCatalogForSource('vnexpress', vnexpressRaw as RawCategoryJson[]),
  dantri: buildCatalogForSource('dantri', dantriRaw as RawCategoryJson[]),
  vietnamnet: buildCatalogForSource('vietnamnet', vietnamnetRaw as RawCategoryJson[]),
};

export function getCategoryCatalog(sourceId: NewsSourceId): SourceCategoryCatalog {
  return CATEGORY_CATALOGS[sourceId];
}

export function getTopLevelCrawlSlugs(sourceId: NewsSourceId): string[] {
  return CATEGORY_CATALOGS[sourceId].topLevelCrawlSlugs;
}

export function resolveCategoryNode(sourceId: NewsSourceId, slug: string): ResolvedCategoryMeta | null {
  return CATEGORY_CATALOGS[sourceId].bySlug.get(slug) || null;
}

export function resolveCategoryLabel(sourceId: NewsSourceId, slug: string): string {
  if (slug === 'trang-chu') return 'Trang chủ';
  if (slug === 'all') return 'Tất cả (all)';
  if (slug === 'url-direct') return 'URL trực tiếp';
  if (slug === 'url-discovered') return 'Khám phá từ URL';
  if (slug === 'retry') return 'Thử lại';

  const node = CATEGORY_CATALOGS[sourceId]?.bySlug.get(slug);
  if (!node) return slug;
  if (node.parentName) return `${node.parentName} / ${node.name}`;
  return node.name;
}

export function getParentSlugForSelection(sourceId: NewsSourceId, slug: string): string | null {
  if (!slug || slug === 'trang-chu' || slug === 'all') return null;
  const node = CATEGORY_CATALOGS[sourceId]?.bySlug.get(slug);
  if (!node) return null;
  return node.isParent ? node.slug : node.parentSlug || null;
}

export function resolveCategoryPageUrl(sourceId: NewsSourceId, categorySlug: string, pageNum: number): string {
  const base = NEWS_SOURCES[sourceId].baseUrl;
  if (categorySlug === 'trang-chu') {
    return base;
  }

  const node = CATEGORY_CATALOGS[sourceId]?.bySlug.get(categorySlug);
  if (node?.url) {
    const cleanUrl = node.url.replace(/\/+$/, '');
    if (pageNum <= 1) return node.url;
    if (sourceId === 'vnexpress') {
      return `${cleanUrl}-p${pageNum}`;
    }
    if (sourceId === 'dantri') {
      if (cleanUrl.endsWith('.htm')) {
        return `${cleanUrl.slice(0, -4)}/trang-${pageNum}.htm`;
      }
      return `${cleanUrl}/trang-${pageNum}.htm`;
    }
    // vietnamnet
    if (cleanUrl.endsWith('.html')) {
      return node.url;
    }
    return `${cleanUrl}-page${pageNum}`;
  }

  // Fallback for legacy/custom slugs
  if (sourceId === 'vnexpress') {
    return pageNum <= 1 ? `${base}/${categorySlug}` : `${base}/${categorySlug}-p${pageNum}`;
  }
  if (sourceId === 'dantri') {
    return pageNum <= 1 ? `${base}/${categorySlug}.htm` : `${base}/${categorySlug}/trang-${pageNum}.htm`;
  }
  return pageNum <= 1 ? `${base}/${categorySlug}` : `${base}/${categorySlug}-page${pageNum}`;
}

export function matchesCategoryFilter(
  articleCategorySlug: string,
  selectedSlug: string,
  sourceId?: NewsSourceId | 'all',
): boolean {
  if (!selectedSlug || selectedSlug === 'all') return true;
  if (articleCategorySlug === selectedSlug) return true;
  if (articleCategorySlug.startsWith(`${selectedSlug}/`)) return true;

  const sourcesToCheck: NewsSourceId[] =
    sourceId && sourceId !== 'all' ? [sourceId] : ['vnexpress', 'dantri', 'vietnamnet'];

  for (const src of sourcesToCheck) {
    const parent = CATEGORY_CATALOGS[src].parents.find((p) => p.slug === selectedSlug);
    if (parent && parent.subcategories.some((sub) => sub.slug === articleCategorySlug)) {
      return true;
    }
  }
  return false;
}

const VN_DAY_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function toLocalDayKey(ts: number): string {
  if (!ts || ts <= 0) return '';
  return VN_DAY_FORMATTER.format(new Date(ts));
}

export function getTodayDayKey(): string {
  return toLocalDayKey(Date.now());
}

export function getYesterdayDayKey(): string {
  return toLocalDayKey(Date.now() - 24 * 60 * 60 * 1000);
}

export function formatDayKeyVi(dayKey: string): string {
  if (!dayKey || dayKey === 'all') return 'Tất cả ngày';
  const m = dayKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dayKey;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export interface LibraryArticleFilter {
  search: string;
  sourceFilter: NewsSourceId | 'all';
  categoryFilter: string;
  dateFilter: string;
}

export function matchesLibraryArticleFilter(
  article: CrawledArticle,
  filter: LibraryArticleFilter,
): boolean {
  if (filter.sourceFilter !== 'all' && article.sourceId !== filter.sourceFilter) {
    return false;
  }

  if (filter.categoryFilter !== 'all') {
    const scopeSource = filter.sourceFilter !== 'all' ? filter.sourceFilter : article.sourceId;
    if (!matchesCategoryFilter(article.categorySlug, filter.categoryFilter, scopeSource)) {
      return false;
    }
  }

  if (filter.dateFilter !== 'all') {
    const dayKey = toLocalDayKey(getDisplayTimestamp(article));
    if (dayKey !== filter.dateFilter) {
      return false;
    }
  }

  const q = filter.search.trim().toLowerCase();
  if (q) {
    const qNoAccent = stripVietnameseDiacritics(q);
    const titleLower = article.title.toLowerCase();
    const sapoLower = article.sapo.toLowerCase();
    const catLower = article.categorySlug.toLowerCase();
    const catLabelLower = resolveCategoryLabel(article.sourceId, article.categorySlug).toLowerCase();

    const matched =
      titleLower.includes(q) ||
      sapoLower.includes(q) ||
      catLower.includes(q) ||
      catLabelLower.includes(q) ||
      stripVietnameseDiacritics(titleLower).includes(qNoAccent) ||
      stripVietnameseDiacritics(catLabelLower).includes(qNoAccent);

    if (!matched) return false;
  }

  return true;
}

export interface LibraryArticleCounts {
  total: number;
  bySource: Record<NewsSourceId, number>;
  byDate: { dayKey: string; label: string; count: number }[];
}

export function buildLibraryArticleCounts(articles: CrawledArticle[]): LibraryArticleCounts {
  const bySource: Record<NewsSourceId, number> = {
    vnexpress: 0,
    dantri: 0,
    vietnamnet: 0,
  };
  const dateMap = new Map<string, number>();

  for (const a of articles) {
    if (a.sourceId in bySource) {
      bySource[a.sourceId] += 1;
    }
    const dk = toLocalDayKey(getDisplayTimestamp(a));
    if (dk) {
      dateMap.set(dk, (dateMap.get(dk) || 0) + 1);
    }
  }

  const byDate = Array.from(dateMap.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([dayKey, count]) => ({
      dayKey,
      label: formatDayKeyVi(dayKey),
      count,
    }));

  return {
    total: articles.length,
    bySource,
    byDate,
  };
}

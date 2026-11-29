import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Minus,
  Plus,
  Share2,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { resolveCategoryLabel } from '../shared/categoryCatalog';
import { NEWS_SOURCES, getDisplayTimestamp } from '../shared/types';
import type { CrawledArticle } from '../shared/types';
import { TikTokPostModal } from '../components/TikTokPostModal';
import {
  buildArticleTxtExport,
  buildFullArticleText,
  copyTextToClipboard,
  downloadMissingArticleImages,
  downloadSingleImage,
  exportTextFile,
  formatDateTime,
  formatRelativeTime,
  getExpectedImageFileName,
  getMissingDownloadIndices,
  getRawFileUrl,
  getReadyImagePathsForArticle,
  recordDeviceDownloadedName,
  shareArticleContent,
  truncateTextForTikTok,
} from '../lib/shareUtils';

interface Props {
  article: CrawledArticle;
  onBack: () => void;
  onDeleteArticle: (id: string) => Promise<void>;
  onNotify: (type: 'success' | 'info' | 'warning' | 'error', message: string) => void;
}

export const ArticleDetailScreen: React.FC<Props> = ({
  article,
  onBack,
  onDeleteArticle,
  onNotify,
}) => {
  const [fontScale, setFontScale] = useState(1);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [tikTokInitialMode, setTikTokInitialMode] = useState<'first' | 'all' | null>(null);
  const [copySectionModal, setCopySectionModal] = useState<{ label: string; text: string } | null>(null);
  const [imageActionIndex, setImageActionIndex] = useState<number | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [downloadTick, setDownloadTick] = useState(0);

  const pressTimer = useRef<number | null>(null);

  const paragraphs = article.bodyText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const sourceMeta = NEWS_SOURCES[article.sourceId];
  const sourceName = sourceMeta?.displayName || article.sourceId;
  const folderName = sourceMeta?.folderName || article.sourceId;
  const categoryLabel = resolveCategoryLabel(article.sourceId, article.categorySlug);
  const displayTs = getDisplayTimestamp(article);
  const imageCount = article.localImagePaths.length;

  // Track smart duplicate-free downloaded state + ready local images
  void downloadTick;
  const readyImagePaths = getReadyImagePathsForArticle(article);
  const missingDownloadIndices = getMissingDownloadIndices(article);
  const missingCount = missingDownloadIndices.length;
  const deviceDownloadedCount = imageCount - missingCount;
  const hasAllOnDevice = imageCount > 0 && missingCount === 0;
  const isFirstDownloaded = imageCount > 0 && !missingDownloadIndices.includes(0);

  const startHold = (cb: () => void) => {
    pressTimer.current = window.setTimeout(() => {
      if (navigator.vibrate) navigator.vibrate(15);
      cb();
    }, 450);
  };

  const cancelHold = () => {
    if (pressTimer.current !== null) {
      clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };

  const handleCopyFull = async () => {
    const ok = await copyTextToClipboard(buildFullArticleText(article));
    onNotify(ok ? 'success' : 'error', ok ? 'Đã sao chép toàn bộ nội dung bài viết' : 'Không thể sao chép');
  };

  const handleDownloadOneByIndex = async (idx: number) => {
    const rel = article.localImagePaths[idx];
    if (!rel) return;
    const expectedName = getExpectedImageFileName(article, rel, idx);
    await downloadSingleImage(rel, expectedName);
    recordDeviceDownloadedName(article.id, expectedName);
    setDownloadTick((t) => t + 1);
  };

  const handleDownloadFirstImage = async () => {
    if (imageCount === 0) return;
    try {
      await handleDownloadOneByIndex(0);
      onNotify('success', 'Đã tải ảnh #1 về máy');
    } catch {
      onNotify('error', 'Không thể tải ảnh #1');
    }
  };

  const handleDownloadSmartImages = async () => {
    if (imageCount === 0) return;
    if (hasAllOnDevice) {
      onNotify('info', `Đã tải đủ (${imageCount}/${imageCount}) ảnh trước đó, không tải trùng lặp.`);
      return;
    }
    setIsBusy(true);
    try {
      const res = await downloadMissingArticleImages(article);
      setDownloadTick((t) => t + 1);
      if (res.newlyDownloaded > 0 && res.alreadyExisted > 0) {
        onNotify(
          'success',
          `Đã tải thêm ${res.newlyDownloaded} ảnh còn thiếu (${res.alreadyExisted} ảnh đã có sẵn)`,
        );
      } else {
        onNotify('success', `Đã tải đủ ${res.total}/${res.total} ảnh về máy`);
      }
    } catch {
      onNotify('error', 'Không thể tải toàn bộ ảnh');
    } finally {
      setIsBusy(false);
    }
  };

  const handleOpenTikTok = (mode: 'first' | 'all') => {
    if (readyImagePaths.length === 0) {
      onNotify('warning', 'Chưa có ảnh nào được lưu xuống để chia sẻ lên TikTok!');
      return;
    }
    void copyTextToClipboard(truncateTextForTikTok(buildFullArticleText(article)));
    setTikTokInitialMode(mode);
  };

  const handleShare = async () => {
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

  return (
    <div className="mx-auto max-w-[760px] pb-12">
      {/* Sticky TopAppBar */}
      <div className="sticky top-0 z-20 -mx-4 mb-5 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur-md md:mx-0 md:rounded-2xl md:border dark:border-slate-800 dark:bg-slate-900/95">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setFontScale((s) => Math.max(0.85, Number((s - 0.1).toFixed(2))))}
            aria-label="Giảm cỡ chữ"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-11 text-center text-xs font-mono-data tabular-nums text-slate-500">
            {Math.round(fontScale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setFontScale((s) => Math.min(1.4, Number((s + 0.1).toFixed(2))))}
            aria-label="Tăng cỡ chữ"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleShare}
            aria-label="Chia sẻ bài viết"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Share2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            aria-label="Xóa bài viết"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Source / Category / Word Count Meta Row */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
        <span className="font-semibold text-red-700 dark:text-red-400">{sourceName}</span>
        <span aria-hidden="true">·</span>
        <span>{categoryLabel}</span>
        <span aria-hidden="true">·</span>
        <span className="tabular-nums">{article.wordCount} từ</span>
        {imageCount > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{imageCount} ảnh</span>
          </>
        )}
      </div>

      {/* Feature Action Panel ABOVE Article Title */}
      <section className="mt-3.5 space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <div className={`grid gap-2.5 ${imageCount > 0 ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <button
            type="button"
            onClick={handleCopyFull}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <Copy className="h-4 w-4" />
            <span>Copy nội dung</span>
          </button>

          {imageCount > 0 && (
            <button
              type="button"
              disabled={isBusy}
              onClick={handleDownloadSmartImages}
              className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors disabled:opacity-50 ${
                hasAllOnDevice
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {hasAllOnDevice ? <CheckCircle2 className="h-4 w-4" /> : <Download className="h-4 w-4" />}
              <span>
                {hasAllOnDevice
                  ? `Đã tải đủ (${imageCount})`
                  : deviceDownloadedCount > 0
                    ? `Tải thêm (${missingCount})`
                    : `Tải ảnh (${imageCount})`}
              </span>
            </button>
          )}
        </div>

        {/* Saved Image Status & Path */}
        {imageCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/80 px-3 py-2 text-xs text-slate-600 dark:bg-slate-950/60 dark:text-slate-300">
            <div className="flex min-w-0 items-center gap-1.5">
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate font-mono-data">
                result/{folderName}/{article.articleTag}/
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2 font-medium">
              {hasAllOnDevice ? (
                <span className="text-emerald-700 dark:text-emerald-400">Đã tải đủ ({imageCount})</span>
              ) : isFirstDownloaded ? (
                <span className="text-emerald-700 dark:text-emerald-400">Đã tải #1</span>
              ) : (
                <span className="text-slate-500">Sẵn sàng {readyImagePaths.length}/{imageCount} ảnh</span>
              )}
            </div>
          </div>
        )}

        {/* TikTok Share Buttons (0 -> hidden + hint, 1 -> single button, >1 -> first on top + All below) */}
        {readyImagePaths.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white/60 px-3.5 py-2.5 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-400">
            {imageCount === 0
              ? 'Bài viết không có ảnh nên chưa thể chia sẻ lên TikTok.'
              : 'Chưa có đường link ảnh lưu xuống — hãy bấm Tải ảnh trước để mở khóa chia sẻ TikTok.'}
          </div>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleOpenTikTok('first')}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-red-700 dark:hover:bg-red-800"
            >
              <Video className="h-4 w-4" />
              <span>Chia sẻ ảnh đầu tiên lên TikTok</span>
            </button>

            {readyImagePaths.length > 1 && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleOpenTikTok('all')}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <Video className="h-4 w-4 text-red-700 dark:text-red-400" />
                <span>Chia sẻ All lên TikTok ({readyImagePaths.length} ảnh)</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* Article Title & Timestamp BELOW Action Panel */}
      <header className="mt-6 space-y-2.5">
        <h1
          onPointerDown={() => startHold(() => setCopySectionModal({ label: 'Tiêu đề', text: article.title }))}
          onPointerUp={cancelHold}
          onPointerLeave={cancelHold}
          onContextMenu={(e) => {
            e.preventDefault();
            setCopySectionModal({ label: 'Tiêu đề', text: article.title });
          }}
          className="cursor-text text-2xl font-bold leading-tight text-slate-900 sm:text-3xl dark:text-slate-50"
          style={{ textWrap: 'balance' }}
        >
          {article.title}
        </h1>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">
            {article.publishedAt > 0 ? 'Đăng' : 'Lưu'} {formatDateTime(displayTs)} ({formatRelativeTime(displayTs)})
          </span>
        </div>

        <p className="text-[11px] text-slate-400 dark:text-slate-500">
          Mẹo: Nhấn giữ tiêu đề, sapo hoặc đoạn văn để mở menu sao chép nhanh · Chạm ảnh để phóng to
        </p>
      </header>

      {/* Cover Image with Floating "Tải ảnh #1" */}
      {imageCount > 0 && (
        <div className="relative mt-6 overflow-hidden rounded-2xl bg-slate-100 dark:bg-slate-800">
          <img
            src={getRawFileUrl(article.localImagePaths[0])}
            alt={article.title}
            referrerPolicy="no-referrer"
            onClick={() => setLightboxIndex(0)}
            onPointerDown={() => startHold(() => setImageActionIndex(0))}
            onPointerUp={cancelHold}
            onPointerLeave={cancelHold}
            onContextMenu={(e) => {
              e.preventDefault();
              setImageActionIndex(0);
            }}
            className="max-h-[460px] w-full cursor-pointer object-cover"
          />
          <button
            type="button"
            onClick={handleDownloadFirstImage}
            className="absolute right-3 bottom-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-black/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm hover:bg-black/90"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Tải ảnh #1</span>
          </button>
        </div>
      )}

      {/* Editorial Body */}
      <div
        className="font-serif-editorial mt-6 space-y-5 text-slate-800 dark:text-slate-200"
        style={{ fontSize: `${fontScale}rem`, lineHeight: 1.75 }}
      >
        {article.sapo && (
          <p
            onPointerDown={() => startHold(() => setCopySectionModal({ label: 'Tóm tắt (Sapo)', text: article.sapo }))}
            onPointerUp={cancelHold}
            onPointerLeave={cancelHold}
            onContextMenu={(e) => {
              e.preventDefault();
              setCopySectionModal({ label: 'Tóm tắt (Sapo)', text: article.sapo });
            }}
            className="cursor-text font-bold text-slate-900 dark:text-slate-100"
          >
            {article.sapo}
          </p>
        )}

        {paragraphs.map((para, idx) => (
          <p
            key={idx}
            onPointerDown={() => startHold(() => setCopySectionModal({ label: `Đoạn ${idx + 1}`, text: para }))}
            onPointerUp={cancelHold}
            onPointerLeave={cancelHold}
            onContextMenu={(e) => {
              e.preventDefault();
              setCopySectionModal({ label: `Đoạn ${idx + 1}`, text: para });
            }}
            className="cursor-text"
          >
            {para}
          </p>
        ))}
      </div>

      {/* Image Gallery */}
      {imageCount > 0 && (
        <section className="mt-8 border-t border-slate-200 pt-6 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <ImageIcon className="h-4 w-4 text-slate-500" />
              <span>Hình ảnh trong bài ({imageCount})</span>
            </h2>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleDownloadSmartImages}
              className="text-xs font-semibold text-red-700 hover:underline dark:text-red-400"
            >
              {hasAllOnDevice ? `Đã tải đủ (${imageCount})` : 'Tải tất cả'}
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {article.localImagePaths.map((relPath, idx) => (
              <div
                key={relPath}
                className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-800"
              >
                <img
                  src={getRawFileUrl(relPath)}
                  alt={`Ảnh ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  onClick={() => setLightboxIndex(idx)}
                  onPointerDown={() => startHold(() => setImageActionIndex(idx))}
                  onPointerUp={cancelHold}
                  onPointerLeave={cancelHold}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setImageActionIndex(idx);
                  }}
                  className="h-full w-full cursor-pointer object-cover"
                />
                <button
                  type="button"
                  onClick={async (e) => {
                    e.stopPropagation();
                    try {
                      await handleDownloadOneByIndex(idx);
                      onNotify('success', `Đã tải ảnh #${idx + 1}`);
                    } catch {
                      onNotify('error', 'Không thể tải ảnh');
                    }
                  }}
                  aria-label={`Tải ảnh ${idx + 1}`}
                  className="absolute right-2 bottom-2 flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg bg-black/70 text-white hover:bg-black/90"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Bottom Utility Actions */}
      <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
        <button
          type="button"
          onClick={handleCopyFull}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <Copy className="h-4 w-4" />
          <span>Copy hết</span>
        </button>

        <button
          type="button"
          onClick={() => {
            exportTextFile(`${article.articleTag}.txt`, buildArticleTxtExport(article));
            onNotify('success', `Đã xuất tệp ${article.articleTag}.txt`);
          }}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <FileText className="h-4 w-4" />
          <span>Lưu .txt</span>
        </button>

        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <ExternalLink className="h-4 w-4" />
          <span>Mở bài gốc</span>
        </a>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setShowDeleteConfirm(false)}
        >
          <div
            className="w-full max-w-sm rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-2xl dark:bg-slate-900 dark:border dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Xác nhận xóa bài viết
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Xóa bài viết này khỏi kho lưu trữ và dọn sạch tệp .txt cùng ảnh trong result/?
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="min-h-[44px] flex-1 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShowDeleteConfirm(false);
                  await onDeleteArticle(article.id);
                  onBack();
                }}
                className="min-h-[44px] flex-1 rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800"
              >
                Xóa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TikTok Post Studio Modal */}
      {tikTokInitialMode !== null && (
        <TikTokPostModal
          article={article}
          initialMode={tikTokInitialMode}
          onClose={() => setTikTokInitialMode(null)}
          onNotify={onNotify}
        />
      )}

      {/* Long-Press Text Copy Options Modal */}
      {copySectionModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setCopySectionModal(null)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-2xl dark:bg-slate-900 dark:border dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Tùy chọn sao chép
            </h3>
            <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
              {copySectionModal.label}: {copySectionModal.text}
            </p>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={async () => {
                  await copyTextToClipboard(buildFullArticleText(article));
                  setCopySectionModal(null);
                  onNotify('success', 'Đã copy hết nội dung bài viết');
                }}
                className="min-h-[44px] w-full rounded-xl bg-red-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-800"
              >
                Copy hết nội dung bài viết
              </button>
              <button
                type="button"
                onClick={async () => {
                  await copyTextToClipboard(copySectionModal.text);
                  setCopySectionModal(null);
                  onNotify('success', `Đã copy ${copySectionModal.label.toLowerCase()}`);
                }}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                Chỉ copy phần này ({copySectionModal.label})
              </button>
              <button
                type="button"
                onClick={async () => {
                  await copyTextToClipboard(buildArticleTxtExport(article));
                  setCopySectionModal(null);
                  onNotify('success', 'Đã copy toàn bộ nội dung kèm [IMAGE_URLS]');
                }}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Copy hết kèm URL ảnh (.txt)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Long-Press Image Context Modal */}
      {imageActionIndex !== null && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setImageActionIndex(null)}
        >
          <div
            className="w-full max-w-sm rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-2xl dark:bg-slate-900 dark:border dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Tùy chọn hình ảnh #{imageActionIndex + 1}
            </h3>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={async () => {
                  const idx = imageActionIndex;
                  setImageActionIndex(null);
                  try {
                    await handleDownloadOneByIndex(idx);
                    onNotify('success', `Đã tải ảnh #${idx + 1}`);
                  } catch {
                    onNotify('error', 'Không thể tải ảnh');
                  }
                }}
                className="min-h-[44px] w-full rounded-xl bg-red-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-800"
              >
                Tải ảnh về máy
              </button>
              <button
                type="button"
                onClick={() => {
                  const idx = imageActionIndex;
                  setImageActionIndex(null);
                  setLightboxIndex(idx);
                }}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-100"
              >
                Xem ảnh phóng to
              </button>
              {article.imageUrls[imageActionIndex] && (
                <button
                  type="button"
                  onClick={async () => {
                    const url = article.imageUrls[imageActionIndex];
                    setImageActionIndex(null);
                    await copyTextToClipboard(url);
                    onNotify('success', 'Đã sao chép URL ảnh gốc');
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Sao chép URL ảnh
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Lightbox */}
      {lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-black/95 p-4 text-white"
          onClick={() => setLightboxIndex(null)}
        >
          <div className="flex w-full max-w-4xl items-center justify-between pt-safe" onClick={(e) => e.stopPropagation()}>
            <span className="text-sm font-mono-data tabular-nums">
              {lightboxIndex + 1} / {imageCount}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await handleDownloadOneByIndex(lightboxIndex);
                    onNotify('success', `Đã tải ảnh #${lightboxIndex + 1}`);
                  } catch {
                    onNotify('error', 'Không thể tải ảnh');
                  }
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25"
              >
                <Download className="h-4 w-4" />
                <span>Tải ảnh</span>
              </button>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Đóng trình xem ảnh"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-white/15 hover:bg-white/25"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="relative flex w-full max-w-5xl flex-1 items-center justify-center" onClick={(e) => e.stopPropagation()}>
            {imageCount > 1 && (
              <button
                type="button"
                onClick={() => setLightboxIndex((lightboxIndex - 1 + imageCount) % imageCount)}
                aria-label="Ảnh trước"
                className="absolute left-2 z-10 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/60 hover:bg-black/80"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
            )}
            <img
              src={getRawFileUrl(article.localImagePaths[lightboxIndex])}
              alt={`Ảnh ${lightboxIndex + 1}`}
              referrerPolicy="no-referrer"
              className="max-h-[80vh] max-w-full rounded-lg object-contain"
            />
            {imageCount > 1 && (
              <button
                type="button"
                onClick={() => setLightboxIndex((lightboxIndex + 1) % imageCount)}
                aria-label="Ảnh tiếp theo"
                className="absolute right-2 z-10 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/60 hover:bg-black/80"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            )}
          </div>
          <div className="pb-safe text-xs text-white/60">Chạm ra ngoài để đóng</div>
        </div>
      )}
    </div>
  );
};

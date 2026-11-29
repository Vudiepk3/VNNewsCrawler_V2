import React from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Check, X } from 'lucide-react';
import { getTodayDayKey, getYesterdayDayKey } from '../shared/categoryCatalog';

interface Props {
  selectedDate: string;
  dateEntries: { dayKey: string; label: string; count: number }[];
  totalArticles: number;
  onSelectDate: (dayKey: string) => void;
  onClose: () => void;
}

export const LibraryDateFilterModal: React.FC<Props> = ({
  selectedDate,
  dateEntries,
  totalArticles,
  onSelectDate,
  onClose,
}) => {
  const todayKey = getTodayDayKey();
  const yesterdayKey = getYesterdayDayKey();
  const todayCount = dateEntries.find((d) => d.dayKey === todayKey)?.count || 0;
  const yesterdayCount = dateEntries.find((d) => d.dayKey === yesterdayKey)?.count || 0;

  const choose = (key: string) => {
    onSelectDate(key);
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="date-filter-title"
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl dark:border dark:border-slate-800 dark:bg-slate-900"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-slate-100 px-5 pt-4 pb-3 dark:border-slate-800">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-red-700 dark:text-red-400" />
              <h3 id="date-filter-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Lọc bài viết theo ngày đăng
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
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Quick date presets */}
          <div className="space-y-1.5">
            {[
              { key: 'all', label: 'Tất cả bài viết', count: totalArticles },
              { key: todayKey, label: `Hôm nay (${todayKey.split('-').reverse().join('/')})`, count: todayCount },
              { key: yesterdayKey, label: `Hôm qua (${yesterdayKey.split('-').reverse().join('/')})`, count: yesterdayCount },
            ].map((item) => {
              const active = selectedDate === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => choose(item.key)}
                  className={`flex min-h-[42px] w-full items-center justify-between rounded-xl border px-3.5 py-2 text-left text-sm transition-colors ${
                    active
                      ? 'border-red-700 bg-red-50 font-semibold text-red-900 dark:border-red-500 dark:bg-red-950/40 dark:text-red-100'
                      : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-200'
                  }`}
                >
                  <span>{item.label}</span>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-white/80 px-2 py-0.5 text-xs font-mono-data font-semibold text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                      {item.count}
                    </span>
                    {active && <Check className="h-4 w-4 text-red-700 dark:text-red-400" />}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Calendar input */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-950/50">
            <label
              htmlFor="library-calendar-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Chọn ngày cụ thể trên lịch
            </label>
            <input
              id="library-calendar-input"
              type="date"
              value={selectedDate !== 'all' ? selectedDate : todayKey}
              onChange={(e) => {
                if (e.target.value) choose(e.target.value);
              }}
              className="mt-2 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-red-700 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          {/* Dates with articles */}
          {dateEntries.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Các ngày có bài viết ({dateEntries.length})
              </h4>
              <div className="space-y-1.5">
                {dateEntries.map((entry) => {
                  const active = selectedDate === entry.dayKey;
                  return (
                    <button
                      key={entry.dayKey}
                      type="button"
                      onClick={() => choose(entry.dayKey)}
                      className={`flex min-h-[40px] w-full items-center justify-between rounded-xl border px-3 py-1.5 text-xs transition-colors ${
                        active
                          ? 'border-red-700 bg-red-50 font-semibold text-red-900 dark:border-red-500 dark:bg-red-950/40 dark:text-red-100'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      <span className="font-mono-data">{entry.label}</span>
                      <span className="font-mono-data font-semibold text-slate-500 dark:text-slate-400">
                        {entry.count} bài
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

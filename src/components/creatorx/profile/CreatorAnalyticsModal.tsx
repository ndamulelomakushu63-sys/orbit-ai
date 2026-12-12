import React, { useState, useMemo } from 'react';
import { X } from 'lucide-react';
import { CreatorVideo } from '../../../types';
import { useCreatorX } from '../../../services/creatorxState';
import { formatCurrency } from '../../../utils/formatCurrency';

interface CreatorAnalyticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  creatorVideos: CreatorVideo[];
  followersCount: number;
}

type DateRange = '7d' | '28d' | '90d';

export const CreatorAnalyticsModal: React.FC<CreatorAnalyticsModalProps> = ({
  isOpen,
  onClose,
  creatorVideos,
  followersCount
}) => {
  const { monetizationData, profileVisits } = useCreatorX();
  const [dateRange, setDateRange] = useState<DateRange>('28d');

  const realVideos = useMemo(() => creatorVideos.filter((v) => !v.isSample), [creatorVideos]);

  // Core Metrics derived strictly from creator's videos and monetization ledger
  const totalViews = useMemo(() => {
    return realVideos.reduce((acc, v) => acc + (v.viewsCount || 0), 0);
  }, [realVideos]);

  const totalLikes = useMemo(() => {
    return realVideos.reduce((acc, v) => acc + (v.likesCount || 0), 0);
  }, [realVideos]);

  const totalComments = useMemo(() => {
    return realVideos.reduce((acc, v) => acc + (v.commentsCount || 0), 0);
  }, [realVideos]);

  const totalShares = useMemo(() => {
    return realVideos.reduce((acc, v) => acc + (v.sharesCount || 0), 0);
  }, [realVideos]);

  const engagementRate = useMemo(() => {
    if (totalViews === 0) return '0.0%';
    const rate = ((totalLikes + totalComments + totalShares) / totalViews) * 100;
    return `${rate.toFixed(1)}%`;
  }, [totalViews, totalLikes, totalComments, totalShares]);

  const estimatedEarnings = monetizationData.verifiedEarnings || 0;

  const rangeDaysCount = dateRange === '7d' ? 7 : dateRange === '28d' ? 28 : 90;

  // Daily Chart Points from actual published video dates within selected range
  const chartPoints = useMemo(() => {
    const barCount = dateRange === '7d' ? 7 : 14;
    const stepDays = Math.max(1, Math.round(rangeDaysCount / barCount));
    const points: Array<{ label: string; value: number }> = [];
    const now = Date.now();

    for (let i = barCount - 1; i >= 0; i--) {
      const bucketEnd = new Date(now - i * stepDays * 86400000);
      const bucketStart = new Date(bucketEnd.getTime() - stepDays * 86400000);
      const dateStr = bucketEnd.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const bucketViews = realVideos.reduce((sum, v) => {
        const created = new Date(v.createdAt).getTime();
        if (created >= bucketStart.getTime() && created <= bucketEnd.getTime()) {
          return sum + (v.viewsCount || 0);
        }
        return sum;
      }, 0);
      points.push({ label: dateStr, value: bucketViews });
    }
    return points;
  }, [realVideos, dateRange, rangeDaysCount]);

  const maxChartValue = useMemo(() => {
    if (chartPoints.length === 0) return 0;
    return Math.max(...chartPoints.map(p => p.value), 0);
  }, [chartPoints]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4 select-none animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white rounded-t-2xl sm:rounded-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-neutral-200 font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-neutral-100 bg-white shrink-0">
          <div className="min-w-0 pr-2">
            <h2 className="text-base sm:text-lg font-semibold tracking-tight text-black">
              Creator Analytics
            </h2>
            <p className="text-xs text-neutral-900 mt-0.5 truncate">
              Performance at a glance
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-black hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>

        {/* Time Selector */}
        <div className="px-4 sm:px-6 bg-white border-b border-neutral-100 flex items-center justify-between gap-3 shrink-0 text-xs">
          <span className="font-medium text-neutral-900 shrink-0">Time period</span>
          <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
            {(['7d', '28d', '90d'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setDateRange(r)}
                className={`py-3 min-h-[44px] text-xs cursor-pointer transition-colors whitespace-nowrap border-b-2 ${
                  dateRange === r
                    ? 'text-blue-600 border-blue-600 font-semibold'
                    : 'text-neutral-900 border-transparent hover:text-black font-medium'
                }`}
              >
                {r === '7d' ? '7 Days' : r === '28d' ? '28 Days' : '90 Days'}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Analytics Body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden bg-white px-4 sm:px-6 py-5 space-y-6">

          {/* 6 Key Metrics */}
          <section className="space-y-3 pb-6 border-b border-neutral-100">
            <h3 className="text-xs font-medium text-neutral-900">
              Overview
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-5 gap-x-4">
              {/* 1. Video Views */}
              <div className="min-w-0">
                <p className="text-xs font-medium text-neutral-900">Video views</p>
                <p className="text-xl sm:text-2xl font-semibold tabular-nums tracking-tight text-black mt-1">
                  {totalViews.toLocaleString()}
                </p>
                <p className="text-xs text-neutral-900 mt-0.5 tabular-nums">
                  {realVideos.length} {realVideos.length === 1 ? 'video' : 'videos'} published
                </p>
              </div>

              {/* 2. Profile Visits */}
              <div className="min-w-0">
                <p className="text-xs font-medium text-neutral-900">Profile visits</p>
                <p className="text-xl sm:text-2xl font-semibold tabular-nums tracking-tight text-black mt-1">
                  {profileVisits.toLocaleString()}
                </p>
                <p className="text-xs text-neutral-900 mt-0.5">
                  Total profile visits
                </p>
              </div>

              {/* 3. Followers */}
              <div className="min-w-0">
                <p className="text-xs font-medium text-neutral-900">Followers</p>
                <p className="text-xl sm:text-2xl font-semibold tabular-nums tracking-tight text-black mt-1">
                  {followersCount.toLocaleString()}
                </p>
                <p className="text-xs text-neutral-900 mt-0.5">
                  Total audience
                </p>
              </div>

              {/* 4. Total Likes */}
              <div className="min-w-0">
                <p className="text-xs font-medium text-neutral-900">Total likes</p>
                <p className="text-xl sm:text-2xl font-semibold tabular-nums tracking-tight text-black mt-1">
                  {totalLikes.toLocaleString()}
                </p>
                <p className="text-xs text-neutral-900 mt-0.5 tabular-nums">
                  {totalComments} comments · {totalShares} shares
                </p>
              </div>

              {/* 5. Engagement */}
              <div className="min-w-0">
                <p className="text-xs font-medium text-neutral-900">Engagement</p>
                <p className="text-xl sm:text-2xl font-semibold tabular-nums tracking-tight text-blue-600 mt-1">
                  {engagementRate}
                </p>
                <p className="text-xs text-neutral-900 mt-0.5">
                  Likes, comments &amp; shares
                </p>
              </div>

              {/* 6. Earnings */}
              <div className="min-w-0">
                <p className="text-xs font-medium text-neutral-900">Total earnings</p>
                <p className="text-xl sm:text-2xl font-semibold tabular-nums tracking-tight text-black mt-1 truncate">
                  {formatCurrency(estimatedEarnings)}
                </p>
                <p className="text-xs text-neutral-900 mt-0.5">
                  Tournaments &amp; rewards
                </p>
              </div>
            </div>
          </section>

          {/* Video Views Graph */}
          <section className="space-y-3 pb-6 border-b border-neutral-100">
            <div className="flex items-baseline justify-between">
              <h3 className="text-xs font-medium text-neutral-900">
                Daily views trend
              </h3>
              <span className="text-xs tabular-nums font-medium text-neutral-900">
                Peak: {maxChartValue.toLocaleString()} views
              </span>
            </div>

            <div className="h-32 flex items-end gap-1.5 sm:gap-2 pt-3 pb-1">
              {chartPoints.map((pt, idx) => {
                const heightPct = maxChartValue > 0 && pt.value > 0
                  ? Math.max(8, Math.round((pt.value / maxChartValue) * 100))
                  : 3;
                return (
                  <div key={idx} className="flex-1 flex flex-col items-center h-full justify-end group">
                    <div
                      className={`w-full rounded-t transition-all ${
                        pt.value > 0 ? 'bg-blue-600/85 group-hover:bg-blue-600' : 'bg-neutral-100'
                      }`}
                      style={{ height: `${heightPct}%` }}
                      title={`${pt.label}: ${pt.value} views`}
                    />
                    <span className="text-[11px] text-neutral-900 tabular-nums mt-1.5 truncate max-w-full hidden sm:block">
                      {pt.label.split(' ')[0]}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Content Performance */}
          <section className="space-y-2">
            <h3 className="text-xs font-medium text-neutral-900">
              Top video performance
            </h3>

            {realVideos.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-xs text-neutral-900">
                  No videos published yet. Create your first video to track individual performance.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {realVideos.slice(0, 5).map((v) => (
                  <div key={v.id} className="py-3.5 flex items-center justify-between gap-3 text-xs">
                    <div className="flex-1 min-w-0 pr-2">
                      <p className="text-[13px] font-medium text-black truncate">{v.caption || 'Video Drop'}</p>
                      <p className="text-xs text-neutral-900 tabular-nums mt-0.5">
                        {v.viewsCount.toLocaleString()} views · {v.likesCount.toLocaleString()} likes
                      </p>
                    </div>
                    <span className="tabular-nums font-semibold text-black shrink-0">
                      {v.viewsCount > 0 ? `${(((v.likesCount + v.commentsCount) / v.viewsCount) * 100).toFixed(1)}%` : '0%'} eng
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

        </div>
      </div>
    </div>
  );
};

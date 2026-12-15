"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, Repeat2, Users } from "lucide-react";
import { isFirebaseConfigured } from "@/app/lib/firebase";
import { loadVisitStats, type VisitStats } from "@/app/lib/visitStats";

const numberFormat = new Intl.NumberFormat("vi-VN");

function formatCount(value: number): string {
  return numberFormat.format(value);
}

function formatRate(rate: number | null): string {
  if (rate === null) return "—";
  return `${Math.round(rate * 100)}%`;
}

export default function AdminAnalytics() {
  const [stats, setStats] = useState<VisitStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    loadVisitStats()
      .then((next) => {
        if (!cancelled) setStats(next);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!isFirebaseConfigured()) return null;

  const peak = Math.max(1, ...(stats?.series.map((point) => point.views) ?? [1]));

  return (
    <section className="mb-8" aria-labelledby="admin-analytics-heading">
      <h2 id="admin-analytics-heading" className="sr-only">
        Thống kê truy cập
      </h2>

      {failed ? (
        <p className="text-sm text-ink-light">Không tải được thống kê.</p>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard
              icon={Eye}
              label="Lượt xem 7 ngày"
              value={loading || !stats ? null : formatCount(stats.views7)}
            />
            <StatCard
              icon={Eye}
              label="Lượt xem 28 ngày"
              value={loading || !stats ? null : formatCount(stats.views28)}
            />
            <StatCard
              icon={Users}
              label="Khách 7 ngày"
              value={loading || !stats ? null : formatCount(stats.visitors7)}
            />
            <StatCard
              icon={Repeat2}
              label="Khách quay lại"
              value={loading || !stats ? null : formatRate(stats.returningRate)}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-3">
            <div className="lg:col-span-3 rounded-2xl bg-surface border border-border p-5 shadow-card">
              <h3 className="text-xs font-semibold text-ink uppercase tracking-wider mb-4">
                14 ngày
              </h3>
              <div className="flex items-end gap-1.5 h-28">
                {(stats?.series ?? Array.from({ length: 14 }, (_, index) => ({
                  day: String(index),
                  label: "",
                  views: 0,
                }))).map((point) => (
                  <div
                    key={point.day}
                    className="flex-1 min-w-0 h-full flex flex-col justify-end"
                    aria-label={point.label ? `${point.day}: ${point.views}` : undefined}
                  >
                    <div className="flex-1 flex items-end min-h-0">
                      <div
                        className={`w-full rounded-md bg-accent ${loading ? "animate-pulse opacity-40" : ""}`}
                        style={{
                          height: point.views === 0 ? "0%" : `${Math.max(8, (point.views / peak) * 100)}%`,
                        }}
                      />
                    </div>
                    <span className="mt-2 text-[10px] leading-none font-mono text-ink-muted tabular-nums">
                      {point.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-2 rounded-2xl bg-surface border border-border p-5 shadow-card">
              <h3 className="text-xs font-semibold text-ink uppercase tracking-wider mb-4">
                Trang được xem
              </h3>
              {stats && stats.topPages.length > 0 ? (
                <ol className="space-y-2.5">
                  {stats.topPages.map((page) => (
                    <li key={page.path} className="flex items-baseline justify-between gap-3">
                      <Link
                        href={page.path}
                        className="min-w-0 truncate text-sm text-ink hover:text-accent transition-colors"
                      >
                        {page.path}
                      </Link>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                        {formatCount(page.views)}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                !loading && <p className="text-sm text-ink-muted">Chưa có lượt xem</p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Eye;
  label: string;
  value: string | null;
}) {
  return (
    <div className="rounded-2xl bg-surface border border-border p-4 shadow-card">
      <div className="flex items-center gap-2 text-ink-muted mb-3">
        <Icon className="w-4 h-4" aria-hidden />
        <span className="text-[11px] font-semibold uppercase tracking-wider">{label}</span>
      </div>
      <p className="text-2xl font-extrabold tracking-tight tabular-nums text-ink">
        {value === null ? <span className="inline-block h-7 w-16 rounded-md bg-card animate-pulse" /> : value}
      </p>
    </div>
  );
}

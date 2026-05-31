"use client";

import { useState, useEffect, use, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { api, type MonitorResponse, type CheckResponse, type AlertResponse } from "@/lib/api";
import { getAccessToken } from "@/lib/auth";
import StatusBadge from "@/components/StatusBadge/StatusBadge";
import styles from "./monitor.module.css";

function formatTime(dateStr: string): string {
  return new Date(dateStr).toLocaleString();
}

function calcUptime(checks: CheckResponse[]): string {
  if (checks.length === 0) return "—";
  const up = checks.filter((c) => c.status === "up").length;
  return ((up / checks.length) * 100).toFixed(1) + "%";
}

function calcAvgResponseTime(checks: CheckResponse[]): string {
  const valid = checks.filter((c) => c.response_time_ms !== null);
  if (valid.length === 0) return "—";
  const sum = valid.reduce((acc, c) => acc + (c.response_time_ms as number), 0);
  return Math.round(sum / valid.length) + "ms";
}

export default function MonitorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [monitor, setMonitor] = useState<MonitorResponse | null>(null);
  const [checks, setChecks] = useState<CheckResponse[]>([]);
  const [alerts, setAlerts] = useState<AlertResponse[]>([]);
  const [liveStatus, setLiveStatus] = useState<"up" | "down" | null>(null);
  const [checksPage, setChecksPage] = useState(1);
  const [checksPagination, setChecksPagination] = useState<{
    total: number;
    page: number;
    limit: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const fetchChecks = useCallback(
    async (page: number) => {
      try {
        const res = await api.checks.list(id, { page, limit: 20 });
        setChecks(res.data);
        setChecksPagination(res.pagination);
      } catch {
        // ignore — checks show stale data
      }
    },
    [id]
  );

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const [monitorData, checksData, alertsData] = await Promise.all([
          api.monitors.get(id),
          api.checks.list(id, { page: 1, limit: 20 }),
          api.alerts.list(id),
        ]);

        if (cancelled) return;

        setMonitor(monitorData);
        setChecks(checksData.data);
        setChecksPagination(checksData.pagination);
        setAlerts(alertsData.data);
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load monitor");
        setLoading(false);
        return;
      }

      const token = getAccessToken();
      if (!token) return;

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const response = await fetch(`/api/monitors/${id}/stream`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });

        if (!response.body) return;

        const reader = response.body.getReader();
        const decoder = new TextDecoder();

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const text = decoder.decode(value, { stream: true });
          const lines = text.split("\n");

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              try {
                const data = JSON.parse(line.slice(6));
                if (data.status === "up" || data.status === "down") {
                  if (!cancelled) {
                    setLiveStatus(data.status);
                    fetchChecks(1);
                  }
                }
              } catch {
                // ignore malformed SSE data
              }
            }
          }
        }
      } catch (err: unknown) {
        if (!cancelled && err instanceof Error && err.name !== "AbortError") {
          console.error("SSE error:", err);
        }
      }
    }

    init();

    return () => {
      cancelled = true;
      abortRef.current?.abort();
    };
  }, [id, fetchChecks]);

  async function handleResolve(alertId: string) {
    setAlerts((prev) =>
      prev.map((a) =>
        a.id === alertId ? { ...a, resolved_at: new Date().toISOString() } : a
      )
    );

    try {
      await api.alerts.resolve(id, alertId);
    } catch {
      // refresh alerts on failure
      try {
        const res = await api.alerts.list(id);
        setAlerts(res.data);
      } catch {
        // ignore
      }
    }
  }

  async function handlePageChange(page: number) {
    setChecksPage(page);
    await fetchChecks(page);
  }

  if (loading) {
    return <div className={styles.loading}>Loading monitor...</div>;
  }

  if (error || !monitor) {
    return <div className={styles.error}>{error || "Monitor not found"}</div>;
  }

  const totalPages = checksPagination
    ? Math.ceil(checksPagination.total / checksPagination.limit)
    : 0;

  return (
    <div className={styles.page}>
      <button className={styles.backBtn} onClick={() => router.push("/dashboard")}>
        ← Back to dashboard
      </button>

      <div className={styles.monitorHeader}>
        <div>
          <h1 className={styles.monitorTitle}>{monitor.name}</h1>
          <div className={styles.monitorUrl}>{monitor.url}</div>
          {checks.length > 0 && (
            <div className={styles.lastChecked}>
              Last checked: {formatTime(checks[0].checked_at)}
            </div>
          )}
        </div>
        <StatusBadge
          status={
            liveStatus ?? (monitor.is_active ? "up" : "down")
          }
        />
      </div>

      <div className={styles.statsRow}>
        <div className={styles.statCard}>
          <div className={styles.statLabel}>Uptime</div>
          <div className={styles.statValue}>{calcUptime(checks)}</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statLabel}>Avg response</div>
          <div className={styles.statValue}>{calcAvgResponseTime(checks)}</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statLabel}>Check interval</div>
          <div className={styles.statValue}>{monitor.check_interval_seconds}s</div>
        </div>
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Recent Checks</h2>
        {checks.length === 0 ? (
          <div className={styles.noAlerts}>No checks recorded yet</div>
        ) : (
          <>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.th}>Status</th>
                  <th className={styles.th}>Response Time</th>
                  <th className={styles.th}>Status Code</th>
                  <th className={styles.th}>Time</th>
                </tr>
              </thead>
              <tbody>
                {checks.map((c) => (
                  <tr key={c.id}>
                    <td className={styles.td}>
                      <StatusBadge status={c.status} />
                    </td>
                    <td className={styles.td}>
                      {c.response_time_ms !== null
                        ? `${c.response_time_ms}ms`
                        : "—"}
                    </td>
                    <td className={styles.td}>
                      {c.status_code_received ?? "—"}
                    </td>
                    <td className={styles.td}>{formatTime(c.checked_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {totalPages > 1 && (
              <div className={styles.pagination}>
                <button
                  className={styles.pageBtn}
                  disabled={checksPage <= 1}
                  onClick={() => handlePageChange(checksPage - 1)}
                >
                  Prev
                </button>
                <span>
                  Page {checksPage} of {totalPages}
                </span>
                <button
                  className={styles.pageBtn}
                  disabled={checksPage >= totalPages}
                  onClick={() => handlePageChange(checksPage + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Alerts</h2>
        {alerts.length === 0 ? (
          <div className={styles.noAlerts}>No alerts</div>
        ) : (
          alerts.map((a) => (
            <div
              key={a.id}
              className={`${styles.alertItem} ${!a.resolved_at ? styles.active : ""}`}
            >
              <div>
                <div className={styles.alertTime}>{formatTime(a.triggered_at)}</div>
                <div className={styles.alertStatus}>
                  {a.resolved_at
                    ? `Resolved ${formatTime(a.resolved_at)}`
                    : "Active"}
                </div>
              </div>
              {!a.resolved_at && (
                <button
                  className={styles.resolveBtn}
                  onClick={() => handleResolve(a.id)}
                >
                  Resolve
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

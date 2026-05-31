"use client";

import { useState, useEffect, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api, type MonitorResponse } from "@/lib/api";
import StatusBadge from "@/components/StatusBadge/StatusBadge";
import styles from "./dashboard.module.css";

export default function DashboardPage() {
  const router = useRouter();

  const [monitors, setMonitors] = useState<MonitorResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [checkInterval, setCheckInterval] = useState(60);
  const [expectedStatus, setExpectedStatus] = useState(200);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createLoading, setCreateLoading] = useState(false);

  async function fetchMonitors() {
    try {
      const data = await api.monitors.list();
      setMonitors(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load monitors");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchMonitors();
  }, []);

  function resetCreateForm() {
    setName("");
    setUrl("");
    setCheckInterval(60);
    setExpectedStatus(200);
    setCreateError(null);
    setShowCreateForm(false);
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreateLoading(true);

    try {
      const created = await api.monitors.create({
        name,
        url,
        check_interval_seconds: checkInterval,
        expected_status_code: expectedStatus,
      });
      setMonitors((prev) => [created, ...prev]);
      resetCreateForm();
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Failed to create monitor"
      );
    } finally {
      setCreateLoading(false);
    }
  }

  async function handleToggle(id: string, current: boolean, e: React.MouseEvent) {
    e.stopPropagation();

    setMonitors((prev) =>
      prev.map((m) => (m.id === id ? { ...m, is_active: !current } : m))
    );

    try {
      await api.monitors.update(id, { is_active: !current });
    } catch {
      setMonitors((prev) =>
        prev.map((m) => (m.id === id ? { ...m, is_active: current } : m))
      );
    }
  }

  async function handleDelete(id: string, e: React.MouseEvent) {
    e.stopPropagation();

    if (!window.confirm("Are you sure you want to delete this monitor?")) return;

    const prev = monitors;
    setMonitors((prev) => prev.filter((m) => m.id !== id));

    try {
      await api.monitors.delete(id);
    } catch {
      try {
        const refreshed = await api.monitors.list();
        setMonitors(refreshed);
      } catch {
        // ignore — user will see stale state until refresh
      }
    }
  }

  function handleCardClick(id: string) {
    router.push(`/monitors/${id}`);
  }

  if (loading) {
    return <div className={styles.loading}>Loading monitors...</div>;
  }

  if (error) {
    return <div className={styles.error}>{error}</div>;
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Monitors</h1>
        <button
          className={styles.addBtn}
          onClick={() => setShowCreateForm((v) => !v)}
        >
          {showCreateForm ? "Cancel" : "Add Monitor"}
        </button>
      </div>

      {showCreateForm && (
        <div className={styles.formCard}>
          <div className={styles.formTitle}>New Monitor</div>
          {createError && <div className={styles.error}>{createError}</div>}
          <form onSubmit={handleCreate}>
            <div className={styles.formGrid}>
              <div className={styles.field}>
                <label className={styles.label}>Name</label>
                <input
                  className={styles.input}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="My API"
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>URL</label>
                <input
                  className={styles.input}
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  required
                  placeholder="https://example.com/health"
                  type="url"
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>
                  Check interval (seconds)
                </label>
                <input
                  className={styles.input}
                  value={checkInterval}
                  onChange={(e) => setCheckInterval(Number(e.target.value))}
                  type="number"
                  min={10}
                  max={86400}
                  required
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>Expected status code</label>
                <input
                  className={styles.input}
                  value={expectedStatus}
                  onChange={(e) => setExpectedStatus(Number(e.target.value))}
                  type="number"
                  min={100}
                  max={599}
                  required
                />
              </div>
            </div>
            <div className={styles.formActions}>
              <button
                className={styles.submitBtn}
                type="submit"
                disabled={createLoading}
              >
                {createLoading ? "Creating..." : "Create"}
              </button>
              <button
                className={styles.cancelBtn}
                type="button"
                onClick={resetCreateForm}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {monitors.length === 0 ? (
        <div className={styles.empty}>
          No monitors yet — add one to get started
        </div>
      ) : (
        <div className={styles.monitorList}>
          {monitors.map((m) => (
            <div
              key={m.id}
              className={styles.monitorCard}
              onClick={() => handleCardClick(m.id)}
            >
              <StatusBadge status="up" />
              <div className={styles.monitorInfo}>
                <div className={styles.monitorName}>{m.name}</div>
                <div className={styles.monitorUrl}>{m.url}</div>
                <div className={styles.monitorMeta}>
                  every {m.check_interval_seconds}s
                </div>
              </div>
              <div className={styles.monitorActions}>
                <button
                  className={`${styles.toggleBtn} ${
                    m.is_active ? styles.active : styles.inactive
                  }`}
                  onClick={(e) => handleToggle(m.id, m.is_active, e)}
                >
                  {m.is_active ? "Active" : "Paused"}
                </button>
                <button
                  className={styles.deleteBtn}
                  onClick={(e) => handleDelete(m.id, e)}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

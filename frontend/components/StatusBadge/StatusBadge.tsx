"use client";

import styles from "./StatusBadge.module.css";

interface StatusBadgeProps {
  status: "up" | "down";
}

export default function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span className={`${styles.badge} ${styles[status]}`}>
      <span className={styles.dot} />
      {status}
    </span>
  );
}

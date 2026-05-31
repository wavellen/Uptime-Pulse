"use client";

import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { getRefreshToken, clearTokens } from "@/lib/auth";
import styles from "./Navbar.module.css";

export default function Navbar() {
  const router = useRouter();

  async function handleLogout() {
    const refreshToken = getRefreshToken();
    if (refreshToken) {
      try {
        await api.auth.logout(refreshToken);
      } catch {
        // proceed with local cleanup regardless
      }
    }
    clearTokens();
    router.push("/login");
  }

  return (
    <nav className={styles.nav}>
      <span className={styles.brand}>API Monitor</span>
      <button className={styles.logoutBtn} onClick={handleLogout}>
        Logout
      </button>
    </nav>
  );
}

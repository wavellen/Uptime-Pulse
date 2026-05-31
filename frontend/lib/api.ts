const BASE = "";

export interface RegisterBody {
  email: string;
  username: string;
  password: string;
}

export interface LoginBody {
  email: string;
  password: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
}

export interface MonitorResponse {
  id: string;
  name: string;
  url: string;
  check_interval_seconds: number;
  expected_status_code: number;
  is_active: boolean;
  created_at: string;
}

export interface CreateMonitorBody {
  name: string;
  url: string;
  check_interval_seconds: number;
  expected_status_code: number;
}

export interface UpdateMonitorBody {
  name?: string;
  url?: string;
  check_interval_seconds?: number;
  expected_status_code?: number;
  is_active?: boolean;
}

export interface CheckResponse {
  id: string;
  status: "up" | "down";
  response_time_ms: number | null;
  failure_reason: string | null;
  status_code_received: number | null;
  checked_at: string;
}

export interface PaginatedChecks {
  data: CheckResponse[];
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
}

export interface AlertResponse {
  id: string;
  monitor_id: string;
  triggered_at: string;
  resolved_at: string | null;
}

export interface PaginatedAlerts {
  data: AlertResponse[];
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token =
    typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (res.status === 401) {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    window.location.href = "/login";
    throw new Error("Unauthorized");
  }

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.message || "Request failed");
  }

  return res.json();
}

export const api = {
  auth: {
    register: (body: RegisterBody) =>
      request("/api/auth/register", { method: "POST", body: JSON.stringify(body) }),
    login: (body: LoginBody) =>
      request<AuthResponse>("/api/auth/login", { method: "POST", body: JSON.stringify(body) }),
    logout: (refreshToken: string) =>
      request("/api/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken }) }),
  },
  monitors: {
    list: () => request<MonitorResponse[]>("/api/monitors"),
    get: (id: string) => request<MonitorResponse>(`/api/monitors/${id}`),
    create: (body: CreateMonitorBody) =>
      request<MonitorResponse>("/api/monitors", { method: "POST", body: JSON.stringify(body) }),
    update: (id: string, body: UpdateMonitorBody) =>
      request<MonitorResponse>(`/api/monitors/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    delete: (id: string) =>
      request(`/api/monitors/${id}`, { method: "DELETE" }),
  },
  checks: {
    list: (monitorId: string, params?: { page?: number; limit?: number }) => {
      const q = new URLSearchParams(
        params as Record<string, string>
      ).toString();
      return request<PaginatedChecks>(`/api/monitors/${monitorId}/checks?${q}`);
    },
  },
  alerts: {
    list: (monitorId: string) =>
      request<PaginatedAlerts>(`/api/monitors/${monitorId}/alerts`),
    resolve: (monitorId: string, alertId: string) =>
      request(`/api/monitors/${monitorId}/alerts/${alertId}`, {
        method: "PATCH",
      }),
  },
};

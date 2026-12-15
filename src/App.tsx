import { useCallback, useEffect, useState } from "react";
import type { UserSession } from "../shared/contracts.ts";
import {
  type MetaResponse,
  fetchMe,
  fetchMeta,
  logout,
} from "./lib/api.ts";
import { DoctorPage } from "./pages/DoctorPage.tsx";
import { LoginPage } from "./pages/LoginPage.tsx";
import { PatientPage } from "./pages/PatientPage.tsx";
import { ReceptionPage } from "./pages/ReceptionPage.tsx";

function getHomePathForRole(role: UserSession["role"]): string {
  if (role === "reception") return "/reception";
  if (role === "doctor") return "/doctor";
  return "/";
}

function navigateTo(path: string, replace = false): void {
  if (window.location.pathname === path) return;
  if (replace) {
    window.history.replaceState(null, "", path);
  } else {
    window.history.pushState(null, "", path);
  }
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function App() {
  const [pathname, setPathname] = useState<string>(
    () => window.location.pathname || "/",
  );
  const [user, setUser] = useState<UserSession | null>(null);
  const [meta, setMeta] = useState<MetaResponse>({
    clinicName: "ShifaCare Family Clinic, Islamabad",
    clinicToday: "2026-12-15",
    clinicNowIso: "2026-12-15T09:00:00+05:00",
    timezone: "Asia/Karachi",
    doctors: [],
  });
  const [bootstrapping, setBootstrapping] = useState(true);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname || "/");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        const [meResult, metaResult] = await Promise.allSettled([
          fetchMe(),
          fetchMeta(),
        ]);
        if (cancelled) return;

        if (metaResult.status === "fulfilled") {
          setMeta(metaResult.value);
        }
        if (meResult.status === "fulfilled" && meResult.value) {
          setUser(meResult.value.user);
        } else {
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setBootstrapping(false);
        }
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (bootstrapping) return;

    if (!user) {
      if (pathname !== "/login") {
        navigateTo("/login", true);
        setPathname("/login");
      }
      return;
    }

    const expectedPath = getHomePathForRole(user.role);
    if (pathname !== expectedPath) {
      navigateTo(expectedPath, true);
      setPathname(expectedPath);
    }
  }, [bootstrapping, user, pathname]);

  const handleLoginSuccess = useCallback((signedInUser: UserSession) => {
    setUser(signedInUser);
    const target = getHomePathForRole(signedInUser.role);
    navigateTo(target, false);
    setPathname(target);
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await logout();
    } finally {
      setUser(null);
      navigateTo("/login", false);
      setPathname("/login");
    }
  }, []);

  if (bootstrapping) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[var(--bg)] p-6">
        <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-3.5 text-sm font-medium text-[var(--text-primary)]">
          <span className="w-7 h-7 rounded-lg bg-[var(--ink-panel)] text-[var(--accent-bright)] flex items-center justify-center font-display font-bold text-sm">
            S
          </span>
          <span>Loading ShifaCare Clinic portal</span>
        </div>
      </div>
    );
  }

  if (!user || pathname === "/login") {
    return (
      <LoginPage
        clinicName={meta.clinicName}
        clinicToday={meta.clinicToday}
        onSuccess={handleLoginSuccess}
      />
    );
  }

  if (user.role === "reception") {
    return (
      <ReceptionPage
        clinicName={meta.clinicName}
        clinicToday={meta.clinicToday}
        doctors={meta.doctors}
        user={user}
        onLogout={() => void handleLogout()}
      />
    );
  }

  if (user.role === "doctor") {
    return (
      <DoctorPage
        clinicName={meta.clinicName}
        clinicToday={meta.clinicToday}
        user={user}
        onLogout={() => void handleLogout()}
      />
    );
  }

  return (
    <PatientPage
      clinicName={meta.clinicName}
      clinicToday={meta.clinicToday}
      doctors={meta.doctors}
      user={user}
      onLogout={() => void handleLogout()}
    />
  );
}

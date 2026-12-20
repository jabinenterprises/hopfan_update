import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, isMockApi } from "../api/client";

export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  roles: string[];
}

// Set to true to re-enable login authentication for the admin panel.
export const ADMIN_AUTH_ENABLED = false;

interface SessionValue {
  signedIn: boolean;
  isAdmin: boolean;
  loading: boolean;
  user: AdminUser | null;
  login: (email: string, password: string) => Promise<AdminUser>;
  enterDemo: () => void;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function AdminSessionProvider({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState(false);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(ADMIN_AUTH_ENABLED);

  const isAdmin = Boolean(user && user.roles?.includes("admin"));

  useEffect(() => {
    if (!ADMIN_AUTH_ENABLED) {
      setLoading(false);
      return;
    }

    if (!isMockApi) {
      api
        .getMe()
        .then((userData) => {
          if (userData) {
            setUser(userData);
            setSignedIn(true);
          }
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (email: string, password: string) => {
    const result = await api.login(email, password);
    setUser(result.user);
    setSignedIn(true);
    return result.user;
  };

  const logout = async () => {
    try {
      await api.logout();
    } catch {}
    setUser(null);
    setSignedIn(false);
  };

  return (
    <SessionContext.Provider
      value={{
        signedIn,
        isAdmin,
        loading,
        user,
        login,
        enterDemo: () => {
          if (isMockApi) {
            setUser({ id: "mock-admin", email: "admin@hopfan.org", displayName: "Demo Admin", roles: ["admin"] });
            setSignedIn(true);
          }
        },
        logout,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useAdminSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useAdminSession must be used inside AdminSessionProvider.");
  return value;
}

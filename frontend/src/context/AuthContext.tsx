import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { TOKEN_STORAGE } from "@/services/api";
import { authApi } from "@/services/himsApi";
import { User, UserRole } from "@/types";

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<User>;
  register: (payload: {
    username: string;
    email: string;
    full_name: string;
    phone?: string;
    password: string;
  }) => Promise<User>;
  loginWithGoogle: (credential: string) => Promise<{ user: User; isNewUser: boolean }>;
  logout: () => Promise<void>;
  hasRole: (...roles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const raw = localStorage.getItem(TOKEN_STORAGE.USER);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as User;
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    return Boolean(localStorage.getItem(TOKEN_STORAGE.ACCESS));
  });

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_STORAGE.ACCESS);
    if (!token) {
      setIsLoading(false);
      return;
    }
    authApi
      .me()
      .then((me) => {
        setUser(me);
        localStorage.setItem(TOKEN_STORAGE.USER, JSON.stringify(me));
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_STORAGE.ACCESS);
        localStorage.removeItem(TOKEN_STORAGE.REFRESH);
        localStorage.removeItem(TOKEN_STORAGE.USER);
        setUser(null);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const data = await authApi.login(username, password);
    localStorage.setItem(TOKEN_STORAGE.ACCESS, data.access);
    localStorage.setItem(TOKEN_STORAGE.REFRESH, data.refresh);
    localStorage.setItem(TOKEN_STORAGE.USER, JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(
    async (payload: {
      username: string;
      email: string;
      full_name: string;
      phone?: string;
      password: string;
    }) => {
      const data = await authApi.register(payload);
      localStorage.setItem(TOKEN_STORAGE.ACCESS, data.access);
      localStorage.setItem(TOKEN_STORAGE.REFRESH, data.refresh);
      localStorage.setItem(TOKEN_STORAGE.USER, JSON.stringify(data.user));
      setUser(data.user);
      return data.user;
    },
    []
  );

  const loginWithGoogle = useCallback(async (credential: string) => {
    const data = await authApi.googleAuth(credential);
    localStorage.setItem(TOKEN_STORAGE.ACCESS, data.access);
    localStorage.setItem(TOKEN_STORAGE.REFRESH, data.refresh);
    localStorage.setItem(TOKEN_STORAGE.USER, JSON.stringify(data.user));
    setUser(data.user);
    return { user: data.user, isNewUser: Boolean(data.is_new_user) };
  }, []);

  const logout = useCallback(async () => {
    const refresh = localStorage.getItem(TOKEN_STORAGE.REFRESH);
    if (refresh) {
      try {
        await authApi.logout(refresh);
      } catch {
        // Proceed with local token cleanup even if token already expired
      }
    }
    localStorage.removeItem(TOKEN_STORAGE.ACCESS);
    localStorage.removeItem(TOKEN_STORAGE.REFRESH);
    localStorage.removeItem(TOKEN_STORAGE.USER);
    setUser(null);
  }, []);

  const hasRole = useCallback(
    (...roles: UserRole[]) => {
      if (!user) return false;
      if (user.role === "ADMIN") return true;
      return roles.includes(user.role);
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        login,
        register,
        loginWithGoogle,
        logout,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

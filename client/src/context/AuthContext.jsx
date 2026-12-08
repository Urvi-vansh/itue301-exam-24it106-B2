import { createContext, useContext, useState } from 'react';

const STORAGE_KEY = 'medislot_auth';

function loadStoredAuth() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { user: null, token: null, role: null };
    const parsed = JSON.parse(raw);
    return {
      user: parsed.user || null,
      token: parsed.token || null,
      role: parsed.role || parsed.user?.role || null,
    };
  } catch {
    return { user: null, token: null, role: null };
  }
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(loadStoredAuth);

  function login({ user, token, role }) {
    const nextRole = role || user?.role || null;
    const nextState = { user, token, role: nextRole };
    setAuth(nextState);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
  }

  function logout() {
    const emptyState = { user: null, token: null, role: null };
    setAuth(emptyState);
    localStorage.removeItem(STORAGE_KEY);
  }

  return (
    <AuthContext.Provider
      value={{
        user: auth.user,
        token: auth.token,
        role: auth.role,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

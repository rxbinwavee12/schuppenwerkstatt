import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { UserProfile, Vehicle, Drink, Transaction, ThemeType } from '../types';

interface AppState {
  theme: ThemeType;
  user: UserProfile | null;
  setTheme: (t: ThemeType) => void;
  setUser: (u: UserProfile | null) => void;
  isSchuppenOpen: boolean;
  setSchuppenOpen: (v: boolean) => void;
}

const AppContext = createContext<AppState | undefined>(undefined);

export const AppProvider = ({ children }: { children: ReactNode }) => {
  const [theme, setTheme] = useState<ThemeType>(() => {
    const saved = localStorage.getItem('sw_theme') as ThemeType;
    return saved || 'system';
  });

  const [user, setUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem('sw_user');
    return saved ? JSON.parse(saved) : null;
  });

  const [isSchuppenOpen, setSchuppenOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem('sw_theme', theme);
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');

    if (theme === 'system') {
      const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      root.classList.add(systemTheme);
    } else {
      root.classList.add(theme);
    }
  }, [theme]);

  useEffect(() => {
    if (user) localStorage.setItem('sw_user', JSON.stringify(user));
    else localStorage.removeItem('sw_user');
  }, [user]);

  return (
    <AppContext.Provider value={{ theme, setTheme, user, setUser, isSchuppenOpen, setSchuppenOpen }}>
      {children}
    </AppContext.Provider>
  );
};

export const useAppContext = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppContext must be within AppProvider");
  return ctx;
};

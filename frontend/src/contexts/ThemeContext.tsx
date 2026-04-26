import { createContext, useContext, useEffect, useState } from "react";

interface ThemeContextType {
  dark: boolean;
  toggleTheme: () => void;
  reloadTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  dark: false,
  toggleTheme: () => {},
  reloadTheme: () => {},
});

function themeKey(): string {
  try {
    const user = JSON.parse(localStorage.getItem("currentUser") || "null");
    if (user?.id) return `theme_${user.id}`;
  } catch {}
  return "theme";
}

function readStoredTheme(): boolean {
  try {
    const stored = localStorage.getItem(themeKey());
    if (stored !== null) return stored === "dark";
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [dark, setDark] = useState<boolean>(readStoredTheme);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem(themeKey(), dark ? "dark" : "light");
  }, [dark]);

  function reloadTheme() {
    setDark(readStoredTheme());
  }

  return (
    <ThemeContext.Provider value={{ dark, toggleTheme: () => setDark((p) => !p), reloadTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

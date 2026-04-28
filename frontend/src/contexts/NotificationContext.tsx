import { createContext, useContext, useState, useCallback, useEffect } from "react";

export interface NotificationItem {
  id: string;
  title: string;
  subtitle: string;
  type: string;
  timestamp: string;
  read: boolean;
}

interface NotificationContextType {
  notifications: NotificationItem[];
  unreadCount: number;
  addNotification: (n: Omit<NotificationItem, "id" | "read">) => void;
  toggleRead: (id: string) => void;
  markAllRead: () => void;
  removeOne: (id: string) => void;
  removeSelected: (ids: string[]) => void;
  removeAll: () => void;
}

const NotificationCtx = createContext<NotificationContextType>({} as NotificationContextType);

const STORAGE_KEY = "uptime_notifications";
const MAX_ITEMS = 100;

function loadFromStorage(): NotificationItem[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<NotificationItem[]>(loadFromStorage);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
  }, [items]);

  const addNotification = useCallback((n: Omit<NotificationItem, "id" | "read">) => {
    setItems((prev) =>
      [
        {
          ...n,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          read: false,
        },
        ...prev,
      ].slice(0, MAX_ITEMS)
    );
  }, []);

  const toggleRead = useCallback(
    (id: string) => setItems((p) => p.map((n) => (n.id === id ? { ...n, read: !n.read } : n))),
    []
  );

  const markAllRead = useCallback(
    () => setItems((p) => p.map((n) => ({ ...n, read: true }))),
    []
  );

  const removeOne = useCallback(
    (id: string) => setItems((p) => p.filter((n) => n.id !== id)),
    []
  );

  const removeAll = useCallback(() => setItems([]), []);

  const removeSelected = useCallback((ids: string[]) => {
    const set = new Set(ids);
    setItems((p) => p.filter((n) => !set.has(n.id)));
  }, []);

  return (
    <NotificationCtx.Provider
      value={{
        notifications: items,
        unreadCount: items.filter((n) => !n.read).length,
        addNotification,
        toggleRead,
        markAllRead,
        removeOne,
        removeSelected,
        removeAll,
      }}
    >
      {children}
    </NotificationCtx.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationCtx);
}

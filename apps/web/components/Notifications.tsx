"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { API_URL, getValidToken } from "@/lib/auth";
import { api } from "@/lib/api";
import type { AppNotification } from "@/lib/types";
import { Bell, Heart, MessageCircle, UserPlus } from "lucide-react";
import Link from "next/link";

const text = (n: AppNotification) =>
  n.type === "like" ? `${n.fromUsername} liked your post`
  : n.type === "comment" ? `${n.fromUsername} commented on your post`
  : `${n.fromUsername} started following you`;

type NotificationContextValue = {
  items: AppNotification[];
  unread: number;
  loading: boolean;
  error: string | null;
  markRead: () => void;
};

const NotificationContext = createContext<NotificationContextValue>({
  items: [],
  unread: 0,
  loading: true,
  error: null,
  markRead: () => {},
});

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const seen = useRef(new Set<string>());
  const markRead = useCallback(() => setUnread(0), []);

  useEffect(() => {
    alive.current = true;
    let ws: WebSocket | undefined;
    let timer: ReturnType<typeof setTimeout>;

    async function loadHistory() {
      try {
        const { notifications } = await api<{ notifications: AppNotification[] }>("/users/me/notifications");
        if (!alive.current) return;
        notifications.forEach((n) => seen.current.add(n.id));
        setItems((current) => {
          const merged = new Map([...notifications, ...current].map((n) => [n.id, n]));
          return [...merged.values()]
            .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
            .slice(0, 100);
        });
        setError(null);
      } catch {
        if (alive.current) setError("Could not load activity.");
      } finally {
        if (alive.current) setLoading(false);
      }
    }

    function receive(n: AppNotification) {
      if (seen.current.has(n.id)) return;
      seen.current.add(n.id);
      setItems((prev) => [n, ...prev].slice(0, 100));
      setUnread((count) => count + 1);
    }

    async function connect() {
      const token = await getValidToken();
      if (!token || !alive.current) return;
      ws = new WebSocket(`${API_URL.replace(/^http/, "ws")}/ws?token=${encodeURIComponent(token)}`);
      ws.onmessage = (e) => {
        const message = JSON.parse(e.data) as Partial<AppNotification> & { type?: string };
        if (message.type !== "like" && message.type !== "comment" && message.type !== "follow") return;
        if (!message.id || !message.fromUsername || !message.createdAt) return;
        receive(message as AppNotification);
      };
      ws.onclose = () => { if (alive.current) timer = setTimeout(connect, 3000); };
    }
    loadHistory();
    connect();
    return () => { alive.current = false; clearTimeout(timer); ws?.close(); };
  }, []);

  return (
    <NotificationContext.Provider value={{ items, unread, loading, error, markRead }}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationContext);
}

export default function Notifications() {
  const { unread } = useNotifications();
  return (
    <Link href="/activity" className="notification-icon" aria-label={`${unread} unread notifications`}>
      <Bell size={19} />
      {unread > 0 && <span className="badge">{unread}</span>}
    </Link>
  );
}

export function ActivityPanel() {
  const { items, loading, error, markRead } = useNotifications();
  useEffect(() => { markRead(); }, [markRead]);

  return (
    <section className="activity-panel">
      <div className="activity-heading">
        <p className="eyebrow">Notifications</p>
        <h1>Activity</h1>
      </div>
      {error ? <p className="error">{error}</p> : loading ? (
        <p className="muted">Loading activity…</p>
      ) : items.length === 0 ? (
        <div className="activity-empty">
          <Heart size={28} />
          <h2>No activity yet</h2>
          <p>Likes, comments, and new followers will appear here.</p>
        </div>
      ) : (
        <div className="activity-list">
          {items.map((n) => (
            <article className="activity-item" key={n.id}>
              <span className="activity-item-icon">
                {n.type === "like" ? <Heart size={18} fill="currentColor" /> : n.type === "comment" ? <MessageCircle size={18} /> : <UserPlus size={18} />}
              </span>
              <div>
                <Link href={`/u/${n.fromUsername}`}><strong>{n.fromUsername}</strong></Link>
                <span>{text(n).replace(n.fromUsername, "").trim()}</span>
                <small>{new Date(n.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</small>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

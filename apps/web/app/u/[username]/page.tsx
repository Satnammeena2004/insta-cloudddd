"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import AppShell from "@/components/AppShell";
import { api, ApiError } from "@/lib/api";
import type { Post } from "@/lib/types";
import { Grid3X3, Bookmark, ChevronDown, X } from "lucide-react";
import Link from "next/link";

type ConnectionType = "followers" | "following";
type ProfileUser = { id: string; username: string; avatarUrl: string | null };

type Profile = {
  user: { id: string; username: string; bio: string; avatarUrl: string | null; isFollowing: boolean; isMe: boolean };
  counts: { followers: number; following: number; posts: number };
};

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [activeTab, setActiveTab] = useState<"posts" | "saved">("posts");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [connectionType, setConnectionType] = useState<ConnectionType | null>(null);
  const [connections, setConnections] = useState<ProfileUser[]>([]);
  const [connectionsLoading, setConnectionsLoading] = useState(false);
  const [connectionsHasMore, setConnectionsHasMore] = useState(false);
  const [connectionsError, setConnectionsError] = useState<string | null>(null);
  const connectionRequest = useRef(0);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("posted") === "1") {
      setSuccess("Your post was shared successfully.");
      url.searchParams.delete("posted");
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }, []);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [p, list] = await Promise.all([
        api<Profile>(`/users/${username}`),
        api<{ posts: Post[] }>(`/users/${username}/posts`),
      ]);
      setProfile(p);
      setPosts(list.posts);
      setActiveTab("posts");
    } catch (e) {
      setError(e instanceof ApiError && e.status === 404 ? "No user with that name." : "Could not load profile.");
    }
  }, [username]);

  useEffect(() => { load(); }, [load]);

  async function toggleFollow() {
    if (!profile) return;
    await api(`/users/${profile.user.id}/follow`, { method: profile.user.isFollowing ? "DELETE" : "POST" });
    load();
  }

  async function showSavedPosts() {
    if (!profile?.user.isMe) return;
    setActiveTab("saved");
    setPosts(null);
    try {
      setError(null);
      const list = await api<{ posts: Post[] }>(`/users/${username}/saved`);
      setPosts(list.posts);
    } catch {
      setError("Could not load saved posts.");
      setPosts([]);
    }
  }

  async function showPosts() {
    setActiveTab("posts");
    setPosts(null);
    try {
      setError(null);
      const list = await api<{ posts: Post[] }>(`/users/${username}/posts`);
      setPosts(list.posts);
    } catch {
      setError("Could not load profile.");
      setPosts([]);
    }
  }

  async function loadConnections(type: ConnectionType, offset: number) {
    const requestId = ++connectionRequest.current;
    setConnectionsLoading(true);
    setConnectionsError(null);
    try {
      const params = new URLSearchParams({ limit: "30", offset: String(offset) });
      const result = await api<{ users: ProfileUser[]; hasMore: boolean }>(
        `/users/${encodeURIComponent(username)}/${type}?${params}`,
      );
      if (requestId !== connectionRequest.current) return;
      setConnections((current) => offset === 0 ? result.users : [...current, ...result.users]);
      setConnectionsHasMore(result.hasMore);
    } catch {
      if (requestId === connectionRequest.current) setConnectionsError("Could not load this list.");
    } finally {
      if (requestId === connectionRequest.current) setConnectionsLoading(false);
    }
  }

  function openConnections(type: ConnectionType) {
    setConnectionType(type);
    setConnections([]);
    setConnectionsHasMore(false);
    void loadConnections(type, 0);
  }

  function closeConnections() {
    connectionRequest.current++;
    setConnectionType(null);
    setConnectionsLoading(false);
  }

  useEffect(() => {
    if (!connectionType) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        connectionRequest.current++;
        setConnectionType(null);
        setConnectionsLoading(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [connectionType]);

  return (
    <AppShell>
      {success && <p className="success-banner" role="status">{success}</p>}
      {error && <p className="error">{error}</p>}
      {profile && (
        <section className="profile-view">
          <header className="profile-header">
            <div className="profile-avatar-wrap">
              {profile.user.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="profile-avatar" src={profile.user.avatarUrl} alt={`${profile.user.username}'s profile`} />
              ) : (
                <div className="profile-avatar" role="img" aria-label={`${profile.user.username}'s profile placeholder`}>
                  {profile.user.username.slice(0, 1).toUpperCase()}
                </div>
              )}
            </div>
            <div className="profile-details">
              <div className="profile-title-row">
                <h1>{profile.user.username}</h1>
                {!profile.user.isMe && (
                  <>
                    <button className={profile.user.isFollowing ? "profile-action secondary" : "profile-action"} onClick={toggleFollow}>
                      {profile.user.isFollowing ? "Following" : "Follow"}
                    </button>
                    <button className="profile-action secondary">Message</button>
                    <button className="profile-action icon-only" aria-label="More options"><ChevronDown size={18} /></button>
                  </>
                )}
              </div>
              <div className="profile-stats">
                <span><strong>{profile.counts.posts}</strong> posts</span>
                <button type="button" onClick={() => openConnections("followers")}><strong>{profile.counts.followers}</strong> followers</button>
                <button type="button" onClick={() => openConnections("following")}><strong>{profile.counts.following}</strong> following</button>
              </div>
              <div className="profile-bio">
                <strong>{profile.user.username}</strong>
                {profile.user.bio ? <p>{profile.user.bio}</p> : <p>Sharing moments and new perspectives.</p>}
              </div>
            </div>
          </header>

          {/* <div className="profile-highlights" aria-label="Profile highlights">
            {["Local", "Gallery", "Preserve", "Gear"].map((name) => (
              <button key={name} className="highlight">
                <span>{name.slice(0, 1)}</span>
                <strong>{name}</strong>
              </button>
            ))}
          </div> */}

          <div className="profile-tabs">
            <button className={activeTab === "posts" ? "active" : ""} onClick={showPosts} aria-label="Posts" aria-pressed={activeTab === "posts"}><Grid3X3 size={14} /><span>Posts</span></button>
            {profile.user.isMe && (
              <button className={activeTab === "saved" ? "active" : ""} onClick={showSavedPosts} aria-label="Saved" aria-pressed={activeTab === "saved"}><Bookmark size={14} /><span>Saved</span></button>
            )}
          </div>
        </section>
      )}
      {connectionType && (
        <div
          className="connections-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeConnections();
          }}
        >
          <section className="connections-dialog" role="dialog" aria-modal="true" aria-labelledby="connections-title">
            <header className="connections-heading">
              <h2 id="connections-title">{connectionType === "followers" ? "Followers" : "Following"}</h2>
              <button type="button" className="icon-button" onClick={closeConnections} aria-label="Close list"><X size={20} /></button>
            </header>
            {connectionsError && <p className="error">{connectionsError}</p>}
            {!connections.length && connectionsLoading ? (
              <p className="muted connections-status">Loading…</p>
            ) : !connections.length && !connectionsError ? (
              <p className="muted connections-status">No {connectionType} yet.</p>
            ) : (
              <div className="connections-list">
                {connections.map((user) => (
                  <Link key={user.id} href={`/u/${user.username}`} className="connection-user" onClick={closeConnections}>
                    {user.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={user.avatarUrl} alt="" className="connection-avatar" />
                    ) : (
                      <span className="connection-avatar">{user.username.slice(0, 1).toUpperCase()}</span>
                    )}
                    <strong>{user.username}</strong>
                  </Link>
                ))}
              </div>
            )}
            {connectionsHasMore && (
              <button
                type="button"
                className="connections-more"
                onClick={() => void loadConnections(connectionType, connections.length)}
                disabled={connectionsLoading}
              >
                {connectionsLoading ? "Loading…" : "Load more"}
              </button>
            )}
          </section>
        </div>
      )}
      {!error && (
        <section className="profile-grid">
          {posts === null ? (
            <p className="muted">Loading…</p>
          ) : !posts.length ? (
            <div className="profile-empty">
              {activeTab === "saved" ? <Bookmark size={34} /> : <Grid3X3 size={34} />}
              <h2>{activeTab === "saved" ? "No saved posts yet" : "No posts yet"}</h2>
              <p>{activeTab === "saved" ? "Posts you save will appear here." : `Posts shared by ${username} will appear here.`}</p>
            </div>
          ) : (
            posts.map((post) => (
              <Link href={`/u/${post.author.username}`} key={post.id} className="profile-grid-item" aria-label={post.caption || "View post"}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {post.thumbUrl || post.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={post.thumbUrl || post.imageUrl || ""} alt={post.caption || `Photo by ${post.author.username}`} />
                ) : (
                  <span className="text-post-tile">{post.caption}</span>
                )}
                <div className="grid-overlay">
                  <span>♥ {post.likesCount}</span>
                  <span>● {post.commentsCount}</span>
                </div>
              </Link>
            ))
          )}
        </section>
      )}
    </AppShell>
  );
}

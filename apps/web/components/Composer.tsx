"use client";

import { useEffect, useRef, useState } from "react";
import { api, uploadToCloudinary } from "@/lib/api";
import type { Post } from "@/lib/types";
import { ImagePlus } from "lucide-react";

export default function Composer({ onCreated }: { onCreated: (p: Post) => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [postingPhase, setPostingPhase] = useState<"uploading" | "publishing" | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file && !caption.trim()) return;
    setBusy(true);
    setPostingPhase(file ? "uploading" : "publishing");
    setError(null);
    try {
      const image = file ? await uploadToCloudinary(file) : null;
      setPostingPhase("publishing");
      const { post } = await api<{ post: Post }>("/posts", {
        method: "POST",
        body: JSON.stringify({ imageUrl: image?.imageUrl, publicId: image?.publicId, caption }),
      });
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      setCaption("");
      onCreated(post);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
      setPostingPhase(null);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <div className="composer-title"><strong>Share something real</strong><ImagePlus size={20} color="var(--accent)" /></div>
      <textarea placeholder="Write something to share. Add #hashtags" rows={4} value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={2200} disabled={busy} />
      <input ref={fileInput} type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} disabled={busy} />
      {previewUrl && (
        <div className="image-preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewUrl} alt="Preview of the image you selected" />
          <button type="button" className="ghost" disabled={busy} onClick={() => {
            setFile(null);
            if (fileInput.current) fileInput.current.value = "";
          }}>Remove image</button>
        </div>
      )}
      {busy && (
        <div className="posting-status" role="status">
          <span className="posting-spinner" aria-hidden="true" />
          {postingPhase === "uploading" ? "Uploading image…" : "Publishing post…"}
        </div>
      )}
      {error && <p className="error">{error}</p>}
      <button disabled={busy || (!file && !caption.trim())}>{busy ? "Posting…" : "Post"}</button>
    </form>
  );
}

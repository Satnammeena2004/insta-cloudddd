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
    setError(null);
    try {
      const image = file ? await uploadToCloudinary(file) : null;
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
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <div className="composer-title"><strong>Share something real</strong><ImagePlus size={20} color="var(--accent)" /></div>
      <textarea placeholder="Write something to share. Add #hashtags" rows={4} value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={2200} />
      <input ref={fileInput} type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      {previewUrl && (
        <div className="image-preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewUrl} alt="Preview of the image you selected" />
          <button type="button" className="ghost" onClick={() => {
            setFile(null);
            if (fileInput.current) fileInput.current.value = "";
          }}>Remove image</button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      <button disabled={busy || (!file && !caption.trim())}>{busy ? "Posting…" : "Post"}</button>
    </form>
  );
}

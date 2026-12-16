"use client";

import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import Composer from "@/components/Composer";

export default function CreatePage() {
  const router = useRouter();

  return (
    <AppShell>
      <section className="create-page">
        <div className="page-heading"><div><p className="eyebrow">New post</p><h1>Create</h1></div></div>
        <Composer onCreated={(post) => router.push(`/u/${post.author.username}?posted=1`)} />
      </section>
    </AppShell>
  );
}

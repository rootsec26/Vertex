"use client";

import { ArrowRight, Plus, SearchX } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/store";
import { AskQuestionSheet } from "./AskQuestionSheet";
import { QuestionCard } from "./QuestionCard";

type Filter = "all" | "open" | "solved";

export function ForumView() {
  const { forumId } = useParams<{ forumId: string }>();
  const { forums, questions, markForumRead, query } = useApp();
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [asking, setAsking] = useState(false);

  const forum = forums.find((f) => f.id === forumId);
  const isAll = forumId === "all";

  useEffect(() => {
    if (forum) markForumRead(forum.id);
  }, [forum, markForumRead]);

  if (!forum && !isAll) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="text-muted">لم يتم العثور على هذا المنتدى.</p>
        <Link href="/forum/all" className="text-sm font-semibold text-accent">
          عرض كل الأسئلة
        </Link>
      </div>
    );
  }

  const q = query.trim().toLowerCase();
  const scoped = questions.filter((x) => isAll || x.forumId === forumId);
  const list = scoped
    .filter((x) => (filter === "open" ? !x.acceptedAnswerId : filter === "solved" ? !!x.acceptedAnswerId : true))
    .filter((x) => !q || x.title.toLowerCase().includes(q) || x.body.toLowerCase().includes(q));

  const tabs: [Filter, string, number][] = [
    ["all", "الكل", scoped.length],
    ["open", "بانتظار حل", scoped.filter((x) => !x.acceptedAnswerId).length],
    ["solved", "✅ تم الحل", scoped.filter((x) => x.acceptedAnswerId).length],
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="glass z-20 shrink-0 border-b border-line px-3 pb-3 pt-3 md:px-6">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            aria-label="رجوع"
            className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-elev hover:text-fg md:hidden"
          >
            <ArrowRight size={22} />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-bold">{forum ? forum.name : "كل الأسئلة"}</h1>
            <p className="truncate text-xs text-muted">
              {forum ? forum.description : "أسئلة المجتمع من كل المنتديات"}
            </p>
          </div>
          <button
            onClick={() => setAsking(true)}
            className="flex items-center gap-1.5 rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent shadow-lg shadow-accent/25 transition hover:bg-accent-strong"
          >
            <Plus size={17} />
            سؤال جديد
          </button>
        </div>
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {tabs.map(([key, label, count]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === key
                  ? "border-accent bg-accent/15 text-accent"
                  : "border-line text-muted hover:text-fg"
              }`}
            >
              {label} · {count.toLocaleString("ar-EG")}
            </button>
          ))}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 md:px-6">
        <div className="mx-auto flex max-w-3xl flex-col gap-3">
          {list.map((x) => (
            <QuestionCard key={x.id} question={x} forumId={isAll ? "all" : forumId} />
          ))}
          {list.length === 0 && (
            <div className="flex flex-col items-center gap-3 py-20 text-center text-sm text-muted">
              <SearchX size={34} />
              لا توجد أسئلة هنا بعد.
            </div>
          )}
        </div>
      </div>

      {asking && (
        <AskQuestionSheet
          forumId={forumId}
          onClose={() => setAsking(false)}
          onCreated={(id, fid) => {
            setAsking(false);
            router.push(`/forum/${fid}/${id}`);
          }}
        />
      )}
    </div>
  );
}

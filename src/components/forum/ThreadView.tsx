"use client";

import { ArrowRight, Award, SendHorizontal, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge, SolvedBadge } from "@/components/ui/Badges";
import { UserName } from "@/components/ui/UserName";
import { useApp } from "@/lib/store";
import type { Message, User } from "@/lib/types";

export function ThreadView() {
  const { forumId, questionId } = useParams<{ forumId: string; questionId: string }>();
  const {
    threads,
    threadMessages,
    openThread,
    addAnswer,
    toggleThreadSolved,
    getUser,
    me,
    canModerate,
  } = useApp();
  const [reply, setReply] = useState("");

  const thread = threads.find((t) => t.id === questionId);
  const back = `/forum/${forumId}`;

  useEffect(() => {
    if (questionId) openThread(questionId);
  }, [questionId, openThread]);

  if (!thread) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="text-muted">لم يتم العثور على هذا السؤال.</p>
        <Link href={back} className="text-sm font-semibold text-accent">
          رجوع
        </Link>
      </div>
    );
  }

  const msgs = threadMessages[thread.id];
  const author = getUser(thread.author_id);
  const fallbackAuthor: User = {
    id: thread.author_id,
    name: thread.author_name || thread.author_username || "عضو",
    username: thread.author_username || `user-${thread.author_id.slice(0, 8)}`,
    grade: "—",
    role: "student",
    status: null,
    bio: "",
    avatar: { gradient: 0, glyph: "initial" },
  };
  const authorUser = author ?? fallbackAuthor;

  const solved = thread.is_solved;
  const canSolve = thread.author_id === me.id || canModerate(me);

  // Convention: the author's first message carries the question details;
  // every other message is a reply.
  const bodyMsg = msgs?.find((m) => m.authorId === thread.author_id);
  const answers = (msgs ?? []).filter((m) => m.id !== bodyMsg?.id);
  const answerCount = thread.reply_count ?? answers.length;

  const submit = () => {
    const t = reply.trim();
    if (!t) return;
    addAnswer(thread.id, t);
    setReply("");
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="glass z-20 flex shrink-0 items-center gap-2 border-b border-line px-2 py-3 md:px-4">
        <Link
          href={back}
          aria-label="رجوع"
          className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-elev hover:text-fg"
        >
          <ArrowRight size={22} />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-bold">{thread.title}</h1>
          <p className="text-xs text-muted">
            {answerCount.toLocaleString("ar-EG")} {answerCount === 1 ? "رد" : "ردود"}
          </p>
        </div>
        {solved && <SolvedBadge />}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 md:px-6">
        <div className="mx-auto max-w-3xl space-y-4">
          <section className={`rounded-2xl border bg-surface p-5 ${solved ? "border-ok/25" : "border-line"}`}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {solved && <SolvedBadge />}
              <span className="ms-auto text-[11px] text-muted">
                {new Date(thread.created_at).toLocaleDateString("ar-EG", {
                  day: "numeric",
                  month: "long",
                })}
              </span>
            </div>
            <h2 className="text-lg font-bold leading-8">{thread.title}</h2>
            {bodyMsg && (
              <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-fg/90">
                {bodyMsg.deleted ? "رسالة محذوفة" : bodyMsg.text}
              </p>
            )}
            <div className="mt-4 flex items-center gap-2.5 border-t border-line pt-3">
              <Avatar avatar={authorUser.avatar} name={authorUser.name} size={32} />
              <UserName user={authorUser} className="text-sm" />
              <RoleBadge role={authorUser.role} />
            </div>
            {canSolve && (
              <div className="mt-3 flex justify-end">
                {solved ? (
                  <button
                    onClick={() => toggleThreadSolved(thread.id)}
                    className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-muted transition hover:bg-elev hover:text-fg"
                  >
                    <ShieldAlert size={14} />
                    إعادة فتح السؤال
                  </button>
                ) : (
                  <button
                    onClick={() => toggleThreadSolved(thread.id)}
                    className="flex items-center gap-1.5 rounded-lg border border-ok/35 bg-ok/10 px-3.5 py-2 text-xs font-bold text-ok transition hover:bg-ok/20"
                  >
                    <Award size={15} />
                    ✅ تم الحل
                  </button>
                )}
              </div>
            )}
          </section>

          <h3 className="px-1 text-sm font-bold text-muted">
            الإجابات ({answerCount.toLocaleString("ar-EG")})
          </h3>

          {!msgs && (
            <div className="space-y-3" aria-hidden>
              {[0, 1, 2].map((i) => (
                <div key={i} className="rounded-2xl border border-line bg-surface p-4">
                  <div className="skeleton h-4 w-1/3 rounded" />
                  <div className="skeleton mt-3 h-4 w-full rounded" />
                  <div className="skeleton mt-2 h-4 w-2/3 rounded" />
                </div>
              ))}
            </div>
          )}

          {msgs && answers.length === 0 && (
            <p className="rounded-2xl border border-dashed border-line py-10 text-center text-sm text-muted">
              لا توجد إجابات بعد. كن أول من يساعد 💡
            </p>
          )}

          {answers.map((a: Message) => {
            const u = getUser(a.authorId);
            if (!u) return null;
            return (
              <article key={a.id} className="rounded-2xl border border-line bg-surface p-4">
                <div className="mb-2 flex items-center gap-2.5">
                  <Avatar avatar={u.avatar} name={u.name} size={32} />
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <UserName user={u} className="text-sm" />
                    <RoleBadge role={u.role} />
                  </div>
                  <span className="ms-auto shrink-0 text-[11px] text-muted">{a.time}</span>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-7">
                  {a.deleted ? "🚫 رسالة محذوفة" : a.text}
                </p>
              </article>
            );
          })}
        </div>
      </div>

      <div className="glass shrink-0 border-t border-line px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:px-6">
        <div className="mx-auto flex max-w-3xl items-end gap-2">
          <textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            rows={1}
            placeholder="اكتب إجابتك…"
            className="max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-3xl border border-line bg-elev/70 px-4 py-2.5 text-[14.5px] leading-6 outline-none placeholder:text-muted focus:border-accent/60"
          />
          <button
            onClick={submit}
            disabled={!reply.trim()}
            aria-label="إرسال الإجابة"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent shadow-lg shadow-accent/30 transition hover:bg-accent-strong disabled:opacity-40 disabled:shadow-none"
          >
            <SendHorizontal size={20} className="-scale-x-100" />
          </button>
        </div>
      </div>
    </div>
  );
}

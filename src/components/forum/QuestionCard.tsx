"use client";

import { MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/ui/Avatar";
import { SolvedBadge, SubjectTag } from "@/components/ui/Badges";
import { UserName } from "@/components/ui/UserName";
import { useApp } from "@/lib/store";
import type { Question } from "@/lib/types";

export function QuestionCard({ question, forumId }: { question: Question; forumId: string }) {
  const { getUser } = useApp();
  const router = useRouter();
  const author = getUser(question.authorId);
  const solved = !!question.acceptedAnswerId;

  const open = () => router.push(`/forum/${forumId}/${question.id}`);

  return (
    <article
      role="link"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => e.key === "Enter" && open()}
      className={`cursor-pointer rounded-2xl border bg-surface p-4 transition hover:border-accent/40 hover:bg-elev/50 ${
        solved ? "border-ok/25" : "border-line"
      }`}
    >
      <div className="mb-2.5 flex flex-wrap items-center gap-2">
        {question.subject && <SubjectTag subject={question.subject} />}
        {solved && <SolvedBadge />}
        <span className="ms-auto text-[11px] text-muted">{question.time}</span>
      </div>
      <h3 className="text-[15px] font-bold leading-7">{question.title}</h3>
      {question.body && (
        <p className="mt-1 line-clamp-2 text-[13px] leading-6 text-muted">{question.body}</p>
      )}
      <div className="mt-3 flex items-center gap-2.5 border-t border-line pt-3">
        {author && (
          <>
            <Avatar avatar={author.avatar} name={author.name} size={28} />
            <UserName user={author} className="text-[13px]" />
          </>
        )}
        <span className="ms-auto flex items-center gap-1.5 text-xs text-muted">
          <MessageCircle size={15} />
          {((question.replyCount ?? question.answers.length)).toLocaleString("ar-EG")}{" "}
          {(question.replyCount ?? question.answers.length) === 1 ? "رد" : "ردود"}
        </span>
      </div>
    </article>
  );
}

/**
 * Domain types. These map 1:1 onto the Supabase tables suggested in SUPABASE.md.
 */

export type Role =
  | "founder"
  | "teacher"
  | "moderator"
  | "staff"
  | "top_student"
  | "student";

export type StatusKey = "studying" | "available" | "final_review" | "focus" | "break";

export type GlyphKey =
  | "initial"
  | "atom"
  | "book"
  | "sigma"
  | "rocket"
  | "brain"
  | "flame"
  | "compass"
  | "hexagon"
  | "zap";

export interface AvatarPreset {
  /** index into AVATAR_GRADIENTS */
  gradient: number;
  glyph: GlyphKey;
}

export interface User {
  id: string;
  name: string;
  username: string;
  /** profiles.last_username_changed_at — drives the 7-day cooldown hint */
  usernameChangedAt?: string | null;
  usernameChangesCount?: number;
  grade: string;
  role: Role;
  status: StatusKey | null;
  bio: string;
  avatar: AvatarPreset;
}

export type ChannelKind = "official" | "community" | "grade" | "dm";

export interface Channel {
  id: string;
  kind: ChannelKind;
  name: string;
  description: string;
  readOnly: boolean;
  members: number;
  unread: number;
  muted: boolean;
  pinned: boolean;
  /** display ordering inside a sidebar section */
  sort?: number;
  /** community groups: whether the current user may post (from membership RPC) */
  canSend?: boolean;
  /** community groups: whether the current user can moderate here */
  canModerateHere?: boolean;
  /** community groups: membership status (member/pending/banned/none) */
  memberStatus?: string;
  /** official channels */
  icon?: "megaphone" | "file" | "chat";
  /** grade channels: numeral shown in the icon */
  badgeText?: string;
  /** DMs */
  peerId?: string;
}

export interface Attachment {
  type: "pdf";
  name: string;
  size: string;
}

export interface Message {
  id: string;
  authorId: string;
  text: string;
  time: string;
  replyTo?: string;
  attachment?: Attachment;
  /** emoji -> user ids who reacted (community_messages.reactions) */
  reactions?: Record<string, string[]>;
  pinned?: boolean;
  /** soft-deleted by a moderator or the sender */
  deleted?: boolean;
  /** edited after sending (community_messages.is_edited) */
  edited?: boolean;
  /** queued locally in the outbox, awaiting connectivity (⏳) */
  pending?: boolean;
  /** voice note attachment (community-files / DM marker) */
  voice?: { url: string; duration: number };
  /** source row timestamp when known — used for stable newest-first ordering */
  createdAt?: string;
  /** community message-thread root (Slack-style thread) */
  threadRootId?: string;
  /** DM read receipt: true once the other participant opened the chat */
  isRead?: boolean;
  readAt?: string | null;
}

/** A message pinned into a community group's Smart Vault (community_saved_items). */
export interface SavedItem {
  id: string;
  groupId: string;
  messageId: string;
  title: string;
  subjectTag: string | null;
  createdBy: string;
  createdAt: string;
  /** decrypted preview cached for vault cards; never persisted in SQL */
  snippet?: string | null;
}

export interface UserXp {
  xp: number;
  helpfulCount: number;
}

export interface XpLeaderRow {
  userId: string;
  xp: number;
  helpfulCount: number;
  name: string;
  username: string;
  grade: string;
  role: Role;
  isModerator: boolean;
}

/** Live poll anchored to a community message (community_polls). */
export interface Poll {
  id: string;
  messageId: string;
  groupId: string;
  creatorId: string;
  question: string;
  options: string[];
  allowMultiple: boolean;
  /** optionIndex -> user ids who voted for it */
  votes: Record<number, string[]>;
  createdAt: string;
}

export type SubjectKey =
  | "math"
  | "physics"
  | "chemistry"
  | "arabic"
  | "english"
  | "biology";

export interface Forum {
  id: string;
  name: string;
  description: string;
  unread: number;
  pinned: boolean;
  muted: boolean;
}

export interface Answer {
  id: string;
  authorId: string;
  text: string;
  time: string;
}

export interface Question {
  id: string;
  forumId: string;
  title: string;
  body: string;
  /** community_threads have no subject — only legacy/mock questions do */
  subject?: SubjectKey;
  authorId: string;
  time: string;
  /** truthy marker when the thread is solved (is_solved) */
  acceptedAnswerId?: string;
  answers: Answer[];
  /** community_threads.reply_count */
  replyCount?: number;
}

export interface DmRequest {
  id: string;
  userId: string;
  note: string;
}

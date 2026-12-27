"use client";

/**
 * Vertex app store.
 *
 * Everything the UI reads/writes goes through this context. For the Supabase
 * integration, replace the in-memory mock state with:
 *   - supabase.auth            -> login / logout / me
 *   - supabase.from(...)       -> initial loads (channels, messages, questions)
 *   - supabase.channel(...)    -> Realtime subscriptions on `messages` / `answers`
 * The component tree does not need to change. See SUPABASE.md.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session, SupabaseClient, User as AuthUser } from "@supabase/supabase-js";
import {
  CHANNELS,
  ME_ID,
  MESSAGES,
  USERS,
} from "./mock-data";
import { AVATAR_GRADIENTS, MODERATION_ROLES } from "./constants";
import { getSupabase } from "./supabase";
import {
  COMMUNITY_ERROR_MESSAGES,
  CommunityApiError,
  communityCreateThread,
  communityEditMessage,
  communityGetMessagesByIds,
  communityGetThreadMessages,
  communityListMessages,
  communityListThreads,
  communitySendMessage,
  communitySolveThread,
  communityGroupState,
  type CommunityGatewayMessage,
  type CommunityThread,
} from "./community-api";
import { messageTime } from "./utils";
import {
  isOffline,
  newClientId,
  offlineDel,
  offlineGet,
  offlineSet,
  outboxAdd,
  outboxAll,
  outboxRemove,
  type OutboxPush,
} from "./offlineCache";
import { dispatchPush } from "./pushNotifications";
import {
  formatVoiceDuration,
  parseVoiceMarker,
  uploadVoiceNote,
  voiceMarker,
} from "./voiceNotes";
import { vertexMonitor } from "./vertexMonitor";
import type {
  AvatarPreset,
  Channel,
  DmRequest,
  Forum,
  Message,
  Poll,
  Question,
  SavedItem,
  StatusKey,
  User,
  UserXp,
  XpLeaderRow,
} from "./types";
import { messageHasHashtag, normalizeHashtag } from "./hashtags";

export type Theme = "dark" | "light";
export type SheetKind = "settings" | "myProfile" | "invite" | "report" | "focus" | null;
export type NotifPermission = "default" | "granted" | "denied" | "unsupported";

interface AppCtx {
  ready: boolean;
  authed: boolean;
  /** Supabase auth session / user (null when signed out) */
  session: Session | null;
  authUser: AuthUser | null;
  /** true when signed in but no row exists in public.profiles yet */
  profileMissing: boolean;
  login: () => void;
  logout: () => void;

  me: User;
  getUser: (id: string) => User | undefined;
  getUserByUsername: (username: string) => User | undefined;
  updateMyProfile: (patch: {
    bio: string;
    status: StatusKey | null;
    avatar: AvatarPreset;
  }) => void;
  /** live availability check via is_username_available RPC (null = unknown) */
  isUsernameAvailable: (name: string) => Promise<boolean | null>;
  /** save @username via set_my_username RPC (7-day cooldown + similarity rules) */
  setUsername: (
    name: string,
  ) => Promise<{ ok: boolean; error?: string; daysRemaining?: number }>;
  canModerate: (user: User) => boolean;
  /** platform admin (admins.role = admin/super_admin) — sees every batch group */
  isAdmin: boolean;

  /** XP balances keyed by user id (user_xp) for badges/leaderboard */
  xpByUser: Record<string, UserXp>;
  getUserXp: (id: string) => UserXp | undefined;
  xpLeaderboard: XpLeaderRow[];
  refreshXpLeaderboard: () => Promise<void>;
  /** true while a study timer is running — mutes routine toasts */
  focusDnd: boolean;
  setFocusDnd: (v: boolean) => void;

  channels: Channel[];
  getChannel: (id: string) => Channel | undefined;
  toggleMute: (id: string) => void;
  markRead: (id: string) => void;
  messages: Record<string, Message[]>;
  sendMessage: (channelId: string, text: string, replyTo?: string, threadRootId?: string) => void;
  /** upload + send a recorded voice note (community groups & DMs) */
  sendVoiceNote: (
    channelId: string,
    voice: { blob: Blob; mimeType: string; ext: string; durationSec: number },
  ) => void;
  /** emoji quick reaction (❤️ 👍 😂 🔥 …) on a community message */
  toggleReaction: (messageId: string, emoji: string) => void;
  /** moderator: pin/unpin a message */
  pinMessage: (messageId: string) => void;
  /** moderator: soft-delete a message (senders may delete their own) */
  deleteMessage: (messageId: string) => void;
  /** sender: edit own message text (encrypted server-side) */
  editMessage: (messageId: string, text: string) => void;
  /** moderator: mute a member in this group (student mods: temp mute only) */
  muteMember: (channelId: string, userId: string) => void;
  /** any member: report a message to the admins */
  reportMessage: (messageId: string) => void;
  /** community message-thread (Slack-style) replies keyed by root message id */
  messageThreads: Record<string, Message[]>;
  /** reply counts keyed by root message id */
  threadCounts: Record<string, number>;
  openMessageThread: (rootId: string) => Promise<void>;
  /** DM: mark conversation read (updates partner read receipts) */
  markDmRead: (convId: string) => void;

  /** Smart Vault rows keyed by channel slug (community_saved_items) */
  savedItems: Record<string, SavedItem[]>;
  /** load (or refresh) a channel's vault; includeSnippets decrypts previews */
  loadSavedItems: (channelId: string, includeSnippets?: boolean) => Promise<void>;
  /** moderator/admin: pin a message into the group vault */
  saveMessageToVault: (
    channelId: string,
    messageId: string,
    title: string,
    subjectTag?: string | null,
  ) => Promise<boolean>;
  /** moderator/admin: remove a message from the group vault */
  unsaveMessage: (channelId: string, messageId: string) => Promise<boolean>;
  /** moderator: reports filed inside this group (community_get_group_reports) */
  fetchGroupReports: (channelId: string) => Promise<GroupReport[]>;
  /** real group roster via get_community_members (member-gated) */
  fetchGroupMembers: (channelId: string) => Promise<GroupMember[]>;
  /** open a community channel: ensure membership, refresh perms, load messages */
  openCommunityChannel: (slug: string) => void;
  /** request to join a community group (platform/batch) */
  requestJoin: (slug: string) => void;

  forums: Forum[];
  markForumRead: (id: string) => void;
  questions: Question[];
  /** raw community_threads rows (decrypted titles) for the forum groups */
  threads: CommunityThread[];
  /** decrypted messages per open thread (threadId -> messages) */
  threadMessages: Record<string, Message[]>;
  /** load (or reload) a thread's messages via the gateway */
  openThread: (threadId: string) => void;
  /** create a Q&A thread (+ optional body as first message); resolves to thread id */
  addQuestion: (q: { title: string; body: string; forumId: string }) => Promise<string | null>;
  /** post a reply inside a thread */
  addAnswer: (questionId: string, text: string) => void;
  /** live polls keyed by their anchor message id (community groups only) */
  polls: Record<string, Poll>;
  /** create a poll: sends an anchor message then inserts community_polls */
  createPoll: (
    channelId: string,
    q: { question: string; options: string[]; allowMultiple: boolean },
  ) => Promise<boolean>;
  /** cast/replace a vote on a poll (optimistic + realtime resync) */
  votePoll: (pollId: string, optionIndex: number) => void;
  /** per-channel message load failures ("load_failed" | "not_found") */
  messageErrors: Record<string, string>;
  /** clear the error and re-run the channel's message load */
  retryChannelMessages: (channelId: string) => void;
  /** ensure one community message is present locally (point-read if needed) */
  ensureChannelMessage: (channelId: string, messageId: string) => Promise<Message | null>;
  /** search every loaded page of a community group for an exact hashtag */
  searchChannelHashtag: (channelId: string, tag: string) => Promise<Message[]>;
  /** author/staff: mark a thread solved or reopen it */
  toggleThreadSolved: (threadId: string) => void;

  dmRequests: DmRequest[];
  /** raw dm_conversations rows (status, i_am_requester, …) */
  dmConversations: DmConvRow[];
  /** open a DM conversation: fetch messages + mark read */
  openDmChannel: (convId: string) => void;
  /** block the DM partner — locks the conversation for both sides */
  blockDm: (convId: string) => void;
  acceptRequest: (id: string) => void;
  declineRequest: (id: string) => void;
  /** delete-for-me a DM: hides it locally + dm_conversation_hidden in Supabase */
  deleteDm: (channelId: string) => void;
  joinByCode: (code: string) => boolean;
  requestDm: (userId: string) => void;

  soundOn: boolean;
  setSoundOn: (v: boolean) => void;
  theme: Theme;
  setTheme: (t: Theme) => void;
  notifPermission: NotifPermission;
  requestNotifications: () => Promise<void>;

  sheet: SheetKind;
  openSheet: (s: Exclude<SheetKind, null>) => void;
  closeSheet: () => void;
  profileId: string | null;
  openProfile: (id: string) => void;
  closeProfile: () => void;

  query: string;
  setQuery: (q: string) => void;

  toast: string | null;
  notify: (msg: string) => void;
}

const Ctx = createContext<AppCtx | null>(null);

const LS = { theme: "vertex.theme", sound: "vertex.sound" };

/** Row shape we read from public.profiles (real platform schema — see SUPABASE.md note). */
interface ProfileRow {
  id: string;
  username: string | null;
  full_name: string | null;
  display_name: string | null;
  level: number | null;
  academic_level: string | null;
  academic_year: string | null;
  is_moderator?: boolean | null;
  last_username_changed_at?: string | null;
  username_changes_count?: number | null;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** admins.role -> Vertex Role badge */
function vertexRole(adminRole: string | null | undefined): User["role"] {
  return adminRole === "doctor"
    ? "teacher"
    : adminRole === "admin"
      ? "staff"
      : adminRole === "student_admin"
        ? "moderator"
        : "student";
}

/* ------------------------------------------------------------------ */
/* community_* (Al-Nazir platform) shapes                              */
/* ------------------------------------------------------------------ */

interface CommunityMembership {
  group_id: string;
  user_id: string;
  role: string | null;
  is_admin: boolean;
  is_moderator: boolean;
  can_moderate_messages: boolean;
  can_send: boolean;
  send_block_reason: string;
  muted_until: string | null;
  banned_at: string | null;
}

interface CommunityGroupJson {
  id: string;
  slug: string;
  kind: "platform" | "announcements" | "batch" | "staff" | "forum" | string;
  batch_key: string | null;
  name_ar: string;
  name_en: string | null;
  description_ar: string | null;
  description_en: string | null;
  avatar_url: string | null;
  is_verified: boolean;
  announcement_mode: boolean;
  member_count: number;
}

interface CommunityGroupEntry {
  group: CommunityGroupJson;
  status: "member" | "pending" | "rejected" | "banned" | "none";
  membership: CommunityMembership | null;
}

const BATCH_LABEL: Record<string, { name: string; badge: string; order: number }> = {
  "1st Secondary": { name: "الأول الثانوي", badge: "١", order: 1 },
  "2nd Secondary": { name: "الثاني الثانوي", badge: "٢", order: 2 },
  "3rd Secondary": { name: "الثالث الثانوي", badge: "٣", order: 3 },
  "Baccalaureate 2nd Secondary": { name: "بكالوريا · الثاني الثانوي", badge: "٢", order: 4 },
};

const KIND_ORDER: Record<string, number> = {
  announcements: 0,
  platform: 1,
  batch: 2,
  staff: 3,
};

/** admins.role values that unlock the all-groups view. */
const ADMIN_ROLES = new Set(["admin", "super_admin"]);

function isAdminRole(role: string | null | undefined): boolean {
  return !!role && ADMIN_ROLES.has(role);
}

/** Synthetic full-access membership so admins never hit the join card. */
function adminMembership(groupId: string, userId: string): CommunityMembership {
  return {
    group_id: groupId,
    user_id: userId,
    role: "admin",
    is_admin: true,
    is_moderator: true,
    can_moderate_messages: true,
    can_send: true,
    send_block_reason: "",
    muted_until: null,
    banned_at: null,
  };
}

function groupToChannel(entry: CommunityGroupEntry): Channel | null {
  const g = entry.group;
  // The qa-forum group is thread-based; the app's own forum section covers it.
  if (g.kind === "forum") return null;

  const m = entry.membership;
  const canSend = m ? m.can_send : g.kind !== "announcements" && !g.announcement_mode;
  const kind: Channel["kind"] =
    g.kind === "announcements" ? "official" : g.kind === "batch" ? "grade" : "community";
  const batch = g.batch_key ? BATCH_LABEL[g.batch_key] : undefined;

  return {
    id: g.slug,
    kind,
    name: kind === "grade" ? (batch?.name ?? g.name_ar) : g.name_ar,
    description: g.description_ar ?? "",
    readOnly: !canSend,
    members: g.member_count ?? 0,
    unread: 0,
    muted: false,
    pinned: false,
    sort: (KIND_ORDER[g.kind] ?? 9) * 100 + (batch?.order ?? 0),
    canSend,
    canModerateHere:
      !!m && (m.can_moderate_messages || m.is_admin || m.is_moderator),
    memberStatus: entry.status,
    icon:
      kind === "official"
        ? g.slug.includes("pdf")
          ? "file"
          : "megaphone"
        : kind === "community"
          ? "chat"
          : undefined,
    badgeText: kind === "grade" ? (batch?.badge ?? "؟") : undefined,
  };
}

/** community_messages row as returned by the gateway (content is plaintext). */
type CommunityMessageRow = CommunityGatewayMessage;

function userFromMessageRow(r: CommunityMessageRow): User {
  const role: User["role"] = r.sender_is_admin
    ? "staff"
    : r.sender_is_moderator
      ? "moderator"
      : "student";
  return {
    id: r.sender_id,
    name: r.sender_display_name || r.sender_username || "عضو",
    username: r.sender_username || `user-${r.sender_id.slice(0, 8)}`,
    grade: "—",
    role,
    status: null,
    bio: "",
    avatar: avatarFor(r.sender_id),
  };
}

interface ReactionRow {
  message_id: string;
  emoji: string;
  user_id: string;
}

/* ------------------------------------------------------------------ */
/* dm_conversations / private_messages (verified 1:1 chats)            */
/* ------------------------------------------------------------------ */

interface DmConvRow {
  id: string;
  status: string;
  i_am_requester: boolean;
  partner_id: string;
  partner_name: string | null;
  partner_username: string | null;
  partner_avatar_url: string | null;
  created_at: string;
  updated_at: string | null;
  last_message: string | null;
  last_message_at: string | null;
  last_message_from_me: boolean | null;
  unread_count: number;
}

interface DmMessageRow {
  id: string;
  sender_id: string;
  content: string | null;
  is_read: boolean | null;
  created_at: string;
}

/** Row from get_community_members. */
interface GroupMember {
  user_id: string;
  role: string | null;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  is_moderator: boolean | null;
  joined_at: string | null;
}

/** Row from community_get_group_reports. */
interface GroupReport {
  id: string;
  reporter_id: string;
  reported_user_id: string;
  message_id: string | null;
  reason: string | null;
  details: string | null;
  status: string | null;
  created_at: string;
  reporter_username: string | null;
  reporter_display_name: string | null;
  reported_username: string | null;
  reported_display_name: string | null;
  message_content: string | null;
}

function dmConvToChannel(c: DmConvRow): Channel {
  return {
    id: c.id,
    kind: "dm",
    name: c.partner_name || c.partner_username || "محادثة خاصة",
    description: "محادثة خاصة",
    readOnly: false,
    members: 2,
    unread: c.unread_count ?? 0,
    muted: false,
    pinned: false,
    peerId: c.partner_id,
    memberStatus: c.status,
  };
}

function userFromDmPartner(c: DmConvRow): User {
  return {
    id: c.partner_id,
    name: c.partner_name || c.partner_username || "عضو",
    username: c.partner_username || `user-${c.partner_id.slice(0, 8)}`,
    grade: "—",
    role: "student",
    status: null,
    bio: "",
    avatar: avatarFor(c.partner_id),
  };
}

/** community_threads row -> User for the thread author. */
function userFromThread(t: CommunityThread): User {
  return {
    id: t.author_id,
    name: t.author_name || t.author_username || "عضو",
    username: t.author_username || `user-${t.author_id.slice(0, 8)}`,
    grade: "—",
    role: "student",
    status: null,
    bio: "",
    avatar: avatarFor(t.author_id),
  };
}

/** Aggregate reaction rows into Message.reactions shape {emoji: [userIds]}. */
function reactionsToMap(rows: ReactionRow[]): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const r of rows) {
    (map[r.emoji] ??= []).push(r.user_id);
  }
  return map;
}

/** Persisted app snapshot for instant offline load (IndexedDB `kv`). */
interface OfflineSnapshot {
  userId: string;
  meId: string;
  users: User[];
  channels: Channel[];
  messages: Record<string, Message[]>;
  forums: Forum[];
  threads: CommunityThread[];
  threadMsgs: Record<string, Message[]>;
  dmConvs: DmConvRow[];
  forumGroups: { id: string; slug: string; name: string; description: string }[];
  /** community group slug -> group uuid (needed to queue sends offline) */
  groupIdBySlug: [string, string][];
  polls?: Record<string, Poll>;
  savedItems?: Record<string, SavedItem[]>;
  xpByUser?: Record<string, UserXp>;
  xpLeaderboard?: XpLeaderRow[];
}

const DM_CHANNELS = CHANNELS.filter((c) => c.kind === "dm");
const DM_MESSAGES: Record<string, Message[]> = Object.fromEntries(
  Object.entries(MESSAGES).filter(([k]) => k.startsWith("dm_")),
);

/** dm_conversations.status -> Arabic label for non-active chats. */
const DM_STATUS_TEXT: Record<string, string> = {
  pending: "طلب المحادثة لسه مستني الموافقة",
  approved_waiting_code: "المحادثة محتاجة تفعيل من المنصة الرئيسية",
  rejected: "تم رفض طلب المحادثة",
  blocked: "المحادثة محظورة",
};

/** localStorage fallback for DM deletes made while offline. */
const HIDDEN_DM_KEY = "vertex-hidden-dms";
function hiddenDmLocal(): Set<string> {
  try {
    const raw = localStorage.getItem(HIDDEN_DM_KEY);
    const arr = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(arr) ? (arr as string[]) : []);
  } catch {
    return new Set();
  }
}
function hiddenDmLocalAdd(id: string) {
  try {
    const s = hiddenDmLocal();
    s.add(id);
    localStorage.setItem(HIDDEN_DM_KEY, JSON.stringify([...s].slice(-200)));
  } catch {
    /* storage unavailable */
  }
}

/** dm message row -> UI Message, resolving VOICE_NOTE|dur|url markers. */
function dmRowToUiMessage(m: {
  id: string;
  sender_id: string;
  content: string | null;
  is_read?: boolean | null;
  read_at?: string | null;
  created_at: string;
}): Message {
  const marker = parseVoiceMarker(m.content ?? "");
  const base = {
    isRead: m.is_read ?? undefined,
    readAt: m.read_at ?? null,
  };
  if (marker) {
    return {
      id: m.id,
      authorId: m.sender_id,
      text: marker.url ? "" : "🎤 رسالة صوتية",
      time: messageTime(m.created_at),
      voice: marker.url ? { url: marker.url, duration: marker.duration } : undefined,
      createdAt: m.created_at,
      ...base,
    };
  }
  return {
    id: m.id,
    authorId: m.sender_id,
    text: m.content ?? "",
    time: messageTime(m.created_at),
    createdAt: m.created_at,
    ...base,
  };
}

function avatarFor(id: string): AvatarPreset {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { gradient: h % AVATAR_GRADIENTS.length, glyph: "initial" };
}

/** Fallback profile built from auth metadata when public.profiles has no row. */
function userFromAuth(authUser: AuthUser): User {
  const meta = (authUser.user_metadata ?? {}) as Record<string, string | undefined>;
  const emailName = authUser.email?.split("@")[0];
  return {
    id: authUser.id,
    name: meta.full_name || meta.name || emailName || "عضو Vertex",
    username: emailName || `user-${authUser.id.slice(0, 8)}`,
    grade: "—",
    role: "student",
    status: null,
    bio: "",
    avatar: avatarFor(authUser.id),
  };
}

function userFromProfile(
  row: ProfileRow,
  adminRole: string | null,
  authUser: AuthUser,
): User {
  const parts: string[] = [];
  if (row.academic_level) parts.push(row.academic_level);
  if (row.academic_year) parts.push(row.academic_year);
  if (parts.length === 0 && row.level) parts.push(`المستوى ${row.level}`);

  const meta = (authUser.user_metadata ?? {}) as Record<string, string | undefined>;
  return {
    id: row.id,
    name: row.display_name || row.full_name || meta.full_name || meta.name || "عضو Vertex",
    username:
      row.username || authUser.email?.split("@")[0] || `user-${row.id.slice(0, 8)}`,
    usernameChangedAt: row.last_username_changed_at ?? null,
    usernameChangesCount: row.username_changes_count ?? 0,
    grade: parts.join(" · ") || "—",
    // admins.role wins; otherwise profiles.is_moderator (student supervisor).
    role: adminRole
      ? vertexRole(adminRole)
      : row.is_moderator
        ? "moderator"
        : "student",
    status: null,
    bio: "",
    avatar: avatarFor(row.id),
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [prefsReady, setPrefsReady] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const ready = prefsReady && authReady;
  const [authed, setAuthed] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profileMissing, setProfileMissing] = useState(false);
  const [meId, setMeId] = useState<string>(ME_ID);
  const [users, setUsers] = useState<User[]>(USERS);
  const [channels, setChannels] = useState<Channel[]>(DM_CHANNELS);
  const [messages, setMessages] = useState<Record<string, Message[]>>(DM_MESSAGES);
  const [forums, setForums] = useState<Forum[]>([]);
  const [threads, setThreads] = useState<CommunityThread[]>([]);
  const [threadMsgs, setThreadMsgs] = useState<Record<string, Message[]>>({});
  const [polls, setPolls] = useState<Record<string, Poll>>({});
  const [savedItems, setSavedItems] = useState<Record<string, SavedItem[]>>({});
  const [messageThreads, setMessageThreads] = useState<Record<string, Message[]>>({});
  const [threadCounts, setThreadCounts] = useState<Record<string, number>>({});
  const [xpByUser, setXpByUser] = useState<Record<string, UserXp>>({});
  const [xpLeaderboard, setXpLeaderboard] = useState<XpLeaderRow[]>([]);
  const [focusDnd, setFocusDndState] = useState(false);
  const [forumGroups, setForumGroups] = useState<
    { id: string; slug: string; name: string; description: string }[]
  >([]);
  const forumGroupsRef = useRef<
    { id: string; slug: string; name: string; description: string }[]
  >([]);
  const [dmConvs, setDmConvs] = useState<DmConvRow[]>([]);
  const dmConvRef = useRef<Map<string, DmConvRow>>(new Map());
  /** channelId -> load failure (drives the error+retry UI instead of skeletons) */
  const [messageErrors, setMessageErrors] = useState<Record<string, string>>({});
  /** true once loadCommunity finished (success or failure) — gates pending opens */
  const [communityReady, setCommunityReady] = useState(false);
  /** platform admin flag (admins.role admin/super_admin) — null = not checked yet */
  const [isAdmin, setIsAdmin] = useState(false);
  const isAdminRef = useRef<boolean | null>(null);
  const pendingOpensRef = useRef<Set<string>>(new Set());
  const pendingDmOpensRef = useRef<Set<string>>(new Set());
  const [soundOn, setSoundOnState] = useState(true);
  const [theme, setThemeState] = useState<Theme>("dark");
  const [notifPermission, setNotifPermission] = useState<NotifPermission>("default");
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  /** Incoming pending DM requests derived from real conversations. */
  const dmRequests = useMemo<DmRequest[]>(
    () =>
      dmConvs
        .filter((c) => c.status === "pending" && !c.i_am_requester)
        .map((c) => ({ id: c.id, userId: c.partner_id, note: "طلب محادثة خاصة" })),
    [dmConvs],
  );
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusDndRef = useRef(false);

  // Hydrate persisted preferences (client only).
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const t = localStorage.getItem(LS.theme);
        if (t === "light" || t === "dark") setThemeState(t);
        const s = localStorage.getItem(LS.sound);
        if (s !== null) setSoundOnState(s === "1");
      } catch {
        /* storage unavailable */
      }
      setNotifPermission(
        typeof Notification === "undefined"
          ? "unsupported"
          : (Notification.permission as NotifPermission),
      );
      setPrefsReady(true);
    });
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute("content", theme === "dark" ? "#06080B" : "#F4F5F7");
  }, [theme]);

  const notify = useCallback((msg: string) => {
    // Focus DND: hide routine toasts, keep errors and focus/fun milestones.
    if (
      focusDndRef.current &&
      !/تركيز|راحة|XP|تعذر|خطأ|فشل|مشكلة/.test(msg)
    ) {
      return;
    }
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const setFocusDnd = useCallback((v: boolean) => {
    focusDndRef.current = v;
    setFocusDndState(v);
  }, []);

  const authUserRef = useRef<AuthUser | null>(null);
  const profileLoadedFor = useRef<string | null>(null);
  const knownUserIds = useRef<Set<string>>(new Set(USERS.map((u) => u.id)));
  const slugByGroupIdRef = useRef<Map<string, string>>(new Map());
  const groupIdBySlugRef = useRef<Map<string, string>>(new Map());
  const loadedGroupsRef = useRef<Set<string>>(new Set());
  const threadMsgsRef = useRef<Record<string, Message[]>>({});
  const outboxFlushingRef = useRef(false);

  useEffect(() => {
    authUserRef.current = session?.user ?? null;
  }, [session]);

  /** Load public.profiles (+ admins role) for the signed-in user and upsert `me`. */
  const fetchProfile = useCallback(
    async (authUser: AuthUser) => {
      if (profileLoadedFor.current === authUser.id) return;
      profileLoadedFor.current = authUser.id;
      try {
        const sb = getSupabase();
        const { data: row, error } = await sb
          .from("profiles")
          .select(
            "id, username, full_name, display_name, level, academic_level, academic_year, is_moderator, last_username_changed_at, username_changes_count",
          )
          .eq("id", authUser.id)
          .maybeSingle();
        if (error) throw error;

        let adminRole: string | null = null;
        try {
          const { data: adm } = await sb
            .from("admins")
            .select("role")
            .eq("user_id", authUser.id)
            .maybeSingle();
          adminRole = (adm as { role: string | null } | null)?.role ?? null;
        } catch {
          /* admins table not readable — keep default role */
        }
        const admin = isAdminRole(adminRole);
        isAdminRef.current = admin;
        setIsAdmin(admin);

        const mapped = row
          ? userFromProfile(row as ProfileRow, adminRole, authUser)
          : userFromAuth(authUser);
        setProfileMissing(!row);
        if (!row) {
          notify("تم تسجيل الدخول، لكن لم نجد ملفك في profiles بعد — تواصل مع إدارة المنصة.");
        }
        setUsers((prev) => {
          const idx = prev.findIndex((u) => u.id === mapped.id);
          if (idx < 0) return [...prev, mapped];
          const next = [...prev];
          next[idx] = mapped;
          return next;
        });
        setMeId(mapped.id);
      } catch {
        // Network/RLS failure — fall back to auth metadata so the UI never crashes.
        profileLoadedFor.current = null;
        setProfileMissing(true);
        const fallback = userFromAuth(authUser);
        setUsers((prev) =>
          prev.some((u) => u.id === fallback.id) ? prev : [...prev, fallback],
        );
        setMeId(fallback.id);
      }
    },
    [notify],
  );

  /** Map a gateway message row (already decrypted) to UI Message. */
  const rowToUiMessage = useCallback(
    (r: CommunityMessageRow, reactions?: Record<string, string[]>): Message => {
      const raw = r.is_deleted ? "" : (r.content ?? "");
      // Fail-safe: if an envelope ever leaks through undecrypted, never crash.
      const safe = raw.startsWith("enc.aes256gcm.v1:") ? "[رسالة مشفرة]" : raw;
      const marker = parseVoiceMarker(safe);
      const voiceUrl = r.media_url ?? marker?.url ?? undefined;
      const voice =
        marker && voiceUrl ? { url: voiceUrl, duration: marker.duration } : undefined;
      const text = voice
        ? ""
        : safe ||
          (r.message_type && r.message_type !== "text"
            ? r.file_name
              ? `📎 ${r.file_name}`
              : "📎 مرفق"
            : "");
      return {
        id: r.id,
        authorId: r.sender_id,
        text,
        time: messageTime(r.created_at),
        replyTo: r.reply_to_id ?? undefined,
        reactions: reactions ?? {},
        pinned: !!r.is_pinned,
        deleted: !!r.is_deleted,
        edited: !!r.is_edited,
        voice,
        createdAt: r.created_at,
        threadRootId: r.thread_root_id ?? undefined,
      };
    },
    [],
  );

  /** Fetch aggregated reactions for a set of message ids. */
  const fetchReactions = useCallback(
    async (ids: string[]): Promise<Record<string, Record<string, string[]>>> => {
      if (!ids.length) return {};
      try {
        const sb = getSupabase();
        const { data } = await sb
          .from("community_message_reactions")
          .select("message_id, emoji, user_id")
          .in("message_id", ids);
        const out: Record<string, Record<string, string[]>> = {};
        for (const r of (data ?? []) as ReactionRow[]) {
          const bucket = (out[r.message_id] ??= {});
          (bucket[r.emoji] ??= []).push(r.user_id);
        }
        return out;
      } catch {
        return {};
      }
    },
    [],
  );

  /** Load reply counts + open a message thread for the drawer. */
  const loadThreadCounts = useCallback(async (groupId: string) => {
    if (isOffline()) return;
    try {
      const { data, error } = await getSupabase().rpc("community_thread_counts", {
        p_group_id: groupId,
      });
      if (error) return;
      const map = (data ?? {}) as Record<string, number>;
      setThreadCounts((prev) => ({ ...prev, ...map }));
    } catch {
      /* counts are best-effort */
    }
  }, []);

  /** Load a message thread (root + replies) for the drawer. */
  const openMessageThread = useCallback(
    async (rootId: string) => {
      if (isOffline()) return;
      try {
        const sb = getSupabase();
        const { data: ids, error } = await sb.rpc("community_message_thread_ids", {
          p_root_id: rootId,
        });
        if (error || !Array.isArray(ids) || !ids.length) return;
        const rows = await communityGetMessagesByIds(ids as string[]);
        const reactions = await fetchReactions(rows.map((r) => r.id));
        const mapped = rows
          .map((r) => rowToUiMessage(r, reactions[r.id]))
          .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
        setMessageThreads((prev) => ({ ...prev, [rootId]: mapped }));
        const root = rows.find((r) => r.id === rootId);
        if (root) {
          setUsers((prev) =>
            prev.some((u) => u.id === root.sender_id)
              ? prev
              : [...prev, userFromMessageRow(root)],
          );
          knownUserIds.current.add(root.sender_id);
        }
      } catch {
        /* thread load failed — drawer shows cached/empty */
      }
    },
    [fetchReactions, rowToUiMessage],
  );

  /** DM: mark incoming messages read so the partner sees ✓✓ emerald. */
  const markDmRead = useCallback(
    (convId: string) => {
      if (isOffline()) return;
      void getSupabase()
        .rpc("dm_mark_read", { p_conversation_id: convId })
        .then(({ data }) => {
          if (data?.success !== false) {
            setMessages((prev) => ({
              ...prev,
              [convId]: (prev[convId] ?? []).map((m) =>
                m.authorId === meId
                  ? m
                  : { ...m, isRead: true, readAt: new Date().toISOString() },
              ),
            }));
          }
        });
    },
    [meId],
  );

  const loadXp = useCallback(async () => {
    if (isOffline()) return;
    try {
      const { data, error } = await getSupabase()
        .from("user_xp")
        .select("user_id, xp, helpful_count")
        .limit(5000);
      if (error) throw error;
      const map: Record<string, UserXp> = {};
      for (const r of (data ?? []) as { user_id: string; xp: number; helpful_count: number }[]) {
        map[r.user_id] = { xp: r.xp ?? 0, helpfulCount: r.helpful_count ?? 0 };
      }
      setXpByUser(map);
    } catch {
      /* XP badges are best-effort offline */
    }
  }, []);

  /** Top-10 leaderboard via RPC (profiles joined server-side). */
  const refreshXpLeaderboard = useCallback(async () => {
    if (isOffline()) return;
    try {
      const { data, error } = await getSupabase().rpc("get_xp_leaderboard", {
        p_limit: 10,
      });
      if (error) throw error;
      const rows = (Array.isArray(data) ? data : []) as {
        user_id: string;
        xp: number;
        helpful_count: number;
        display_name: string | null;
        full_name: string | null;
        username: string | null;
        academic_level: string | null;
        academic_year: string | null;
        is_moderator: boolean | null;
      }[];
      setXpLeaderboard(
        rows.map((r) => ({
          userId: r.user_id,
          xp: r.xp ?? 0,
          helpfulCount: r.helpful_count ?? 0,
          name: r.display_name || r.full_name || r.username || "عضو",
          username: r.username || `user-${r.user_id.slice(0, 8)}`,
          grade: [r.academic_level, r.academic_year].filter(Boolean).join(" · ") || "—",
          role: r.is_moderator ? "moderator" : "student",
          isModerator: !!r.is_moderator,
        })),
      );
    } catch {
      /* leaderboard unavailable — sheet shows cached/empty state */
    }
  }, []);

  /**
   * Point-read decrypted rows with one automatic retry — realtime INSERTs can
   * race replication, and a transient gateway error shouldn't drop a message.
   */
  const getCommunityRows = useCallback(async (ids: string[]) => {
    try {
      return await communityGetMessagesByIds(ids);
    } catch {
      await new Promise((r) => setTimeout(r, 800));
      try {
        return await communityGetMessagesByIds(ids);
      } catch {
        return [];
      }
    }
  }, []);

  /** Register thread authors into `users` and refresh the thread list. */
  const refreshThreads = useCallback(async () => {
    const groups = forumGroupsRef.current;
    if (!groups.length) return;
    const all: CommunityThread[] = [];
    for (const g of groups) {
      try {
        all.push(...(await communityListThreads(g.id)));
      } catch {
        /* forum group unreachable — keep previous threads */
      }
    }
    setUsers((prev) => {
      let next = prev;
      for (const t of all) {
        if (next.some((u) => u.id === t.author_id)) continue;
        next = [...next, userFromThread(t)];
        knownUserIds.current.add(t.author_id);
      }
      return next;
    });
    setThreads(all);
  }, []);

  /** Load a thread's decrypted messages (oldest-first) into threadMsgs. */
  const openThread = useCallback(
    (threadId: string) => {
      if (!UUID_RE.test(threadId)) return;
      void (async () => {
        try {
          const rows = await communityGetThreadMessages(threadId);
          const reactions = await fetchReactions(rows.map((r) => r.id));
          const authors = new Map<string, User>();
          const mapped = rows.map((r) => {
            authors.set(r.sender_id, userFromMessageRow(r));
            return rowToUiMessage(r, reactions[r.id]);
          });
          setUsers((prev) => {
            let next = prev;
            for (const u of authors.values()) {
              const idx = next.findIndex((x) => x.id === u.id);
              if (idx < 0) next = [...next, u];
              else {
                const copy = [...next];
                copy[idx] = u;
                next = copy;
              }
            }
            return next;
          });
          for (const id of authors.keys()) knownUserIds.current.add(id);
          threadMsgsRef.current = { ...threadMsgsRef.current, [threadId]: mapped };
          setThreadMsgs(threadMsgsRef.current);
        } catch {
          /* thread unavailable — ThreadView shows its empty state */
        }
      })();
    },
    [fetchReactions, rowToUiMessage],
  );

  /** Load groups (RPC) -> sidebar channels, then latest messages per group. */
  const loadCommunity = useCallback(async () => {
    try {
      const sb = getSupabase();
      const { data, error } = await sb.rpc("get_community_groups");
      if (error || !data?.success) return;

      const entries = (data.groups ?? []) as CommunityGroupEntry[];

      // Platform admins bypass the batch/level filter: merge every group row.
      const uid = authUserRef.current?.id;
      let admin = isAdminRef.current;
      if (admin === null && uid) {
        try {
          const { data: adm } = await sb
            .from("admins")
            .select("role")
            .eq("user_id", uid)
            .maybeSingle();
          admin = isAdminRole((adm as { role: string | null } | null)?.role);
        } catch {
          admin = false;
        }
        isAdminRef.current = admin;
        setIsAdmin(admin);
      }
      if (admin && uid) {
        // Best-effort: create real membership rows so the gateway/RPCs that
        // check community_group_members treat the admin as a member. Requires
        // the admin_join_all_community_groups() migration — safe to ignore.
        try {
          await sb.rpc("admin_join_all_community_groups");
        } catch {
          /* migration not applied yet — synthesized membership still applies */
        }
        try {
          const { data: allGroups } = await sb
            .from("community_groups")
            .select(
              "id,slug,kind,batch_key,name_ar,name_en,description_ar,description_en,avatar_url,is_verified,announcement_mode",
            );
          const known = new Set(entries.map((e) => e.group.id));
          const missing = ((allGroups ?? []) as CommunityGroupJson[]).filter(
            (g) => g?.id && !known.has(g.id),
          );
          if (missing.length) {
            const counts = new Map<string, number>();
            try {
              const { data: mems } = await sb
                .from("community_group_members")
                .select("group_id");
              for (const r of (mems ?? []) as { group_id: string }[]) {
                counts.set(r.group_id, (counts.get(r.group_id) ?? 0) + 1);
              }
            } catch {
              /* member counts are cosmetic — skip on failure */
            }
            for (const g of missing) {
              entries.push({
                group: { ...g, member_count: counts.get(g.id) ?? 0 },
                status: "member",
                membership: adminMembership(g.id, uid),
              });
            }
          }
        } catch {
          /* groups table unreadable — keep the RPC-filtered list */
        }
      }

      const channelsNext: Channel[] = [];
      const slugByGroupId = new Map<string, string>();
      const groupIdBySlug = new Map<string, string>();
      const forumEntries = entries.filter((e) => e.group.kind === "forum");

      for (const e of entries) {
        // Register every group (incl. forum) so thread actions can resolve ids.
        slugByGroupId.set(e.group.id, e.group.slug);
        groupIdBySlug.set(e.group.slug, e.group.id);
        const ch = groupToChannel(e);
        if (ch) channelsNext.push(ch);
      }
      channelsNext.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
      groupIdBySlugRef.current = groupIdBySlug;
      slugByGroupIdRef.current = slugByGroupId;
      setChannels((prev) => [...channelsNext, ...prev.filter((c) => c.kind === "dm")]);

      // Forum groups -> sidebar "منتديات الأسئلة" + community_threads list.
      const fg = forumEntries.map((e) => ({
        id: e.group.id,
        slug: e.group.slug,
        name: e.group.name_ar,
        description: e.group.description_ar ?? "",
      }));
      forumGroupsRef.current = fg;
      setForumGroups(fg);
      setForums(
        fg.map((f) => ({
          id: f.slug,
          name: f.name,
          description: f.description,
          unread: 0,
          pinned: false,
          muted: false,
        })),
      );
      // state action auto-joins forum membership, then list threads.
      for (const e of forumEntries) {
        try {
          await communityGroupState(e.group.slug);
        } catch {
          /* membership ensure failed — threads call will surface join_required */
        }
      }
      await refreshThreads();
      void loadXp();
      void refreshXpLeaderboard();

      const msgs: Record<string, Message[]> = {};
      const authors = new Map<string, User>();
      for (const e of entries) {
        const ch = groupToChannel(e);
        if (!ch) continue;
        try {
          const rows = await communityListMessages(e.group.id);
          if (!rows.length) {
            msgs[ch.id] = [];
            continue;
          }
          // Gateway returns oldest-first already.
          const reactions = await fetchReactions(rows.map((r) => r.id));
          const mapped: Message[] = [];
          for (const r of rows) {
            authors.set(r.sender_id, userFromMessageRow(r));
            mapped.push(rowToUiMessage(r, reactions[r.id]));
          }
          msgs[ch.id] = mapped;
          loadedGroupsRef.current.add(ch.id);
          void loadThreadCounts(e.group.id);
        } catch (err) {
          // One unreachable group must not starve the rest — flag it so the
          // chat view can show a retry state instead of an endless skeleton.
          vertexMonitor.error(`loadCommunity messages ${ch.id}: ${(err as Error)?.message ?? err}`, {
            meta: { slug: ch.id },
          });
          setMessageErrors((prev) => ({ ...prev, [ch.id]: "load_failed" }));
        }
      }

      setUsers((prev) => {
        let next = prev;
        for (const u of authors.values()) {
          const idx = next.findIndex((x) => x.id === u.id);
          if (idx < 0) next = [...next, u];
          else {
            const copy = [...next];
            copy[idx] = u;
            next = copy;
          }
        }
        return next;
      });
      for (const id of authors.keys()) knownUserIds.current.add(id);
      setMessages((prev) => ({ ...prev, ...msgs }));
    } catch {
      /* community RPCs unavailable — stay on mock DMs */
    } finally {
      // However this ends, pending channel opens can now resolve their ids.
      setCommunityReady(true);
    }
  }, [fetchReactions, loadXp, refreshThreads, refreshXpLeaderboard, rowToUiMessage]);

  /** Re-fetch reactions for one message and patch local state. */
  const refreshReactions = useCallback(
    async (messageId: string) => {
      const reactions = await fetchReactions([messageId]);
      const map = reactions[messageId] ?? {};
      setMessages((prev) => {
        let changed = false;
        const next: Record<string, Message[]> = {};
        for (const [k, arr] of Object.entries(prev)) {
          next[k] = arr.map((m) => {
            if (m.id !== messageId) return m;
            changed = true;
            return { ...m, reactions: map };
          });
        }
        return changed ? next : prev;
      });
    },
    [fetchReactions],
  );

  /** Apply a realtime payload for a message that lives inside a thread. */
  const handleThreadMessage = useCallback(
    (row: CommunityMessageRow, event: "INSERT" | "UPDATE") => {
      const threadId = row.thread_id;
      if (!threadId) return;
      void (async () => {
        const rows = await getCommunityRows([row.id]);
        const fresh = rows[0];
        const current = threadMsgsRef.current[threadId];
        // Thread not open — nothing to patch locally; reply_count refresh below.
        if (!current) {
          void refreshThreads();
          return;
        }
        if (!fresh) {
          if (event === "UPDATE") {
            const next = current.map((m) =>
              m.id === row.id ? { ...m, deleted: true, text: "" } : m,
            );
            threadMsgsRef.current = { ...threadMsgsRef.current, [threadId]: next };
            setThreadMsgs(threadMsgsRef.current);
          }
          return;
        }
        const msg = rowToUiMessage(fresh, (await fetchReactions([fresh.id]))[fresh.id]);
        setUsers((prev) =>
          prev.some((u) => u.id === msg.authorId)
            ? prev
            : [...prev, userFromMessageRow(fresh)],
        );
        knownUserIds.current.add(fresh.sender_id);
        const exists = current.some((m) => m.id === fresh.id);
        const next = exists
          ? current.map((m) => (m.id === fresh.id ? msg : m))
          : [...current, msg];
        threadMsgsRef.current = { ...threadMsgsRef.current, [threadId]: next };
        setThreadMsgs(threadMsgsRef.current);
        void refreshThreads();
      })();
    },
    [fetchReactions, getCommunityRows, refreshThreads, rowToUiMessage],
  );

  /** Apply a realtime payload for a Slack-style message thread reply. */
  const handleMessageThread = useCallback(
    (row: CommunityMessageRow, event: "INSERT" | "UPDATE") => {
      const rootId = row.thread_root_id;
      if (!rootId) return;
      void (async () => {
        const rows = await getCommunityRows([row.id]);
        const fresh = rows[0];
        setThreadCounts((prev) => ({
          ...prev,
          [rootId]: Math.max(0, (prev[rootId] ?? 0) + (event === "INSERT" ? 1 : 0)),
        }));
        if (!fresh) {
          if (event === "UPDATE") {
            setMessageThreads((prev) => ({
              ...prev,
              [rootId]: (prev[rootId] ?? []).map((m) =>
                m.id === row.id ? { ...m, deleted: true, text: "" } : m,
              ),
            }));
          }
          return;
        }
        const msg = rowToUiMessage(fresh, (await fetchReactions([fresh.id]))[fresh.id]);
        setUsers((prev) =>
          prev.some((u) => u.id === msg.authorId)
            ? prev
            : [...prev, userFromMessageRow(fresh)],
        );
        knownUserIds.current.add(fresh.sender_id);
        setMessageThreads((prev) => {
          const arr = prev[rootId] ?? [];
          if (arr.some((m) => m.id === fresh.id)) {
            return {
              ...prev,
              [rootId]: arr.map((m) => (m.id === fresh.id ? msg : m)),
            };
          }
          return { ...prev, [rootId]: [...arr, msg] };
        });
        // Thread replies never belong in the main feed.
        setMessages((prev) => {
          let changed = false;
          const next: Record<string, Message[]> = {};
          for (const [k, list] of Object.entries(prev)) {
            const filtered = list.filter((m) => m.id !== fresh.id);
            if (filtered.length !== list.length) changed = true;
            next[k] = filtered;
          }
          return changed ? next : prev;
        });
      })();
    },
    [fetchReactions, getCommunityRows, rowToUiMessage],
  );

  /** Apply a realtime community_messages payload to local state. */
  const handleCommunityChange = useCallback(
    (row: CommunityMessageRow, event: "INSERT" | "UPDATE") => {
      // Messages posted inside a Q&A thread never appear in the group feed.
      if (row.thread_id) {
        handleThreadMessage(row, event);
        return;
      }
      // Forum groups have a slug but no chat channel — skip feed updates.
      if (forumGroupsRef.current.some((g) => g.id === row.group_id)) return;
      const slug = slugByGroupIdRef.current.get(row.group_id);
      if (!slug) return;
      // Slack-style message threads: replies live outside the main feed.
      if (row.thread_root_id) {
        handleMessageThread(row, event);
        return;
      }
      if (event === "INSERT") {
        void (async () => {
          // Realtime payload carries no plaintext — fetch the decrypted row.
          const rows = await getCommunityRows([row.id]);
          const fresh = rows[0];
          if (!fresh) return;
          const msg = rowToUiMessage(fresh, (await fetchReactions([fresh.id]))[fresh.id]);
          setUsers((prev) =>
            prev.some((u) => u.id === msg.authorId)
              ? prev
              : [...prev, userFromMessageRow(fresh)],
          );
          knownUserIds.current.add(fresh.sender_id);
          setMessages((prev) => {
            const arr = prev[slug] ?? [];
            if (arr.some((m) => m.id === fresh.id)) return prev;
            return { ...prev, [slug]: [...arr, msg] };
          });
        })();
      } else {
        void (async () => {
          const rows = await getCommunityRows([row.id]);
          const fresh = rows[0];
          if (!fresh) {
            // Point read filters is_deleted — an UPDATE that vanished means
            // the message was just deleted.
            setMessages((prev) => {
              let changed = false;
              const next: Record<string, Message[]> = {};
              for (const [k, arr] of Object.entries(prev)) {
                next[k] = arr.map((m) => {
                  if (m.id !== row.id) return m;
                  changed = true;
                  return { ...m, deleted: true, text: "" };
                });
              }
              return changed ? next : prev;
            });
            return;
          }
          const msg = rowToUiMessage(fresh, (await fetchReactions([fresh.id]))[fresh.id]);
          setMessages((prev) => {
            const arr = prev[slug];
            if (!arr?.some((m) => m.id === fresh.id)) return prev;
            return {
              ...prev,
              [slug]: arr.map((m) => (m.id === fresh.id ? msg : m)),
            };
          });
        })();
      }
    },
    [fetchReactions, getCommunityRows, handleMessageThread, handleThreadMessage, rowToUiMessage],
  );

  const setMessageError = useCallback((channelId: string, code?: string) => {
    setMessageErrors((prev) => {
      if (code === undefined) {
        if (!(channelId in prev)) return prev;
        const next = { ...prev };
        delete next[channelId];
        return next;
      }
      if (prev[channelId] === code) return prev;
      return { ...prev, [channelId]: code };
    });
  }, []);

  /** Load polls + votes for one community group into `polls` (keyed by message id). */
  const fetchPollsForGroup = useCallback(async (groupId: string) => {
    try {
      const sb = getSupabase();
      const { data: pollRows, error } = await sb
        .from("community_polls")
        .select("id, message_id, group_id, creator_id, question, options, allow_multiple, created_at")
        .eq("group_id", groupId);
      if (error) return;
      const rows = (pollRows ?? []) as {
        id: string;
        message_id: string;
        group_id: string;
        creator_id: string;
        question: string;
        options: string[];
        allow_multiple: boolean;
        created_at: string;
      }[];
      const ids = rows.map((p) => p.id);
      const votesByPoll: Record<string, Record<number, string[]>> = {};
      if (ids.length) {
        const { data: voteRows } = await sb
          .from("community_poll_votes")
          .select("poll_id, user_id, option_index")
          .in("poll_id", ids);
        for (const v of (voteRows ?? []) as {
          poll_id: string;
          user_id: string;
          option_index: number;
        }[]) {
          const bucket = (votesByPoll[v.poll_id] ??= {});
          (bucket[v.option_index] ??= []).push(v.user_id);
        }
      }
      setPolls((prev) => {
        const next = { ...prev };
        const seen = new Set<string>();
        for (const p of rows) {
          seen.add(p.message_id);
          next[p.message_id] = {
            id: p.id,
            messageId: p.message_id,
            groupId: p.group_id,
            creatorId: p.creator_id,
            question: p.question,
            options: p.options ?? [],
            allowMultiple: !!p.allow_multiple,
            votes: votesByPoll[p.id] ?? {},
            createdAt: p.created_at,
          };
        }
        // Drop cached polls for this group's messages that no longer exist.
        for (const [mid, poll] of Object.entries(next)) {
          if (poll.groupId === groupId && !seen.has(mid)) delete next[mid];
        }
        return next;
      });
    } catch {
      /* polls unavailable — chat still works */
    }
  }, []);

  /** Load Smart Vault rows for one community channel. */
  const loadSavedItems = useCallback(
    async (channelId: string, includeSnippets = false) => {
      const groupId = groupIdBySlugRef.current.get(channelId);
      if (!groupId || isOffline()) return;
      try {
        const { data, error } = await getSupabase()
          .from("community_saved_items")
          .select("id, group_id, message_id, title, subject_tag, created_by, created_at")
          .eq("group_id", groupId)
          .order("created_at", { ascending: false })
          .limit(300);
        if (error) throw error;

        const rows = (data ?? []) as {
          id: string;
          group_id: string;
          message_id: string;
          title: string;
          subject_tag: string | null;
          created_by: string;
          created_at: string;
        }[];

        const fetchedSnippets: Record<string, string> = {};
        if (includeSnippets && rows.length) {
          const ids = [
            ...new Set(rows.map((r) => r.message_id).filter((id) => UUID_RE.test(id))),
          ].slice(0, 240);
          for (let i = 0; i < ids.length; i += 60) {
            try {
              const msgs = await communityGetMessagesByIds(ids.slice(i, i + 60));
              for (const r of msgs) {
                const content = r.content ?? "";
                fetchedSnippets[r.id] = parseVoiceMarker(content)
                  ? "🎤 رسالة صوتية"
                  : content || (r.file_name ? `📎 ${r.file_name}` : "");
              }
            } catch {
              /* previews are best-effort — titles still render offline */
            }
          }
        }

        setSavedItems((prev) => {
          const previous = new Map(
            (prev[channelId] ?? []).map((item) => [item.messageId, item.snippet]),
          );
          return {
            ...prev,
            [channelId]: rows.map((r) => ({
              id: r.id,
              groupId: r.group_id,
              messageId: r.message_id,
              title: r.title,
              subjectTag: r.subject_tag,
              createdBy: r.created_by,
              createdAt: r.created_at,
              snippet:
                fetchedSnippets[r.message_id] ??
                previous.get(r.message_id) ??
                null,
            })),
          };
        });
      } catch (e) {
        vertexMonitor.error(`loadSavedItems ${channelId}: ${(e as Error)?.message ?? e}`, {
          meta: { channelId },
        });
        setSavedItems((prev) =>
          prev[channelId] ? prev : { ...prev, [channelId]: [] },
        );
      }
    },
    [],
  );

  /** Moderator/admin: pin a message into the group vault. */
  const saveMessageToVault = useCallback(
    async (
      channelId: string,
      messageId: string,
      title: string,
      subjectTag?: string | null,
    ) => {
      const groupId = groupIdBySlugRef.current.get(channelId);
      const cleanTitle = title.trim().slice(0, 200);
      const tag = subjectTag?.trim().slice(0, 80) || null;
      if (!groupId || !UUID_RE.test(messageId) || !cleanTitle) {
        notify("اكتب عنواناً مختصراً للملخص أولاً");
        return false;
      }
      if (isOffline()) {
        notify("التثبيت محتاج اتصال — تقدر تتصفح البنك المحفوظ offline");
        return false;
      }
      const uid = authUserRef.current?.id ?? (UUID_RE.test(meId) ? meId : null);
      if (!uid) {
        notify("يجب تسجيل الدخول أولاً");
        return false;
      }
      const target = (messages[channelId] ?? []).find((m) => m.id === messageId);
      try {
        const { data, error } = await getSupabase()
          .from("community_saved_items")
          .insert({
            group_id: groupId,
            message_id: messageId,
            title: cleanTitle,
            subject_tag: tag,
            created_by: uid,
          })
          .select("id, group_id, message_id, title, subject_tag, created_by, created_at")
          .single();
        if (error) {
          if (error.code === "23505") {
            notify("الرسالة مثبتة في بنك الملخصات من قبل ⭐");
            void loadSavedItems(channelId);
            return false;
          }
          throw error;
        }
        const row = data as {
          id: string;
          group_id: string;
          message_id: string;
          title: string;
          subject_tag: string | null;
          created_by: string;
          created_at: string;
        };
        const item: SavedItem = {
          id: row.id,
          groupId: row.group_id,
          messageId: row.message_id,
          title: row.title,
          subjectTag: row.subject_tag,
          createdBy: row.created_by,
          createdAt: row.created_at,
          snippet: target?.voice
            ? "🎤 رسالة صوتية"
            : target?.text
              ? target.text.slice(0, 220)
              : null,
        };
        setSavedItems((prev) => ({
          ...prev,
          [channelId]: [
            item,
            ...(prev[channelId] ?? []).filter((i) => i.messageId !== messageId),
          ],
        }));
        notify("تم التثبيت في بنك الملخصات ⭐");
        return true;
      } catch (e) {
        vertexMonitor.error(`saveMessageToVault ${messageId}: ${(e as Error)?.message ?? e}`);
        notify("تعذر التثبيت — تأكد من صلاحياتك أو اتصالك");
        return false;
      }
    },
    [loadSavedItems, meId, messages, notify],
  );

  /** Moderator/admin: remove a message from the group vault. */
  const unsaveMessage = useCallback(
    async (channelId: string, messageId: string) => {
      const groupId = groupIdBySlugRef.current.get(channelId);
      if (!groupId || !UUID_RE.test(messageId)) return false;
      if (isOffline()) {
        notify("الإزالة محتاجة اتصال بالإنترنت");
        return false;
      }
      try {
        const { error } = await getSupabase()
          .from("community_saved_items")
          .delete()
          .eq("group_id", groupId)
          .eq("message_id", messageId);
        if (error) throw error;
        setSavedItems((prev) => ({
          ...prev,
          [channelId]: (prev[channelId] ?? []).filter((i) => i.messageId !== messageId),
        }));
        notify("تمت الإزالة من بنك الملخصات");
        return true;
      } catch (e) {
        vertexMonitor.error(`unsaveMessage ${messageId}: ${(e as Error)?.message ?? e}`);
        notify("تعذر الإزالة من بنك الملخصات");
        return false;
      }
    },
    [notify],
  );

  /** Point-read one community message and merge it into the open channel. */
  const ensureChannelMessage = useCallback(
    async (channelId: string, messageId: string) => {
      if (!UUID_RE.test(messageId)) return null;
      const existing = (messages[channelId] ?? []).find((m) => m.id === messageId);
      if (existing) return existing;
      const groupId = groupIdBySlugRef.current.get(channelId);
      if (!groupId || isOffline()) return null;
      try {
        const rows = await communityGetMessagesByIds([messageId]);
        const row = rows.find((r) => r.id === messageId && r.group_id === groupId);
        if (!row) return null;
        const msg = rowToUiMessage(row, (await fetchReactions([row.id]))[row.id]);
        setUsers((prev) => {
          const author = userFromMessageRow(row);
          return prev.some((u) => u.id === author.id) ? prev : [...prev, author];
        });
        knownUserIds.current.add(row.sender_id);
        setMessages((prev) => {
          const arr = prev[channelId] ?? [];
          if (arr.some((m) => m.id === msg.id)) return prev;
          const next = [...arr, msg].sort(
            (a, b) =>
              (a.createdAt ?? "").localeCompare(b.createdAt ?? "") ||
              a.id.localeCompare(b.id),
          );
          return { ...prev, [channelId]: next };
        });
        return msg;
      } catch {
        return null;
      }
    },
    [fetchReactions, messages, rowToUiMessage],
  );

  /** Search all reachable pages of a group for an exact hashtag. */
  const searchChannelHashtag = useCallback(
    async (channelId: string, rawTag: string) => {
      const tag = normalizeHashtag(rawTag);
      if (!tag) return [];
      const local = (messages[channelId] ?? []).filter(
        (m) => !m.deleted && messageHasHashtag(m.text, tag),
      );
      const groupId = groupIdBySlugRef.current.get(channelId);
      if (!groupId || isOffline()) {
        return [...local].sort(
          (a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
        );
      }

      const found = new Map(local.map((m) => [m.id, m]));
      const authors = new Map<string, User>();
      let before: string | null = null;
      let pages = 0;
      try {
        while (pages < 20) {
          const rows = await communityListMessages(groupId, before, 200);
          if (!rows.length) break;
          const reactions = await fetchReactions(rows.map((r) => r.id));
          for (const r of rows) {
            if (r.thread_id || r.is_deleted) continue;
            if (!messageHasHashtag(r.content ?? "", tag)) continue;
            const msg = rowToUiMessage(r, reactions[r.id]);
            found.set(msg.id, msg);
            authors.set(r.sender_id, userFromMessageRow(r));
          }
          if (authors.size) {
            setUsers((prev) => {
              let next = prev;
              for (const u of authors.values()) {
                if (!next.some((x) => x.id === u.id)) next = [...next, u];
              }
              return next;
            });
            for (const id of authors.keys()) knownUserIds.current.add(id);
            authors.clear();
          }
          const oldest = rows[0]?.created_at;
          if (!oldest || rows.length < 200 || oldest === before) break;
          before = oldest;
          pages += 1;
        }
      } catch (e) {
        vertexMonitor.error(`searchChannelHashtag ${channelId}: ${(e as Error)?.message ?? e}`);
      }
      return [...found.values()].sort(
        (a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
      );
    },
    [fetchReactions, messages, rowToUiMessage],
  );

  /** Load (or reload) the decrypted message page for one community group. */
  const loadGroupMessages = useCallback(
    async (groupId: string, slug: string) => {
      try {
        const rows = await communityListMessages(groupId);
        const reactions = await fetchReactions(rows.map((r) => r.id));
        const authors = new Map<string, User>();
        const mapped = rows.map((r) => {
          authors.set(r.sender_id, userFromMessageRow(r));
          return rowToUiMessage(r, reactions[r.id]);
        });
        setUsers((prev) => {
          let next = prev;
          for (const u of authors.values()) {
            const idx = next.findIndex((x) => x.id === u.id);
            if (idx < 0) next = [...next, u];
            else {
              const copy = [...next];
              copy[idx] = u;
              next = copy;
            }
          }
          return next;
        });
        for (const id of authors.keys()) knownUserIds.current.add(id);
        setMessages((prev) => ({ ...prev, [slug]: mapped }));
        loadedGroupsRef.current.add(slug);
        setMessageError(slug);
        void fetchPollsForGroup(groupId);
      } catch (e) {
        vertexMonitor.error(`loadGroupMessages ${slug}: ${(e as Error)?.message ?? e}`, {
          meta: { slug },
        });
        setMessageError(slug, "load_failed");
      }
    },
    [fetchReactions, fetchPollsForGroup, rowToUiMessage, setMessageError],
  );

  /**
   * Called when a community channel is opened: ensures membership via the
   * gateway `state` action (auto-joins announcements/forum/staff), refreshes
   * the channel's permissions, and lazy-loads messages for members.
   */
  const openCommunityChannel = useCallback(
    (slug: string) => {
      const groupId = groupIdBySlugRef.current.get(slug);
      if (!authUserRef.current || (!groupId && !communityReady)) {
        // Session/community list still loading — retry once it settles.
        pendingOpensRef.current.add(slug);
        return;
      }
      if (!groupId) {
        // Community data settled and the slug still isn't known — the group
        // list RPC likely failed; treat as retry-able rather than "not found".
        vertexMonitor.error(`openCommunityChannel: unknown slug ${slug}`);
        setMessageError(slug, "load_failed");
        return;
      }
      pendingOpensRef.current.delete(slug);
      void (async () => {
        try {
          const state = await communityGroupState(slug);
          if (!state?.group) {
            vertexMonitor.error(`openCommunityChannel: no group for ${slug}`);
            setMessageError(slug, "not_found");
            return;
          }
          // Admins get full access to every group — never the join card.
          const admin = isAdminRef.current === true;
          const m = admin
            ? adminMembership(
                state.group.id,
                authUserRef.current?.id ?? meId,
              )
            : (state.membership ?? null);
          const status = (
            admin ? "member" : (state.join_status ?? "none")
          ) as Channel["memberStatus"];
          const canSend = m ? m.can_send : state.group.kind !== "announcements";
          setChannels((prev) =>
            prev.map((c) =>
              c.id === slug
                ? {
                    ...c,
                    canSend,
                    memberStatus: status,
                    canModerateHere:
                      !!m && (m.can_moderate_messages || m.is_admin || m.is_moderator),
                  }
                : c,
            ),
          );
          if (status === "member") {
            void loadSavedItems(slug);
            if (!loadedGroupsRef.current.has(slug)) {
              await loadGroupMessages(groupId, slug);
            }
          } else {
            // Non-members see the join card — still resolve the message list
            // key so the skeleton doesn't hang behind it.
            setMessages((prev) =>
              prev[slug] !== undefined ? prev : { ...prev, [slug]: [] },
            );
          }
        } catch (e) {
          vertexMonitor.error(`openCommunityChannel ${slug}: ${(e as Error)?.message ?? e}`, {
            meta: { slug },
          });
          setMessageError(slug, "load_failed");
        }
      })();
    },
    [loadGroupMessages, loadSavedItems, communityReady, setMessageError, meId],
  );

  /** Request membership for a platform/batch group (approval flow). */
  const requestJoin = useCallback(
    (slug: string) => {
      const groupId = groupIdBySlugRef.current.get(slug);
      if (!groupId) return;
      void (async () => {
        try {
          const sb = getSupabase();
          const { data, error } = await sb.rpc("request_community_membership", {
            p_group_id: groupId,
          });
          if (error) throw error;
          const status = (data as { status?: string } | null)?.status;
          if (status === "member") {
            notify("تم انضمامك للجروب 🎉");
            openCommunityChannel(slug);
          } else if (status === "pending") {
            notify("تم إرسال طلب الانضمام — بانتظار موافقة الإدارة");
            setChannels((prev) =>
              prev.map((c) => (c.id === slug ? { ...c, memberStatus: "pending" } : c)),
            );
          } else {
            const code = (data as { error?: string } | null)?.error;
            notify(COMMUNITY_ERROR_MESSAGES[code ?? ""] ?? "تعذر إرسال طلب الانضمام");
          }
        } catch {
          notify("تعذر إرسال طلب الانضمام");
        }
      })();
    },
    [notify, openCommunityChannel],
  );

  /** Load dm_conversations -> sidebar DM channels + dmRequests. */
  const loadDm = useCallback(async () => {
    try {
      const sb = getSupabase();
      const { data, error } = await sb.rpc("dm_list_conversations");
      if (error || !Array.isArray(data)) return;
      // Dedupe by conversation id — realtime refreshes must never double-list.
      const seen = new Set<string>();
      const rawConvs = (data as DmConvRow[]).filter((c) => {
        if (!c?.id || seen.has(c.id)) return false;
        seen.add(c.id);
        return true;
      });
      // Per-user hidden conversations ("delete for me") — DB rows plus a
      // localStorage fallback for deletes made while offline.
      const uid = authUserRef.current?.id;
      const hidden = hiddenDmLocal();
      if (uid) {
        try {
          const { data: hid } = await sb
            .from("dm_conversation_hidden")
            .select("conversation_id")
            .eq("user_id", uid);
          for (const r of (hid ?? []) as { conversation_id: string }[]) {
            hidden.add(r.conversation_id);
          }
        } catch {
          /* hidden list unavailable — local fallback still applies */
        }
      }
      const convs = rawConvs.filter((c) => !hidden.has(c.id));
      setDmConvs(convs);
      dmConvRef.current = new Map(convs.map((c) => [c.id, c]));
      const dmChannels = convs
        .filter((c) => c.status !== "rejected")
        .map(dmConvToChannel);
      setChannels((prev) => [...prev.filter((c) => c.kind !== "dm"), ...dmChannels]);
      setUsers((prev) => {
        let next = prev;
        for (const c of convs) {
          if (next.some((u) => u.id === c.partner_id)) continue;
          next = [...next, userFromDmPartner(c)];
          knownUserIds.current.add(c.partner_id);
        }
        return next;
      });
    } catch {
      /* DM RPCs unavailable — keep mock DMs */
    }
  }, []);

  /** Open a DM conversation: fetch messages, partner, status; mark read. */
  const openDmChannel = useCallback(
    (convId: string) => {
      if (!authUserRef.current) {
        pendingDmOpensRef.current.add(convId);
        return;
      }
      void (async () => {
        // Conv list may still be loading — fetch it once if unknown.
        if (!dmConvRef.current.has(convId)) await loadDm();
        const conv = dmConvRef.current.get(convId);
        if (!conv) {
          vertexMonitor.error(`openDmChannel: unknown conversation ${convId}`);
          setMessageError(convId, "not_found");
          return;
        }
        pendingDmOpensRef.current.delete(convId);
        try {
          const sb = getSupabase();
          const { data, error } = await sb.rpc("dm_get_messages", {
            p_conversation_id: convId,
          });
          if (error || !data?.success) {
            vertexMonitor.error(
              `openDmChannel ${convId}: ${error?.message ?? "dm_get_messages failed"}`,
            );
            setMessageError(convId, "load_failed");
            return;
          }
          const rows = (data.messages ?? []) as DmMessageRow[];
          const mapped: Message[] = rows.map(dmRowToUiMessage);
          setMessages((prev) => ({ ...prev, [convId]: mapped }));
          setMessageError(convId);
          const status = (data.status as string) ?? conv.status;
          if (status !== conv.status) {
            setDmConvs((prev) =>
              prev.map((c) => (c.id === convId ? { ...c, status } : c)),
            );
            dmConvRef.current.set(convId, { ...conv, status });
            setChannels((prev) =>
              prev.map((c) => (c.id === convId ? { ...c, memberStatus: status } : c)),
            );
          }
          void sb.rpc("dm_mark_read", { p_conversation_id: convId });
          setChannels((prev) =>
            prev.map((c) => (c.id === convId ? { ...c, unread: 0 } : c)),
          );
        } catch (e) {
          vertexMonitor.error(`openDmChannel ${convId}: ${(e as Error)?.message ?? e}`);
          setMessageError(convId, "load_failed");
        }
      })();
    },
    [loadDm, setMessageError],
  );

  // Flush channel opens that fired before session/community data was ready.
  useEffect(() => {
    if (!communityReady) return;
    const pending = [...pendingOpensRef.current];
    pendingOpensRef.current.clear();
    for (const slug of pending) openCommunityChannel(slug);
    const pendingDm = [...pendingDmOpensRef.current];
    pendingDmOpensRef.current.clear();
    for (const id of pendingDm) openDmChannel(id);
  }, [communityReady, openCommunityChannel, openDmChannel]);

  /** Restore the last-known snapshot from IndexedDB for instant offline paint. */
  const hydrateOffline = useCallback(async (userId: string) => {
    const snap = await offlineGet<OfflineSnapshot>("snapshot");
    if (!snap || snap.userId !== userId) return;
    if (snap.users?.length) setUsers(snap.users);
    if (snap.meId) setMeId(snap.meId);
    if (snap.channels) setChannels(snap.channels);
    if (snap.messages) setMessages(snap.messages);
    if (snap.forums) setForums(snap.forums);
    if (snap.threads) setThreads(snap.threads);
    if (snap.threadMsgs) {
      threadMsgsRef.current = snap.threadMsgs;
      setThreadMsgs(snap.threadMsgs);
    }
    if (snap.dmConvs) {
      setDmConvs(snap.dmConvs);
      dmConvRef.current = new Map(snap.dmConvs.map((c) => [c.id, c]));
    }
    const fg = snap.forumGroups ?? [];
    forumGroupsRef.current = fg;
    setForumGroups(fg);
    if (snap.groupIdBySlug?.length) {
      groupIdBySlugRef.current = new Map(snap.groupIdBySlug);
      slugByGroupIdRef.current = new Map(
        snap.groupIdBySlug.map(([slug, gid]) => [gid, slug]),
      );
    }
    if (snap.polls) setPolls(snap.polls);
    if (snap.savedItems) setSavedItems(snap.savedItems);
    if (snap.xpByUser) setXpByUser(snap.xpByUser);
    if (snap.xpLeaderboard) setXpLeaderboard(snap.xpLeaderboard);
  }, []);

  /**
   * Flush the IndexedDB outbox in order. Stops on the first network failure
   * (retried on the next `online` event); drops items rejected permanently.
   */
  const flushOutbox = useCallback(async () => {
    if (outboxFlushingRef.current || isOffline() || !authUserRef.current) return;
    outboxFlushingRef.current = true;
    try {
      const items = await outboxAll();
      for (const item of items) {
        const pendingId = `pending-${item.id}`;
        const dropPending = () =>
          setMessages((prev) => ({
            ...prev,
            [item.channelId]: (prev[item.channelId] ?? []).filter(
              (m) => m.id !== pendingId,
            ),
          }));
        try {
          if (item.isDm) {
            const { data, error } = await getSupabase().rpc("dm_send_message", {
              p_conversation_id: item.channelId,
              p_content: item.text,
            });
            if (error) throw error;
            if (data?.success === false) throw new Error("dm_send_failed");
            const row = data?.message as {
              id: string;
              sender_id: string;
              content: string | null;
              created_at: string;
            } | null;
            setMessages((prev) => {
              const base = (prev[item.channelId] ?? []).filter(
                (m) => m.id !== pendingId,
              );
              if (!row?.id || base.some((m) => m.id === row.id)) {
                return { ...prev, [item.channelId]: base };
              }
              return {
                ...prev,
                [item.channelId]: [
                  ...base,
                  {
                    id: row.id,
                    authorId: row.sender_id,
                    text: row.content ?? "",
                    time: messageTime(row.created_at),
                  },
                ],
              };
            });
          } else if (item.groupId) {
            const row = await communitySendMessage({
              groupId: item.groupId,
              content: item.text,
              replyToId: item.replyTo && UUID_RE.test(item.replyTo) ? item.replyTo : null,
            });
            if (item.threadRootId) {
              await getSupabase().rpc("community_set_message_thread", {
                p_message_id: row.id,
                p_thread_root_id: item.threadRootId,
              });
              row.thread_root_id = item.threadRootId;
            }
            const slug = slugByGroupIdRef.current.get(row.group_id) ?? item.channelId;
            const msg = rowToUiMessage(row, (await fetchReactions([row.id]))[row.id]);
            setUsers((prev) =>
              prev.some((u) => u.id === msg.authorId)
                ? prev
                : [...prev, userFromMessageRow(row)],
            );
            knownUserIds.current.add(row.sender_id);
            const tid = item.threadRootId;
            if (tid) {
              setMessageThreads((prev) => ({
                ...prev,
                [tid]: [
                  ...(prev[tid] ?? []).filter((m) => m.id !== pendingId),
                  msg,
                ],
              }));
              setThreadCounts((prev) => ({
                ...prev,
                [tid]: (prev[tid] ?? 0) + 1,
              }));
            } else {
              setMessages((prev) => {
                const next: Record<string, Message[]> = { ...prev };
                next[item.channelId] = (next[item.channelId] ?? []).filter(
                  (m) => m.id !== pendingId,
                );
                const target = slug === item.channelId ? next[item.channelId] : (next[slug] ?? []);
                next[slug] = target.some((m) => m.id === msg.id) ? target : [...target, msg];
                return next;
              });
            }
          } else {
            // No way to resolve the destination — drop rather than loop forever.
            await outboxRemove(item.id);
            dropPending();
            continue;
          }
          if (item.push) {
            dispatchPush({
              ...item.push,
              excludeUserId: authUserRef.current?.id,
            });
          }
          await outboxRemove(item.id);
        } catch (e) {
          if (isOffline()) break;
          const permanent =
            (e instanceof CommunityApiError && e.code !== "unknown") ||
            (e instanceof Error && e.message === "dm_send_failed");
          if (permanent) {
            await outboxRemove(item.id);
            dropPending();
            notify("تعذر إرسال رسالة محفوظة — راجع صلاحياتك في هذه المحادثة");
            continue;
          }
          break; // transient failure — keep queued, retry on next `online`
        }
      }
    } finally {
      outboxFlushingRef.current = false;
    }
  }, [fetchReactions, notify, rowToUiMessage]);

  // Flush pending messages as soon as connectivity returns.
  useEffect(() => {
    const onOnline = () => void flushOutbox();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [flushOutbox]);

  /** Best-effort Web Push dispatch — never blocks or breaks the send flow. */
  const pushNotify = useCallback(
    (input: {
      userIds?: string[];
      broadcast?: boolean;
      title: string;
      body: string;
      url: string;
      tag?: string;
    }) => {
      const ids = [...new Set(input.userIds ?? [])].filter(
        (id) => id && id !== meId && UUID_RE.test(id),
      );
      if (!input.broadcast && !ids.length) return;
      dispatchPush({ ...input, userIds: ids, excludeUserId: meId });
    },
    [meId],
  );

  // Supabase auth bootstrap + session tracking.
  useEffect(() => {
    let sb: SupabaseClient;
    try {
      sb = getSupabase();
    } catch {
      queueMicrotask(() => setAuthReady(true));
      return;
    }
    let cancelled = false;

    (async () => {
      let s: Session | null = null;
      try {
        const { data } = await sb.auth.getSession();
        s = data.session;
      } catch {
        s = null;
      }
      if (cancelled) return;
      if (!s && isOffline()) {
        // Offline with no usable session — restore the cached one so the app
        // keeps showing stored data instead of bouncing to the login screen.
        const cached = await offlineGet<Session>("session");
        if (cancelled) return;
        if (cached?.user) s = cached;
      }
      if (s) void offlineSet("session", s);
      setSession(s);
      setAuthed(!!s);
      if (s?.user) await fetchProfile(s.user);
      if (!cancelled) setAuthReady(true);
    })();

    const { data: sub } = sb.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_IN" && s?.user) {
        vertexMonitor.audit("login", {
          entityType: "auth_session",
          entityId: s.user.id,
        });
      }
      setSession(s);
      setAuthed(!!s);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [fetchProfile]);

  // (Re)load profile + community data whenever the signed-in user changes.
  const sessionUserId = session?.user?.id ?? null;
  useEffect(() => {
    queueMicrotask(() => {
      if (!sessionUserId) {
        profileLoadedFor.current = null;
        groupIdBySlugRef.current = new Map();
        slugByGroupIdRef.current = new Map();
        loadedGroupsRef.current = new Set();
        setMeId(ME_ID);
        setProfileMissing(false);
        setChannels(DM_CHANNELS);
        setMessages(DM_MESSAGES);
        setDmConvs([]);
        dmConvRef.current = new Map();
        setThreads([]);
        setThreadMsgs({});
        threadMsgsRef.current = {};
        setPolls({});
        setSavedItems({});
        setForumGroups([]);
        forumGroupsRef.current = [];
        setForums([]);
        setMessageErrors({});
        setCommunityReady(false);
        pendingOpensRef.current.clear();
        pendingDmOpensRef.current.clear();
        return;
      }
      void (async () => {
        // Instant paint from IndexedDB, then refresh from Supabase in background.
        await hydrateOffline(sessionUserId);
        const u = authUserRef.current;
        if (u) void fetchProfile(u);
        void loadCommunity();
        void loadDm();
        void flushOutbox();
      })();
    });
  }, [
    sessionUserId,
    fetchProfile,
    loadCommunity,
    loadDm,
    hydrateOffline,
    flushOutbox,
  ]);

  // Debounced snapshot persistence — keeps IndexedDB fresh for offline opens.
  useEffect(() => {
    if (!sessionUserId) return;
    const t = setTimeout(() => {
      const snap: OfflineSnapshot = {
        userId: sessionUserId,
        meId,
        users,
        channels,
        messages,
        forums,
        threads,
        threadMsgs,
        dmConvs,
        forumGroups: forumGroupsRef.current,
        groupIdBySlug: [...groupIdBySlugRef.current.entries()],
        polls,
        savedItems,
        xpByUser,
        xpLeaderboard,
      };
      void offlineSet("snapshot", snap);
    }, 1000);
    return () => clearTimeout(t);
  }, [
    sessionUserId,
    meId,
    users,
    channels,
    messages,
    forums,
    threads,
    threadMsgs,
    dmConvs,
    polls,
    savedItems,
    xpByUser,
    xpLeaderboard,
  ]);

  // Realtime: live community_messages for every group.
  useEffect(() => {
    if (!sessionUserId) return;
    let sb: SupabaseClient;
    try {
      sb = getSupabase();
    } catch {
      return;
    }
    const channel = sb
      .channel("vertex-community-messages")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "community_messages" },
        (p) => handleCommunityChange(p.new as CommunityMessageRow, "INSERT"),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "community_messages" },
        (p) => handleCommunityChange(p.new as CommunityMessageRow, "UPDATE"),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "community_message_reactions" },
        (p) => {
          const row = (p.new ?? p.old) as { message_id?: string } | null;
          if (row?.message_id) void refreshReactions(row.message_id);
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "community_threads" },
        () => void refreshThreads(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "community_polls" },
        (p) => {
          const row = (p.new ?? p.old) as { group_id?: string } | null;
          if (row?.group_id) void fetchPollsForGroup(row.group_id);
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "community_poll_votes" },
        (p) => {
          const row = (p.new ?? p.old) as { poll_id?: string } | null;
          if (!row?.poll_id) return;
          void (async () => {
            try {
              const { data } = await sb
                .from("community_polls")
                .select("group_id")
                .eq("id", row.poll_id)
                .maybeSingle();
              const gid = (data as { group_id?: string } | null)?.group_id;
              if (gid) void fetchPollsForGroup(gid);
            } catch {
              /* ignore */
            }
          })();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "community_saved_items" },
        (p) => {
          const row = (p.new ?? p.old) as { group_id?: string } | null;
          const slug = row?.group_id
            ? slugByGroupIdRef.current.get(row.group_id)
            : undefined;
          if (slug) void loadSavedItems(slug);
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_xp" },
        () => void loadXp(),
      )
      .subscribe();

    // DM realtime: new private messages + conversation status changes.
    const dmChannel = sb
      .channel("vertex-dm")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "private_messages" },
        (p) => {
          const row = p.new as {
            id?: string;
            conversation_id?: string;
            sender_id?: string;
            content?: string | null;
            is_read?: boolean | null;
            read_at?: string | null;
            created_at?: string;
          } | null;
          const convId = row?.conversation_id;
          if (!row?.id || !convId || !dmConvRef.current.has(convId)) return;
          const msg = dmRowToUiMessage({
            id: row.id,
            sender_id: row.sender_id ?? "",
            content: row.content ?? null,
            is_read: row.is_read ?? null,
            read_at: row.read_at ?? null,
            created_at: row.created_at ?? new Date().toISOString(),
          });
          setMessages((prev) => {
            const arr = prev[convId] ?? [];
            if (arr.some((m) => m.id === msg.id)) return prev;
            return { ...prev, [convId]: [...arr, msg] };
          });
          // Refresh conversation list for unread/last-message updates.
          void loadDm();
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "private_messages" },
        (p) => {
          const row = p.new as {
            id?: string;
            conversation_id?: string;
            is_read?: boolean | null;
            read_at?: string | null;
          } | null;
          const convId = row?.conversation_id;
          if (!row?.id || !convId) return;
          setMessages((prev) => {
            const arr = prev[convId];
            if (!arr?.some((m) => m.id === row.id)) return prev;
            return {
              ...prev,
              [convId]: arr.map((m) =>
                m.id === row.id
                  ? { ...m, isRead: row.is_read ?? m.isRead, readAt: row.read_at ?? m.readAt }
                  : m,
              ),
            };
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "dm_conversations" },
        () => void loadDm(),
      )
      .subscribe();

    return () => {
      void sb.removeChannel(channel);
      void sb.removeChannel(dmChannel);
    };
  }, [sessionUserId, handleCommunityChange, refreshReactions, refreshThreads, loadDm, fetchPollsForGroup, loadSavedItems, loadXp]);

  const me = useMemo(
    () => users.find((u) => u.id === meId) ?? users.find((u) => u.id === ME_ID)!,
    [users, meId],
  );

  /** community_threads -> Question cards for the forum lists. */
  const questions = useMemo<Question[]>(() => {
    const slugByGroup = new Map(forumGroups.map((f) => [f.id, f.slug]));
    return threads.map((t) => ({
      id: t.id,
      forumId: slugByGroup.get(t.group_id) ?? "all",
      title: t.title,
      body: "",
      authorId: t.author_id,
      time: messageTime(t.created_at),
      acceptedAnswerId: t.is_solved ? "solved" : undefined,
      answers: [],
      replyCount: t.reply_count ?? 0,
    }));
  }, [threads, forumGroups]);

  const value: AppCtx = {
    ready,
    authed,
    session,
    authUser: session?.user ?? null,
    profileMissing,
    login: () => {
      // Real Google OAuth — Supabase redirects back to this origin with a session.
      try {
        void getSupabase()
          .auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo: window.location.origin },
          })
          .then(({ error }) => {
            if (error) notify("تعذر بدء تسجيل الدخول، حاول مرة أخرى.");
          })
          .catch(() => notify("تعذر بدء تسجيل الدخول، حاول مرة أخرى."));
      } catch {
        notify("تعذر بدء تسجيل الدخول، حاول مرة أخرى.");
      }
    },
    logout: () => {
      try {
        void getSupabase().auth.signOut();
      } catch {}
      void offlineDel("session");
      profileLoadedFor.current = null;
      setSession(null);
      setAuthed(false);
      setMeId(ME_ID);
      setProfileMissing(false);
      setSheet(null);
      setProfileId(null);
    },

    me,
    getUser: (id) => users.find((u) => u.id === id),
    getUserByUsername: (username) =>
      users.find((u) => u.username.toLowerCase() === username.toLowerCase()),
    updateMyProfile: (patch) => {
      // TODO(supabase): update `profiles` row (RLS: auth.uid() = id)
      setUsers((prev) =>
        prev.map((u) =>
          u.id === meId
            ? { ...u, bio: patch.bio.slice(0, 120), status: patch.status, avatar: patch.avatar }
            : u,
        ),
      );
      notify("تم حفظ ملفك الشخصي ✅");
    },
    isUsernameAvailable: async (name) => {
      try {
        const { data, error } = await getSupabase().rpc("is_username_available", {
          p_username: name,
        });
        if (error || typeof data !== "boolean") return null;
        return data;
      } catch {
        return null;
      }
    },
    setUsername: async (name) => {
      try {
        const { data, error } = await getSupabase().rpc("set_my_username", {
          p_username: name,
        });
        if (error) {
          const msg = `${error.message ?? ""} ${error.details ?? ""} ${error.hint ?? ""}`;
          return {
            ok: false,
            error: msg.includes("username_change_limit_reached")
              ? "username_change_limit_reached"
              : "unknown",
          };
        }
        const d = data as {
          success?: boolean;
          username?: string;
          error?: string;
          days_remaining?: number;
        } | null;
        if (!d?.success) {
          return {
            ok: false,
            error: d?.error ?? "unknown",
            daysRemaining: d?.days_remaining,
          };
        }
        // Refetch the profile row so username + last_username_changed_at
        // stay perfectly in sync with the platform's own rules.
        profileLoadedFor.current = null;
        const u = authUserRef.current;
        if (u) void fetchProfile(u);
        notify("تم حفظ اسم المستخدم ✅");
        return { ok: true };
      } catch {
        return { ok: false, error: "unknown" };
      }
    },
    canModerate: (user) => MODERATION_ROLES.includes(user.role),
    isAdmin,

    xpByUser,
    getUserXp: (id) => xpByUser[id],
    xpLeaderboard,
    refreshXpLeaderboard,
    focusDnd,
    setFocusDnd,

    channels,
    getChannel: (id) => channels.find((c) => c.id === id),
    toggleMute: (id) =>
      setChannels((prev) => prev.map((c) => (c.id === id ? { ...c, muted: !c.muted } : c))),
    markRead: (id) =>
      setChannels((prev) =>
        prev.some((c) => c.id === id && c.unread > 0)
          ? prev.map((c) => (c.id === id ? { ...c, unread: 0 } : c))
          : prev,
      ),
    messages,
    sendMessage: (channelId, text, replyTo, threadRootId) => {
      const groupId = groupIdBySlugRef.current.get(channelId);
      let dmConv: { status: string } | undefined = dmConvRef.current.get(channelId);
      if (!groupId && !dmConv) {
        // Offline the conv map may lag the channel list — trust the kind.
        const ch = channels.find((c) => c.id === channelId);
        if (ch?.kind === "dm") dmConv = { status: "active" };
      }
      if (!groupId && !dmConv) {
        // Unknown channel — nothing to do.
        return;
      }
      if (!UUID_RE.test(meId)) {
        notify("بيانات حسابك لسه بتتحمل، جرب تاني بعد لحظة");
        return;
      }

      // Queue locally (⏳) — flushed automatically when connectivity returns.
      const enqueue = () => {
        const clientId = newClientId();
        // Recipients are resolved now (while we still have local state) and
        // stored on the outbox item so the flush can push-notify them later.
        let push: OutboxPush | undefined;
        if (dmConv) {
          const pid = dmConvRef.current.get(channelId)?.partner_id;
          if (pid) {
            push = {
              userIds: [pid],
              title: "رسالة خاصة جديدة",
              body: text.slice(0, 140),
              url: `/chat/${channelId}`,
              tag: `dm-${channelId}`,
            };
          }
        } else {
          const ch = channels.find((c) => c.id === channelId);
          if (ch?.kind === "official") {
            push = {
              broadcast: true,
              title: "إعلان رسمي جديد",
              body: text.slice(0, 140),
              url: `/chat/${channelId}`,
              tag: `official-${channelId}`,
            };
          } else if (replyTo) {
            const orig = Object.values(messages)
              .flat()
              .find((m) => m.id === replyTo);
            if (orig?.authorId) {
              push = {
                userIds: [orig.authorId],
                title: "رد على رسالتك",
                body: text.slice(0, 140),
                url: `/chat/${channelId}`,
                tag: `reply-${replyTo}`,
              };
            }
          }
        }
        const pendingMsg: Message = {
          id: `pending-${clientId}`,
          authorId: meId,
          text,
          time: messageTime(new Date().toISOString()),
          replyTo,
          pending: true,
          createdAt: new Date().toISOString(),
          threadRootId,
        };
        if (threadRootId) {
          setMessageThreads((prev) => ({
            ...prev,
            [threadRootId]: [...(prev[threadRootId] ?? []), pendingMsg],
          }));
          setThreadCounts((prev) => ({ ...prev, [threadRootId]: (prev[threadRootId] ?? 0) + 1 }));
        } else {
          setMessages((prev) => ({
            ...prev,
            [channelId]: [...(prev[channelId] ?? []), pendingMsg],
          }));
        }
        void outboxAdd({
          id: clientId,
          channelId,
          groupId: groupId ?? null,
          isDm: !!dmConv,
          text,
          replyTo,
          threadRootId,
          createdAt: new Date().toISOString(),
          push,
        });
        notify("أنت غير متصل — الرسالة هتتبعت تلقائياً عند عودة الإنترنت 📶");
      };

      if (isOffline()) {
        enqueue();
        return;
      }

      if (dmConv) {
        // Verified 1:1 DM — only 'active' conversations accept messages.
        if (dmConv.status !== "active") {
          notify(DM_STATUS_TEXT[dmConv.status] ?? "المحادثة غير مفعّلة بعد");
          return;
        }
        void (async () => {
          try {
            const { data, error } = await getSupabase().rpc("dm_send_message", {
              p_conversation_id: channelId,
              p_content: text,
            });
            if (error) throw error;
            if (data?.success === false) {
              notify("تعذر إرسال الرسالة");
              return;
            }
            const row = data.message as {
              id: string;
              sender_id: string;
              content: string | null;
              is_read?: boolean | null;
              read_at?: string | null;
              created_at: string;
            };
            const msg: Message = {
              id: row.id,
              authorId: row.sender_id,
              text: row.content ?? "",
              time: messageTime(row.created_at),
              isRead: row.is_read ?? false,
              readAt: row.read_at ?? null,
            };
            setMessages((prev) => {
              const arr = prev[channelId] ?? [];
              if (arr.some((m) => m.id === msg.id)) return prev;
              return { ...prev, [channelId]: [...arr, msg] };
            });
            const partnerId = dmConvRef.current.get(channelId)?.partner_id;
            if (partnerId) {
              pushNotify({
                userIds: [partnerId],
                title: "رسالة خاصة جديدة",
                body: text.slice(0, 140),
                url: `/chat/${channelId}`,
                tag: `dm-${channelId}`,
              });
            }
          } catch {
            if (isOffline()) enqueue();
            else notify("تعذر إرسال الرسالة، حاول مرة أخرى");
          }
        })();
        return;
      }
      if (!groupId) return;
      void (async () => {
        try {
          // The gateway validates, encrypts and stores; it returns the
          // decrypted row. Reply preview/username are resolved server-side.
          const row = await communitySendMessage({
            groupId,
            content: text,
            replyToId: replyTo && UUID_RE.test(replyTo) ? replyTo : null,
          });
          if (threadRootId) {
            // Link into the Slack-style thread (set-after-send keeps the
            // encrypted gateway untouched; realtime UPDATE moves it out of
            // the main feed for everyone else).
            await getSupabase().rpc("community_set_message_thread", {
              p_message_id: row.id,
              p_thread_root_id: threadRootId,
            });
            row.thread_root_id = threadRootId;
          }
          const slug = slugByGroupIdRef.current.get(row.group_id) ?? channelId;
          const msg = rowToUiMessage(row, (await fetchReactions([row.id]))[row.id]);
          setUsers((prev) =>
            prev.some((u) => u.id === msg.authorId)
              ? prev
              : [...prev, userFromMessageRow(row)],
          );
          knownUserIds.current.add(row.sender_id);
          if (threadRootId) {
            setMessageThreads((prev) => {
              const arr = (prev[threadRootId] ?? []).filter((m) => !m.pending);
              return { ...prev, [threadRootId]: [...arr, msg] };
            });
            setThreadCounts((prev) => ({ ...prev, [threadRootId]: (prev[threadRootId] ?? 0) + 1 }));
            return;
          }
          setMessages((prev) => {
            const arr = prev[slug] ?? [];
            if (arr.some((m) => m.id === msg.id)) return prev;
            return { ...prev, [slug]: [...arr, msg] };
          });
          const ch = channels.find((c) => c.id === slug);
          if (ch?.kind === "official") {
            pushNotify({
              broadcast: true,
              title: "إعلان رسمي جديد",
              body: text.slice(0, 140),
              url: `/chat/${slug}`,
              tag: `official-${slug}`,
            });
          } else if (replyTo) {
            const orig = Object.values(messages)
              .flat()
              .find((m) => m.id === replyTo);
            if (orig?.authorId) {
              pushNotify({
                userIds: [orig.authorId],
                title: "رد على رسالتك",
                body: text.slice(0, 140),
                url: `/chat/${slug}`,
                tag: `reply-${replyTo}`,
              });
            }
          }
        } catch (e) {
          if (isOffline()) {
            enqueue();
          } else if (e instanceof CommunityApiError) {
            notify(COMMUNITY_ERROR_MESSAGES[e.code] ?? COMMUNITY_ERROR_MESSAGES.unknown);
          } else {
            notify("تعذر إرسال الرسالة، حاول مرة أخرى");
          }
        }
      })();
    },
    sendVoiceNote: (channelId, voice) => {
      const groupId = groupIdBySlugRef.current.get(channelId);
      let dmConv: { status: string } | undefined = dmConvRef.current.get(channelId);
      if (!groupId && !dmConv) {
        const ch = channels.find((c) => c.id === channelId);
        if (ch?.kind === "dm") dmConv = { status: "active" };
      }
      if (!groupId && !dmConv) return;
      if (!UUID_RE.test(meId)) {
        notify("بيانات حسابك لسه بتتحمل، جرب تاني بعد لحظة");
        return;
      }
      if (isOffline()) {
        notify("سجّل تاني لما الاتصال يرجع — الصوتيات مش بتتحفظ في الطابور");
        return;
      }
      const durationSec = Math.max(1, Math.round(voice.durationSec));
      const pushBody = `🎤 رسالة صوتية (${formatVoiceDuration(durationSec)})`;
      void (async () => {
        const up = await uploadVoiceNote(voice, meId);
        if (!up) {
          notify("تعذر رفع الرسالة الصوتية، حاول مرة أخرى");
          return;
        }
        try {
          if (dmConv) {
            if (dmConv.status !== "active") {
              notify(DM_STATUS_TEXT[dmConv.status] ?? "المحادثة غير مفعّلة بعد");
              return;
            }
            const marker = voiceMarker(durationSec, up.url);
            const { data, error } = await getSupabase().rpc("dm_send_message", {
              p_conversation_id: channelId,
              p_content: marker,
            });
            if (error) throw error;
            if (data?.success === false) {
              notify("تعذر إرسال الرسالة");
              return;
            }
            const row = data.message as {
              id: string;
              sender_id: string;
              content: string | null;
              created_at: string;
            };
            const msg = dmRowToUiMessage({
              id: row.id,
              sender_id: row.sender_id,
              content: row.content ?? marker,
              created_at: row.created_at,
            });
            setMessages((prev) => {
              const arr = prev[channelId] ?? [];
              if (arr.some((m) => m.id === msg.id)) return prev;
              return { ...prev, [channelId]: [...arr, msg] };
            });
            const partnerId = dmConvRef.current.get(channelId)?.partner_id;
            if (partnerId) {
              pushNotify({
                userIds: [partnerId],
                title: "رسالة خاصة جديدة",
                body: pushBody,
                url: `/chat/${channelId}`,
                tag: `dm-${channelId}`,
              });
            }
            return;
          }
          if (!groupId) return;
          const row = await communitySendMessage({
            groupId,
            content: voiceMarker(durationSec),
            mediaUrl: up.url,
            fileName: `voice-note.${voice.ext}`,
            mimeType: voice.mimeType || "audio/webm",
            fileSize: voice.blob.size,
          });
          const slug = slugByGroupIdRef.current.get(row.group_id) ?? channelId;
          const msg = rowToUiMessage(row, (await fetchReactions([row.id]))[row.id]);
          setUsers((prev) =>
            prev.some((u) => u.id === msg.authorId)
              ? prev
              : [...prev, userFromMessageRow(row)],
          );
          knownUserIds.current.add(row.sender_id);
          setMessages((prev) => {
            const arr = prev[slug] ?? [];
            if (arr.some((m) => m.id === msg.id)) return prev;
            return { ...prev, [slug]: [...arr, msg] };
          });
          const ch = channels.find((c) => c.id === slug);
          if (ch?.kind === "official") {
            pushNotify({
              broadcast: true,
              title: "إعلان رسمي جديد",
              body: pushBody,
              url: `/chat/${slug}`,
              tag: `official-${slug}`,
            });
          }
        } catch (e) {
          if (e instanceof CommunityApiError) {
            notify(COMMUNITY_ERROR_MESSAGES[e.code] ?? COMMUNITY_ERROR_MESSAGES.unknown);
          } else {
            notify("تعذر إرسال الرسالة الصوتية، حاول مرة أخرى");
          }
        }
      })();
    },
    toggleReaction: (messageId, emoji) => {
      const target = Object.values(messages)
        .flat()
        .find((m) => m.id === messageId);
      if (!target) return;
      const has = !!target.reactions?.[emoji]?.includes(meId);
      setMessages((prev) => {
        let changed = false;
        const next: Record<string, Message[]> = {};
        for (const [k, arr] of Object.entries(prev)) {
          next[k] = arr.map((m) => {
            if (m.id !== messageId) return m;
            changed = true;
            const reactions = { ...(m.reactions ?? {}) };
            const set = new Set(reactions[emoji] ?? []);
            if (has) set.delete(meId);
            else set.add(meId);
            if (set.size) reactions[emoji] = [...set];
            else delete reactions[emoji];
            return { ...m, reactions };
          });
        }
        return changed ? next : prev;
      });
      void getSupabase()
        .rpc("toggle_community_reaction", {
          p_message_id: messageId,
          p_emoji: emoji,
        })
        .then(({ data, error }) => {
          if (error || !data?.success) {
            notify("تعذر حفظ التفاعل");
            void refreshReactions(messageId);
            return;
          }
          if (Number(data.xp_amount ?? 0) > 0) void loadXp();
          const map: Record<string, string[]> = {};
          for (const r of (data.reactions ?? []) as {
            emoji: string;
            user_ids: string[];
          }[]) {
            map[r.emoji] = r.user_ids ?? [];
          }
          setMessages((prev) => {
            let changed = false;
            const next: Record<string, Message[]> = {};
            for (const [k, arr] of Object.entries(prev)) {
              next[k] = arr.map((m) => {
                if (m.id !== messageId) return m;
                changed = true;
                return { ...m, reactions: map };
              });
            }
            return changed ? next : prev;
          });
        });
    },
    pinMessage: (messageId) => {
      void getSupabase()
        .rpc("toggle_community_message_pin", { p_message_id: messageId })
        .then(({ data, error }) => {
          if (error || !data?.success) {
            notify("تعذر تنفيذ الإجراء — للمشرفين فقط");
            return;
          }
          const pinned = !!data.pinned;
          setMessages((prev) => {
            let changed = false;
            const next: Record<string, Message[]> = {};
            for (const [k, arr] of Object.entries(prev)) {
              next[k] = arr.map((m) => {
                if (m.id !== messageId) return m;
                changed = true;
                return { ...m, pinned };
              });
            }
            return changed ? next : prev;
          });
        });
    },
    deleteMessage: (messageId) => {
      setMessages((prev) => {
        let changed = false;
        const next: Record<string, Message[]> = {};
        for (const [k, arr] of Object.entries(prev)) {
          next[k] = arr.map((m) => {
            if (m.id !== messageId) return m;
            changed = true;
            return { ...m, deleted: true, text: "" };
          });
        }
        return changed ? next : prev;
      });
      void getSupabase()
        .rpc("delete_community_message", { p_message_id: messageId })
        .then(({ data, error }) => {
          if (error || !data?.success) notify("تعذر حذف الرسالة");
        });
    },
    editMessage: (messageId, text) => {
      const content = text.trim();
      if (!content || !UUID_RE.test(meId)) return;
      void (async () => {
        try {
          const row = await communityEditMessage(messageId, content);
          if (row) {
            const msg = rowToUiMessage(row, (await fetchReactions([row.id]))[row.id]);
            const patch = (arr: Message[]) =>
              arr.map((m) => (m.id === messageId ? msg : m));
            setMessages((prev) => {
              let changed = false;
              const next: Record<string, Message[]> = {};
              for (const [k, arr] of Object.entries(prev)) {
                next[k] = patch(arr);
                if (next[k] !== arr) changed = true;
              }
              return changed ? next : prev;
            });
            const tid = Object.keys(threadMsgsRef.current).find((k) =>
              threadMsgsRef.current[k].some((m) => m.id === messageId),
            );
            if (tid) {
              threadMsgsRef.current = {
                ...threadMsgsRef.current,
                [tid]: patch(threadMsgsRef.current[tid]),
              };
              setThreadMsgs(threadMsgsRef.current);
            }
          }
          notify("تم تعديل الرسالة ✏️");
        } catch (e) {
          notify(
            e instanceof CommunityApiError
              ? (COMMUNITY_ERROR_MESSAGES[e.code] ?? COMMUNITY_ERROR_MESSAGES.unknown)
              : "تعذر تعديل الرسالة — للمالك فقط",
          );
        }
      })();
    },
    muteMember: (channelId, userId) => {
      const groupId = groupIdBySlugRef.current.get(channelId);
      if (!groupId) return;
      const sb = getSupabase();
      void (async () => {
        // Full moderators use the admin RPC; student mods fall back to the
        // scoped temp-mute RPC (mute only, never ban).
        let { data, error } = await sb.rpc("moderate_community_member", {
          p_group_id: groupId,
          p_user_id: userId,
          p_action: "mute",
          p_duration_hours: 24,
        });
        if (error || !data?.success) {
          const res = await sb.rpc("community_student_mute_member", {
            p_group_id: groupId,
            p_user_id: userId,
            p_duration_hours: 24,
          });
          data = res.data;
          error = res.error;
        }
        notify(
          error || !data?.success
            ? "تعذر كتم العضو"
            : "تم كتم العضو لمدة ٢٤ ساعة 🔇",
        );
      })();
    },
    fetchGroupReports: async (channelId) => {
      const groupId = groupIdBySlugRef.current.get(channelId);
      if (!groupId) return [];
      try {
        const { data, error } = await getSupabase().rpc("community_get_group_reports", {
          p_group_id: groupId,
        });
        if (error || !data?.success) return [];
        const reports = ((data.reports ?? []) as GroupReport[]).map((r) => ({
          ...r,
          // The RPC returns the stored envelope — resolve plaintext via gateway.
          message_content: r.message_content?.startsWith("enc.aes256gcm.v1:")
            ? null
            : r.message_content,
        }));
        const ids = reports
          .map((r) => r.message_id)
          .filter((x): x is string => !!x);
        if (ids.length) {
          try {
            const rows = await communityGetMessagesByIds(ids.slice(0, 60));
            const byId = new Map(rows.map((r) => [r.id, r.content ?? ""]));
            for (const r of reports) {
              if (r.message_id && byId.has(r.message_id)) {
                r.message_content = byId.get(r.message_id) ?? null;
              }
            }
          } catch {
            /* keep reports without quoted text */
          }
        }
        return reports;
      } catch {
        return [];
      }
    },
    fetchGroupMembers: async (channelId) => {
      const groupId = groupIdBySlugRef.current.get(channelId);
      if (!groupId) return [];
      try {
        const { data, error } = await getSupabase().rpc("get_community_members", {
          p_group_id: groupId,
        });
        if (error || !data?.success) return [];
        const members = (data.members ?? []) as GroupMember[];
        // Register members as Users so names/usernames/badges resolve app-wide.
        setUsers((prev) => {
          let next = prev;
          for (const m of members) {
            if (next.some((u) => u.id === m.user_id)) continue;
            next = [
              ...next,
              {
                id: m.user_id,
                name: m.display_name || m.username || "عضو",
                username: m.username || `user-${m.user_id.slice(0, 8)}`,
                grade: "—",
                role:
                  m.role === "admin" || m.role === "owner"
                    ? "staff"
                    : m.is_moderator
                      ? "moderator"
                      : "student",
                status: null,
                bio: "",
                avatar: avatarFor(m.user_id),
              },
            ];
            knownUserIds.current.add(m.user_id);
          }
          return next;
        });
        return members;
      } catch {
        return [];
      }
    },
    reportMessage: (messageId) => {
      const target = Object.values(messages)
        .flat()
        .find((m) => m.id === messageId);
      const channelId = target
        ? Object.keys(messages).find((k) => messages[k].some((m) => m.id === messageId))
        : undefined;
      const groupId = channelId ? groupIdBySlugRef.current.get(channelId) : undefined;
      if (!groupId || !target) {
        notify("تعذر إرسال البلاغ");
        return;
      }
      void getSupabase()
        .rpc("submit_community_report", {
          p_group_id: groupId,
          p_reported_user_id: target.authorId,
          p_reason: "محتوى غير لائق",
          p_message_id: messageId,
        })
        .then(({ data, error }) => {
          const ok = !error && data?.success;
          notify(
            ok
              ? "تم إرسال البلاغ، شكراً لك 🙏"
              : data?.error === "already_reported"
                ? "بلّغت عن هذه الرسالة من قبل"
                : "تعذر إرسال البلاغ",
          );
        });
    },
    savedItems,
    messageThreads,
    threadCounts,
    openMessageThread,
    markDmRead,
    loadSavedItems,
    saveMessageToVault,
    unsaveMessage,
    ensureChannelMessage,
    searchChannelHashtag,
    openCommunityChannel,
    requestJoin,
    openDmChannel,
    blockDm: (convId) => {
      void (async () => {
        try {
          const { data, error } = await getSupabase().rpc("dm_block", {
            p_conversation_id: convId,
          });
          if (error) throw error;
          if (data?.success === false) {
            notify("تعذر حظر المستخدم");
            return;
          }
          notify("تم حظر المستخدم — المحادثة اتقفلت 🔒");
          await loadDm();
        } catch {
          notify("تعذر حظر المستخدم");
        }
      })();
    },

    forums,
    markForumRead: (id) =>
      setForums((prev) =>
        prev.some((f) => f.id === id && f.unread > 0)
          ? prev.map((f) => (f.id === id ? { ...f, unread: 0 } : f))
          : prev,
      ),
    questions,
    threads,
    threadMessages: threadMsgs,
    polls,
    messageErrors,
    retryChannelMessages: (channelId) => {
      setMessageError(channelId);
      const ch = channels.find((c) => c.id === channelId);
      if (ch?.kind === "dm") openDmChannel(channelId);
      else openCommunityChannel(channelId);
    },
    openThread,
    createPoll: async (channelId, q) => {
      const groupId = groupIdBySlugRef.current.get(channelId);
      if (!groupId || !UUID_RE.test(meId)) {
        notify("الاستطلاعات متاحة في الجروبات والقنوات فقط");
        return false;
      }
      const question = q.question.trim().slice(0, 300);
      const options = q.options.map((o) => o.trim()).filter(Boolean).slice(0, 6);
      if (question.length < 3 || options.length < 2) {
        notify("اكتب سؤالاً واضحاً وخيارين على الأقل");
        return false;
      }
      try {
        const row = await communitySendMessage({
          groupId,
          content: "📊 استطلاع رأي",
        });
        const sb = getSupabase();
        const { data, error } = await sb
          .from("community_polls")
          .insert({
            message_id: row.id,
            group_id: groupId,
            creator_id: meId,
            question,
            options,
            allow_multiple: !!q.allowMultiple,
          })
          .select("id, message_id, group_id, creator_id, question, options, allow_multiple, created_at")
          .single();
        if (error) throw error;
        const p = data as {
          id: string;
          message_id: string;
          group_id: string;
          creator_id: string;
          question: string;
          options: string[];
          allow_multiple: boolean;
          created_at: string;
        };
        setPolls((prev) => ({
          ...prev,
          [p.message_id]: {
            id: p.id,
            messageId: p.message_id,
            groupId: p.group_id,
            creatorId: p.creator_id,
            question: p.question,
            options: p.options ?? [],
            allowMultiple: !!p.allow_multiple,
            votes: {},
            createdAt: p.created_at,
          },
        }));
        const slug = slugByGroupIdRef.current.get(groupId) ?? channelId;
        const msg = rowToUiMessage(row, (await fetchReactions([row.id]))[row.id]);
        setUsers((prev) =>
          prev.some((u) => u.id === msg.authorId) ? prev : [...prev, userFromMessageRow(row)],
        );
        knownUserIds.current.add(row.sender_id);
        setMessages((prev) => {
          const arr = prev[slug] ?? [];
          if (arr.some((m) => m.id === msg.id)) return prev;
          return { ...prev, [slug]: [...arr, msg] };
        });
        notify("تم نشر الاستطلاع 📊");
        return true;
      } catch (e) {
        notify(
          e instanceof CommunityApiError
            ? (COMMUNITY_ERROR_MESSAGES[e.code] ?? COMMUNITY_ERROR_MESSAGES.unknown)
            : "تعذر نشر الاستطلاع، حاول مرة أخرى",
        );
        return false;
      }
    },
    votePoll: (pollId, optionIndex) => {
      const poll = Object.values(polls).find((p) => p.id === pollId);
      if (!poll || !UUID_RE.test(meId)) return;
      const mine = poll.votes[optionIndex] ?? [];
      const hadVote = mine.includes(meId);
      const patchVotes = (votes: Poll["votes"]) => {
        const next: Poll["votes"] = {};
        for (const [idx, users] of Object.entries(votes)) {
          const filtered = users.filter((u) => u !== meId);
          if (filtered.length) next[Number(idx)] = filtered;
        }
        if (!hadVote) {
          next[optionIndex] = [...(next[optionIndex] ?? []), meId];
        } else if (poll.allowMultiple) {
          // toggled off — removed above, don't re-add
        } else {
          // single-choice: re-selecting same option keeps it removed? No —
          // hadVote means it was selected; keep it selected (no-op).
          next[optionIndex] = [...(next[optionIndex] ?? []), meId];
        }
        return next;
      };
      setPolls((prev) => {
        const next = { ...prev };
        for (const [mid, p] of Object.entries(next)) {
          if (p.id === pollId) next[mid] = { ...p, votes: patchVotes(p.votes) };
        }
        return next;
      });
      void (async () => {
        try {
          const sb = getSupabase();
          if (!poll.allowMultiple) {
            // single choice: wipe my votes, then insert the new pick
            // (re-clicking the same option = keep it).
            if (!hadVote) {
              await sb
                .from("community_poll_votes")
                .delete()
                .eq("poll_id", pollId)
                .eq("user_id", meId);
              await sb.from("community_poll_votes").insert({
                poll_id: pollId,
                user_id: meId,
                option_index: optionIndex,
              });
            }
          } else if (hadVote) {
            await sb
              .from("community_poll_votes")
              .delete()
              .eq("poll_id", pollId)
              .eq("user_id", meId)
              .eq("option_index", optionIndex);
          } else {
            await sb.from("community_poll_votes").insert({
              poll_id: pollId,
              user_id: meId,
              option_index: optionIndex,
            });
          }
        } catch {
          /* realtime resync below restores truth */
        }
        void fetchPollsForGroup(poll.groupId);
      })();
    },
    addQuestion: async ({ title, body, forumId }) => {
      const groupId = groupIdBySlugRef.current.get(forumId);
      if (!groupId || !UUID_RE.test(meId)) {
        notify("المنتدى غير متاح حاليًا");
        return null;
      }
      try {
        const thread = await communityCreateThread(groupId, title);
        const detail = body.trim();
        if (detail) {
          // The question body is the thread's first message.
          try {
            await communitySendMessage({
              groupId,
              content: detail,
              threadId: thread.id,
            });
          } catch {
            /* title posted; body failed — user can add details as a reply */
          }
        }
        notify("تم نشر سؤالك 🚀");
        await refreshThreads();
        return thread.id;
      } catch (e) {
        notify(
          e instanceof CommunityApiError
            ? (COMMUNITY_ERROR_MESSAGES[e.code] ?? COMMUNITY_ERROR_MESSAGES.unknown)
            : "تعذر نشر السؤال، حاول مرة أخرى",
        );
        return null;
      }
    },
    addAnswer: (questionId, text) => {
      const thread = threads.find((t) => t.id === questionId);
      if (!thread || !UUID_RE.test(meId)) return;
      void (async () => {
        try {
          const row = await communitySendMessage({
            groupId: thread.group_id,
            content: text,
            threadId: thread.id,
          });
          const msg = rowToUiMessage(row, (await fetchReactions([row.id]))[row.id]);
          setUsers((prev) =>
            prev.some((u) => u.id === msg.authorId)
              ? prev
              : [...prev, userFromMessageRow(row)],
          );
          knownUserIds.current.add(row.sender_id);
          const cur = threadMsgsRef.current[thread.id] ?? [];
          if (!cur.some((m) => m.id === msg.id)) {
            threadMsgsRef.current = { ...threadMsgsRef.current, [thread.id]: [...cur, msg] };
            setThreadMsgs(threadMsgsRef.current);
          }
          setThreads((prev) =>
            prev.map((t) =>
              t.id === thread.id
                ? { ...t, reply_count: (t.reply_count ?? 0) + 1, last_reply_at: row.created_at }
                : t,
            ),
          );
        } catch (e) {
          notify(
            e instanceof CommunityApiError
              ? (COMMUNITY_ERROR_MESSAGES[e.code] ?? COMMUNITY_ERROR_MESSAGES.unknown)
              : "تعذر إرسال الإجابة",
          );
        }
      })();
    },
    toggleThreadSolved: (threadId) => {
      const thread = threads.find((t) => t.id === threadId);
      if (!thread) return;
      const next = !thread.is_solved;
      void (async () => {
        try {
          const updated = await communitySolveThread(threadId, next);
          const solved = updated ? updated.is_solved : next;
          setThreads((prev) =>
            prev.map((t) => (t.id === threadId ? { ...t, is_solved: solved } : t)),
          );
          notify(solved ? "تم تعليم السؤال كمحلول ✅" : "تم إعادة فتح السؤال");
        } catch (e) {
          notify(
            e instanceof CommunityApiError && e.code === "forbidden"
              ? "التعليم كحل لصاحب السؤال أو فريق الإشراف فقط"
              : "تعذر تحديث حالة السؤال",
          );
        }
      })();
    },

    dmRequests,
    dmConversations: dmConvs,
    acceptRequest: (id) => {
      void (async () => {
        try {
          const { data, error } = await getSupabase().rpc("vertex_dm_respond", {
            p_conversation_id: id,
            p_accept: true,
          });
          if (error) throw error;
          if (data?.success === false) {
            notify("تعذر قبول الطلب — مش طلب وارد ليك");
            return;
          }
          notify("تم قبول طلب المراسلة — المحادثة اتفتحت ✅");
          await loadDm();
        } catch {
          notify("تعذر قبول الطلب");
        }
      })();
    },
    declineRequest: (id) => {
      void (async () => {
        try {
          const { data, error } = await getSupabase().rpc("vertex_dm_respond", {
            p_conversation_id: id,
            p_accept: false,
          });
          if (error) throw error;
          if (data?.success === false) {
            notify("تعذر رفض الطلب");
            return;
          }
          await loadDm();
        } catch {
          notify("تعذر رفض الطلب");
        }
      })();
    },
    deleteDm: (channelId) => {
      const uid = authUserRef.current?.id ?? (UUID_RE.test(meId) ? meId : null);
      // Optimistic removal — channel, messages, conv row, pending errors.
      hiddenDmLocalAdd(channelId);
      setChannels((prev) => prev.filter((c) => c.id !== channelId));
      setDmConvs((prev) => prev.filter((c) => c.id !== channelId));
      dmConvRef.current.delete(channelId);
      pendingDmOpensRef.current.delete(channelId);
      setMessages((prev) => {
        if (!(channelId in prev)) return prev;
        const next = { ...prev };
        delete next[channelId];
        return next;
      });
      setMessageErrors((prev) => {
        if (!(channelId in prev)) return prev;
        const next = { ...prev };
        delete next[channelId];
        return next;
      });
      if (!uid) return;
      void (async () => {
        try {
          const { error } = await getSupabase()
            .from("dm_conversation_hidden")
            .upsert({ conversation_id: channelId, user_id: uid });
          if (error) throw error;
          notify("تم حذف المحادثة 🗑️");
        } catch {
          // Hidden locally + localStorage fallback keeps it deleted on this
          // device even if the sync write failed.
          notify("تم الحذف على جهازك — هيتزامن تلقائياً");
        }
      })();
    },
    joinByCode: () => {
      notify("ابدأ المحادثة من صفحة الملف الشخصي لأي عضو");
      return false;
    },
    requestDm: (userId) => {
      if (userId === meId) {
        notify("دي محادثتك مع نفسك 😄");
        return;
      }
      for (const c of dmConvRef.current.values()) {
        if (c.partner_id !== userId) continue;
        if (c.status === "blocked") {
          notify("المحادثة مع العضو ده محظورة");
          return;
        }
        if (c.status !== "rejected") {
          notify("عندك محادثة مع العضو ده بالفعل");
          return;
        }
      }
      void (async () => {
        try {
          const { data, error } = await getSupabase().rpc("dm_request_chat", {
            p_user_id: userId,
          });
          if (error) throw error;
          if (data?.success === false) {
            notify("تعذر إرسال طلب المراسلة");
            return;
          }
          notify("تم إرسال طلب المراسلة — هيوصلك رد لما يتقبل ✉️");
          await loadDm();
        } catch {
          notify("تعذر إرسال طلب المراسلة");
        }
      })();
    },

    soundOn,
    setSoundOn: (v) => {
      setSoundOnState(v);
      try {
        localStorage.setItem(LS.sound, v ? "1" : "0");
      } catch {}
    },
    theme,
    setTheme: (t) => {
      setThemeState(t);
      try {
        localStorage.setItem(LS.theme, t);
      } catch {}
    },
    notifPermission,
    requestNotifications: async () => {
      if (typeof Notification === "undefined") return;
      try {
        const res = await Notification.requestPermission();
        setNotifPermission(res as NotifPermission);
        if (res === "granted") notify("تم تفعيل إشعارات المتصفح 🔔");
      } catch {
        /* ignored */
      }
    },

    sheet,
    openSheet: (s) => setSheet(s),
    closeSheet: () => setSheet(null),
    profileId,
    openProfile: (id) => setProfileId(id),
    closeProfile: () => setProfileId(null),

    query,
    setQuery,

    toast,
    notify,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp must be used inside <AppProvider>");
  return ctx;
}

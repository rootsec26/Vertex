import { getSupabase } from "./supabase";
import { vertexMonitor } from "./vertexMonitor";

/**
 * Client for the `community-messages` Edge Function — the encryption gateway
 * used by the main Al-Nazir platform. Message text is sealed/opened on the
 * server (AES-256-GCM); clients always send and receive plaintext.
 */

export interface CommunityGatewayMessage {
  id: string;
  group_id: string;
  sender_id: string;
  content: string | null;
  message_type: string | null;
  media_url: string | null;
  file_name: string | null;
  file_size: number | null;
  mime_type: string | null;
  reply_to_id: string | null;
  reply_to_content: string | null;
  reply_to_sender_username: string | null;
  thread_id?: string | null;
  thread_root_id?: string | null;
  is_pinned: boolean | null;
  is_deleted: boolean | null;
  is_edited?: boolean | null;
  edited_at?: string | null;
  status: string | null;
  sender_display_name: string | null;
  sender_username: string | null;
  sender_avatar_url: string | null;
  sender_is_admin: boolean | null;
  sender_is_moderator: boolean | null;
  created_at: string;
  updated_at: string | null;
}

export type CommunityErrorCode =
  | "unauthorized"
  | "not_member"
  | "join_required"
  | "banned"
  | "muted"
  | "announcement_mode"
  | "forum_use_threads"
  | "invalid_message"
  | "reply_not_found"
  | "forbidden"
  | "not_found"
  | "already_reported"
  | "invalid_reaction"
  | "encryption_unavailable"
  | "unknown";

const KNOWN_CODES = new Set<string>([
  "unauthorized",
  "not_member",
  "join_required",
  "banned",
  "muted",
  "announcement_mode",
  "forum_use_threads",
  "invalid_message",
  "reply_not_found",
  "forbidden",
  "not_found",
  "already_reported",
  "invalid_reaction",
  "encryption_unavailable",
]);

export class CommunityApiError extends Error {
  code: CommunityErrorCode;
  constructor(code: CommunityErrorCode, message?: string) {
    super(message || code);
    this.name = "CommunityApiError";
    this.code = code;
  }
}

/** Edge calls must never hang the UI — race every invoke against a timeout. */
const GATEWAY_TIMEOUT_MS = 25_000;

async function invokeGateway<T>(body: Record<string, unknown>): Promise<T> {
  const sb = getSupabase();
  const action = (body as { action?: string }).action ?? "?";
  let data: unknown;
  let error: { message?: string; context?: unknown } | null = null;
  try {
    const result = await Promise.race([
      sb.functions.invoke("community-messages", { body }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("gateway_timeout")), GATEWAY_TIMEOUT_MS),
      ),
    ]);
    data = result.data;
    error = result.error;
  } catch (e) {
    vertexMonitor.error(`community-messages ${action}: ${(e as Error).message ?? e}`, {
      meta: { gateway_action: action },
    });
    throw new CommunityApiError("unknown", "network");
  }
  if (error) {
    vertexMonitor.error(`community-messages ${(body as { action?: string }).action ?? "?"}: ${error.message}`, {
      meta: { gateway_action: (body as { action?: string }).action },
    });
    // FunctionsHttpError carries the Response in `context`.
    let code = "unknown";
    try {
      const ctx = (error as { context?: unknown }).context;
      const parsed =
        ctx instanceof Response
          ? ((await ctx.clone().json()) as Record<string, unknown>)
          : ctx && typeof ctx === "object"
            ? (ctx as Record<string, unknown>)
            : null;
      if (typeof parsed?.error === "string") code = parsed.error;
    } catch {
      /* keep unknown */
    }
    throw new CommunityApiError(
      (KNOWN_CODES.has(code) ? code : "unknown") as CommunityErrorCode,
      error.message,
    );
  }
  const payload = data as { success?: boolean; error?: string } | null;
  if (payload && payload.success === false) {
    throw new CommunityApiError(
      (KNOWN_CODES.has(payload.error ?? "") ? payload.error! : "unknown") as CommunityErrorCode,
    );
  }
  return data as T;
}

/** Latest page of decrypted messages, oldest-first. */
export async function communityListMessages(
  groupId: string,
  before?: string | null,
  limit = 80,
): Promise<CommunityGatewayMessage[]> {
  const data = await invokeGateway<{ messages?: CommunityGatewayMessage[] }>({
    action: "list",
    p_group_id: groupId,
    p_limit: Math.min(Math.max(Math.trunc(limit), 1), 200),
    p_before: before ?? null,
  });
  return data.messages ?? [];
}

/** Point read for the realtime path (INSERT/UPDATE payloads carry no text). */
export async function communityGetMessagesByIds(
  ids: string[],
): Promise<CommunityGatewayMessage[]> {
  const unique = [...new Set(ids)].slice(0, 60);
  if (!unique.length) return [];
  const data = await invokeGateway<{ messages?: CommunityGatewayMessage[] }>({
    action: "get",
    p_ids: unique,
  });
  return data.messages ?? [];
}

/** Send a plaintext message; the gateway seals it before storage. */
export async function communitySendMessage(input: {
  groupId: string;
  content: string;
  replyToId?: string | null;
  mentionUsernames?: string[];
  mentionAll?: boolean;
  threadId?: string | null;
  /** media attachment (community-files public URL) — switches to 'file' type */
  mediaUrl?: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
}): Promise<CommunityGatewayMessage> {
  const isMedia = !!input.mediaUrl;
  const data = await invokeGateway<{ message?: CommunityGatewayMessage }>({
    action: "send",
    p_group_id: input.groupId,
    p_content: input.content,
    p_message_type: isMedia ? "file" : "text",
    p_reply_to_id: input.replyToId ?? null,
    p_mention_usernames: input.mentionUsernames ?? null,
    p_mention_all: input.mentionAll ?? false,
    p_thread_id: input.threadId ?? null,
    ...(isMedia
      ? {
          p_media_url: input.mediaUrl,
          p_file_name: input.fileName ?? null,
          p_mime_type: input.mimeType ?? null,
          p_file_size: input.fileSize ?? null,
        }
      : {}),
  });
  if (!data.message?.id) throw new CommunityApiError("unknown", "Message was not created");
  return data.message;
}

/** Edit own message text (sender-only, enforced in SQL). Returns fresh row. */
export async function communityEditMessage(
  messageId: string,
  content: string,
): Promise<CommunityGatewayMessage | null> {
  const data = await invokeGateway<{ message?: CommunityGatewayMessage }>({
    action: "edit",
    p_message_id: messageId,
    p_content: content,
  });
  return data.message ?? null;
}

/** ensure_community_membership via the gateway: returns group state for a slug. */
export async function communityGroupState(slug: string): Promise<{
  group?: {
    id: string;
    slug: string;
    kind?: string;
    batch_key?: string | null;
    name_ar: string;
    name_en: string | null;
    description_ar: string | null;
    description_en: string | null;
    avatar_url: string | null;
    is_verified: boolean;
    announcement_mode: boolean;
    member_count: number;
  };
  membership?: {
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
  } | null;
  join_status?: string;
  pinned_message?: {
    id: string;
    content: string;
    sender_username: string | null;
    sender_display_name: string | null;
    created_at: string;
  } | null;
} | null> {
  return invokeGateway({ action: "state", p_slug: slug });
}

// ------------------------------------------------------------
// Forum (Q&A threads) — community kind='forum'
// ------------------------------------------------------------

export interface CommunityThread {
  id: string;
  group_id: string;
  author_id: string;
  title: string;
  is_solved: boolean;
  solved_by: string | null;
  solved_at: string | null;
  created_at: string;
  updated_at: string;
  author_name: string | null;
  author_username: string | null;
  reply_count: number;
  last_reply_at: string | null;
}

export async function communityListThreads(
  groupId: string,
  limit = 50,
  before?: string | null,
): Promise<CommunityThread[]> {
  const data = await invokeGateway<{ threads?: CommunityThread[] }>({
    action: "threads",
    p_group_id: groupId,
    p_limit: limit,
    p_before: before ?? null,
  });
  return data.threads ?? [];
}

export async function communityCreateThread(
  groupId: string,
  title: string,
): Promise<CommunityThread> {
  const trimmed = title.trim();
  if (trimmed.length < 3 || trimmed.length > 400) {
    throw new CommunityApiError("invalid_message");
  }
  const data = await invokeGateway<{ thread?: CommunityThread }>({
    action: "thread-create",
    p_group_id: groupId,
    p_title: trimmed,
  });
  if (!data.thread?.id) throw new CommunityApiError("unknown", "Thread was not created");
  return data.thread;
}

export async function communityGetThreadMessages(
  threadId: string,
  limit = 80,
  before?: string | null,
): Promise<CommunityGatewayMessage[]> {
  const data = await invokeGateway<{ messages?: CommunityGatewayMessage[] }>({
    action: "thread-messages",
    p_thread_id: threadId,
    p_limit: limit,
    p_before: before ?? null,
  });
  return data.messages ?? [];
}

export async function communitySolveThread(
  threadId: string,
  solved = true,
): Promise<CommunityThread | null> {
  const data = await invokeGateway<{ thread?: CommunityThread }>({
    action: "thread-solve",
    p_thread_id: threadId,
    p_solved: solved,
  });
  return data.thread ?? null;
}

/** Arabic toast text for gateway/RPC error codes. */
export const COMMUNITY_ERROR_MESSAGES: Record<string, string> = {
  unauthorized: "يجب تسجيل الدخول أولاً",
  not_member: "لست عضواً في هذا الجروب",
  join_required: "اطلب الانضمام للجروب أولاً",
  banned: "أنت محظور من هذا الجروب",
  muted: "أنت مكتوم مؤقتاً من الكتابة",
  announcement_mode: "هذه القناة للإعلانات — النشر للمشرفين فقط",
  forum_use_threads: "منتدى الأسئلة بيشتغل بالثريدات",
  invalid_message: "الرسالة غير صالحة",
  reply_not_found: "الرسالة اللي بترد عليها مش موجودة",
  forbidden: "غير مسموح",
  not_found: "غير موجود",
  already_reported: "بلّغت عن هذه الرسالة من قبل",
  invalid_reaction: "تفاعل غير مدعوم",
  encryption_unavailable: "خدمة التشفير غير متاحة حالياً",
  unknown: "حدث خطأ، حاول مرة أخرى",
};

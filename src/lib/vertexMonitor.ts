import { getSupabase } from "./supabase";

/**
 * Vertex internal monitoring — feeds the shared /dev-monitor dashboard on the
 * Al-Nazir platform (same Supabase project).
 *
 * All writes go through the locked-down RPCs
 * (log_internal_client_error / log_internal_security_event /
 * log_internal_audit_event) with p_source_app = "vertex" — direct table
 * access is denied by RLS. Never logs keys, tokens or message bodies.
 */

export type MonitorSeverity = "warn" | "error" | "fatal";
export type MonitorSecurityEvent =
  | "spam_burst"
  | "rate_limit"
  | "unauthorized_access"
  | "failed_rpc";

const DEDUPE_MS = 10_000;
const lastReported = new Map<string, number>();
/** Last client errors kept in memory — attached to bug reports as context. */
const RECENT_ERRORS_MAX = 10;
const recentErrors: string[] = [];
let started = false;
let reporting = false; // recursion guard — a failed log call must not log itself

/** Snapshot of the most recent client-side errors (for app_reports.context). */
export function monitorRecentErrors(): string[] {
  return [...recentErrors];
}

function shouldReport(key: string): boolean {
  const now = Date.now();
  const last = lastReported.get(key) ?? 0;
  if (now - last < DEDUPE_MS) return false;
  lastReported.set(key, now);
  if (lastReported.size > 500) lastReported.clear();
  return true;
}

function clientMeta(extra?: Record<string, unknown>): Record<string, unknown> {
  if (typeof window === "undefined") return {};
  return {
    route: window.location.pathname,
    ua: navigator.userAgent,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    lang: navigator.language,
    ...extra,
  };
}

function rpcCall(fn: string, params: Record<string, unknown>): void {
  if (reporting) return;
  reporting = true;
  try {
    void Promise.resolve(getSupabase().rpc(fn, params))
      .then(() => undefined)
      .catch(() => undefined)
      .finally(() => {
        reporting = false;
      });
  } catch {
    reporting = false;
  }
}

function error(
  message: string,
  options?: {
    stack?: string;
    severity?: MonitorSeverity;
    route?: string;
    meta?: Record<string, unknown>;
  },
): void {
  if (!message || typeof window === "undefined") return;
  const severity = options?.severity ?? "error";
  const route = options?.route ?? window.location.pathname;
  recentErrors.push(
    `${new Date().toISOString()} [${severity}] ${route}: ${message}`.slice(0, 500),
  );
  if (recentErrors.length > RECENT_ERRORS_MAX) recentErrors.shift();
  const key = `${severity}|${route}|${message.slice(0, 120)}`;
  if (!shouldReport(key)) return;
  rpcCall("log_internal_client_error", {
    p_source_app: "vertex",
    p_route: route,
    p_error_message: message.slice(0, 4000),
    p_stack_trace: (options?.stack ?? "").slice(0, 12000) || null,
    p_severity: severity,
    p_meta: clientMeta(options?.meta),
  });
}

function security(eventType: MonitorSecurityEvent, details?: Record<string, unknown>): void {
  const key = `sec|${eventType}|${JSON.stringify(details ?? {}).slice(0, 120)}`;
  if (!shouldReport(key)) return;
  rpcCall("log_internal_security_event", {
    p_source_app: "vertex",
    p_event_type: eventType,
    p_details: clientMeta(details),
  });
}

function audit(
  action: string,
  options?: {
    entityType?: string;
    entityId?: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    meta?: Record<string, unknown>;
  },
): void {
  if (typeof window === "undefined") return;
  rpcCall("log_internal_audit_event", {
    p_source_app: "vertex",
    p_action: action,
    p_entity_type: options?.entityType ?? null,
    p_entity_id: options?.entityId ?? null,
    p_before: options?.before ?? null,
    p_after: options?.after ?? null,
    p_meta: clientMeta(options?.meta),
  });
}

/** Wire global error capture — call once on app mount (client only). */
function init(): void {
  if (started || typeof window === "undefined") return;
  started = true;

  window.addEventListener("error", (e) => {
    error(e.message || "window.onerror", {
      stack: e.error instanceof Error ? e.error.stack : undefined,
    });
  });

  window.addEventListener("unhandledrejection", (e) => {
    const reason = e.reason;
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === "string"
          ? reason
          : "unhandledrejection";
    error(message, {
      stack: reason instanceof Error ? reason.stack : undefined,
      severity: "error",
    });
  });
}

export const vertexMonitor = { init, error, security, audit };

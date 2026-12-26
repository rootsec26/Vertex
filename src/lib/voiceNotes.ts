"use client";

import { getSupabase } from "./supabase";

/**
 * Voice-note helpers: MediaRecorder capture + upload to the public
 * `community-files` bucket (path must start with the user id — storage RLS).
 */

export interface VoiceBlob {
  blob: Blob;
  mimeType: string;
  ext: string;
  durationSec: number;
}

/** Pick the best supported audio mime (webm/opus first, mp4 for iOS Safari). */
export function pickAudioMime(): { mimeType: string; ext: string } {
  if (typeof MediaRecorder === "undefined") {
    return { mimeType: "", ext: "webm" };
  }
  const candidates: [string, string][] = [
    ["audio/webm;codecs=opus", "webm"],
    ["audio/webm", "webm"],
    ["audio/mp4", "m4a"],
    ["audio/aac", "aac"],
    ["audio/ogg;codecs=opus", "ogg"],
  ];
  for (const [mime, ext] of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return { mimeType: mime, ext };
    } catch {
      /* keep looking */
    }
  }
  return { mimeType: "", ext: "webm" };
}

export function formatVoiceDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

/* -------------------- voice marker in message text ------------------- */
// Community voice notes carry the duration in the (encrypted) content and the
// audio URL in media_url. DM voice notes have no media column, so the marker
// embeds duration + URL inside the content itself.
// Format: VOICE_NOTE|<durationSec>|<optional url>

const VOICE_RE = /^VOICE_NOTE\|(\d+)(?:\|(.+))?$/;

export function voiceMarker(durationSec: number, url?: string): string {
  return url ? `VOICE_NOTE|${Math.round(durationSec)}|${url}` : `VOICE_NOTE|${Math.round(durationSec)}`;
}

export function parseVoiceMarker(
  text: string,
): { duration: number; url?: string } | null {
  const m = VOICE_RE.exec(text.trim());
  if (!m) return null;
  return { duration: Number(m[1]) || 0, url: m[2] || undefined };
}

/** Upload a recorded voice blob; returns the public URL + path. */
export async function uploadVoiceNote(
  voice: VoiceBlob,
  userId: string,
): Promise<{ url: string; path: string } | null> {
  try {
    const sb = getSupabase();
    const path = `${userId}/voice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${voice.ext}`;
    const { error } = await sb.storage
      .from("community-files")
      .upload(path, voice.blob, {
        contentType: voice.mimeType || "audio/webm",
        cacheControl: "3600",
        upsert: false,
      });
    if (error) return null;
    const { data } = sb.storage.from("community-files").getPublicUrl(path);
    return data?.publicUrl ? { url: data.publicUrl, path } : null;
  } catch {
    return null;
  }
}

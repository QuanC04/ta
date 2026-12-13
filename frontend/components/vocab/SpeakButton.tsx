"use client";

import { useSyncExternalStore } from "react";
import { isSpeechSupported, speak } from "@/lib/speech";

const subscribe = () => () => {};

/** 🔊 button that reads English text aloud; hidden where the browser has no speech. */
export function SpeakButton({ text, label = "Nghe phát âm", className = "" }: { text: string; label?: string; className?: string }) {
  // Server render has no window: decide on the client only, without a hydration mismatch.
  const supported = useSyncExternalStore(subscribe, isSpeechSupported, () => false);
  if (!supported || !text.trim()) return null;
  return (
    <button
      type="button"
      onClick={() => speak(text)}
      aria-label={`${label}: ${text}`}
      title={label}
      className={`rounded-full px-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-indigo-600 dark:hover:bg-zinc-800 dark:hover:text-indigo-400 ${className}`}
    >
      🔊
    </button>
  );
}

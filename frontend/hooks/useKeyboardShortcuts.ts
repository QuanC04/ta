"use client";

import { useEffect, useRef } from "react";

export interface ShortcutHandlers {
  /** Ctrl pressed and released on its own. */
  onCtrlTap: () => void;
  /** Any other key without Ctrl/Alt/Meta. `event.key` is passed as is. Return true when handled. */
  onKey: (key: string, event: KeyboardEvent) => boolean;
}

/** True while the user types in a text field, where letters and Space must stay text. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) {
    return !["button", "checkbox", "radio", "range", "submit", "reset", "file"].includes(target.type);
  }
  return false;
}

/**
 * Global player shortcuts.
 *
 * Ctrl fires on key *release*, and only if no other key or mouse button was used while it was
 * held, so Ctrl+C, Ctrl+R and Ctrl+click keep working. Because a bare Ctrl types nothing, the
 * tap also works inside text fields (for dictation later); every other shortcut is ignored there.
 */
export function useKeyboardShortcuts(handlers: ShortcutHandlers) {
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    let ctrlArmed = false;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Control") {
        if (!event.repeat) ctrlArmed = !event.altKey && !event.shiftKey && !event.metaKey;
        return;
      }
      ctrlArmed = false; // any other key turns Ctrl into a combo

      if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
      if (isTypingTarget(event.target)) return;

      // A focused button or slider would also react to Space/arrows: take focus away first.
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target !== document.body &&
        (event.key === " " || event.key.startsWith("Arrow"))
      ) {
        target.blur();
      }

      if (handlersRef.current.onKey(event.key, event)) event.preventDefault();
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== "Control") return;
      if (ctrlArmed) handlersRef.current.onCtrlTap();
      ctrlArmed = false;
    };

    const disarm = () => {
      ctrlArmed = false;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("pointerdown", disarm);
    window.addEventListener("wheel", disarm, { passive: true }); // Ctrl+wheel zooms
    window.addEventListener("blur", disarm);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("pointerdown", disarm);
      window.removeEventListener("wheel", disarm);
      window.removeEventListener("blur", disarm);
    };
  }, []);
}

/**
 * Touch screens (a finger, "coarse" pointer) need bigger targets and have no hover.
 * These classes change nothing with a mouse.
 */

/** A small inline button grows to about 36px, enough for a fingertip. */
export const touchTarget = "pointer-coarse:min-h-9 pointer-coarse:min-w-9 pointer-coarse:px-2.5";

/** Controls that fade in on hover stay fully visible, since a finger cannot hover. */
export const touchShown = "pointer-coarse:visible pointer-coarse:opacity-100";

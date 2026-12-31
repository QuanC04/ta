import { API_URL, audioSrc, downloadAudio, type Track } from "./api";
import { MAX_DICTATION_BYTES } from "./dictation-audio";

const CACHE = "ta-saved-audio-v1";
const FILE_TIMEOUT_MS = 30_000;
type AudioIdentity = Pick<Track, "id" | "createdAt" | "sizeBytes">;

/** Never persist expiring R2 links or credentials. The track has already passed API authorization. */
function cacheKey({ id, createdAt, sizeBytes }: AudioIdentity) {
  return `${location.origin}/_ta_audio/${encodeURIComponent(API_URL)}/${id}/${encodeURIComponent(createdAt)}/${sizeBytes}`;
}

export async function removeSavedAudio(track: AudioIdentity) {
  if (typeof caches !== "undefined") await (await caches.open(CACHE)).delete(cacheKey(track));
}

export async function openTrackAudio(track: AudioIdentity & Pick<Track, "audioUrl">, signal: AbortSignal) {
  let cache: Cache | undefined;
  let saved: Blob | undefined;
  if (track.sizeBytes <= MAX_DICTATION_BYTES) {
    try {
      cache = await caches.open(CACHE);
      const response = await cache.match(cacheKey(track));
      if (response) {
        const blob = await response.blob();
        if (blob.size === track.sizeBytes) saved = blob;
        else await cache.delete(cacheKey(track));
      }
    } catch {
      cache = undefined; // Cache Storage may be blocked by the browser.
    }
  }
  signal.throwIfAborted();
  const local = saved ? URL.createObjectURL(saved) : null;
  if (local) signal.addEventListener("abort", () => URL.revokeObjectURL(local), { once: true });

  // Share one compressed file between waveform generation, dictation and optional device storage.
  let pending = saved ? Promise.resolve(saved) : undefined;
  const load = async () => {
    signal.throwIfAborted();
    if (!pending) {
      const controller = new AbortController();
      const stop = () => controller.abort();
      const timer = window.setTimeout(stop, FILE_TIMEOUT_MS);
      signal.addEventListener("abort", stop, { once: true });
      pending = downloadAudio(track.id, MAX_DICTATION_BYTES, controller.signal)
        .catch((error) => {
          pending = undefined;
          throw error;
        })
        .finally(() => {
          window.clearTimeout(timer);
          signal.removeEventListener("abort", stop);
        });
    }
    return pending;
  };
  return {
    url: local ?? audioSrc(track),
    saved: Boolean(saved),
    canSave: Boolean(cache),
    load,
    async keep(enabled: boolean) {
      if (!cache) throw new Error("Device storage unavailable");
      if (!enabled) return removeSavedAudio(track);
      const file = await load();
      if (file.size !== track.sizeBytes) throw new Error("Incomplete audio file");
      await cache.put(cacheKey(track), new Response(file));
    },
  };
}

export type TrackAudio = Awaited<ReturnType<typeof openTrackAudio>>;

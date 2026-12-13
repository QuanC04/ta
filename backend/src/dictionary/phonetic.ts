/** One pronunciation from Free Dictionary: the IPA text and the audio file it came with. */
export interface Pronunciation {
  text: string;
  audio: string;
}

/** "book-uk.mp3" → "uk"; '' when the audio is missing or names no accent. */
function accentOf(p: Pronunciation): string {
  return p.audio.match(/-([a-z]{2})\.mp3$/i)?.[1]?.toLowerCase() ?? '';
}

function mostFrequent(values: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best = '';
  let bestCount = 0;
  for (const [v, n] of counts) {
    if (n > bestCount) {
      best = v;
      bestCount = n;
    }
  }
  return best;
}

/** Puts IPA between single slashes: "fɪks" and "/fɪks/" both give "/fɪks/". */
export function slashed(ipa: string): string {
  const core = ipa.trim().replace(/^[/[]+|[/\]]+$/g, '').trim();
  return core ? `/${core}/` : '';
}

/**
 * The pronunciation to show: the British one (its audio ends in -uk), else the American one,
 * else the most frequent one without a named accent; other accents (-au...) only when
 * nothing else exists.
 */
export function pickPhonetic(list: readonly Pronunciation[]): string {
  const withText = list.filter((p) => p.text.trim());
  const uk = withText.find((p) => accentOf(p) === 'uk');
  if (uk) return slashed(uk.text);
  const us = withText.find((p) => accentOf(p) === 'us');
  if (us) return slashed(us.text);
  const neutral = withText.filter((p) => !accentOf(p));
  return slashed(mostFrequent((neutral.length > 0 ? neutral : withText).map((p) => p.text.trim())));
}

/** "/ˈfɪks/" + "/ʌp/" → "/ˈfɪks ʌp/"; '' when any word has no pronunciation. */
export function joinPhonetics(parts: readonly string[]): string {
  if (parts.length === 0 || parts.some((p) => !p.trim())) return '';
  return slashed(parts.map((p) => slashed(p).slice(1, -1)).join(' '));
}

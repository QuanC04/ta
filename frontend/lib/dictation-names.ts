import type { TranscriptLine } from "./api";

const common = new Set("Alex Alice Amanda Amy Anna Ben Bob Brian Chris David Debbie Emma Jack James Jane John Kate Lisa Lucy Mark Mary Michael Paul Peter Rachel Robert Sarah Tom".split(" "));
const roles = /^(?:speaker|man|woman|boy|girl|teacher|student|narrator|interviewer|customer|receptionist|doctor|mr|mrs|ms|dr)$/i;
const cue = /(?:\b(?:hi|hello|hey|dear|thanks|thank you|mr|mrs|ms|miss|dr|professor|i['’]m|my name is|this is|meet|called|named))[,!.]?\s+$/i;

export function nameToken(word: string) {
  return word.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "").replace(/['’]s$/, "");
}

/** Collect names once per transcript, including introductions in other lines. */
export function transcriptNames(lines: TranscriptLine[]) {
  const names = new Set(common);
  for (const { speaker, text } of lines) {
    for (const word of speaker?.split(/\s+/) ?? []) {
      const name = nameToken(word);
      if (name.length > 1 && !roles.test(name)) names.add(name.toLowerCase());
    }
    for (const match of text.matchAll(/\S+/g)) {
      const name = nameToken(match[0]);
      if (!/^\p{Lu}\p{Ll}[\p{L}'’-]*$/u.test(name) || roles.test(name)) continue;
      const before = text.slice(0, match.index);
      if (cue.test(before) && !/^(?:How|What|Where|Who|Why|Can|Do|Are|Good|There|Everyone|Hi|Hello|Yes|No|The|And|It|Is)$/.test(name)) {
        names.add(name);
      }
    }
  }
  return names;
}

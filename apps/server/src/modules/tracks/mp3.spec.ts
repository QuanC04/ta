import { looksLikeMp3, titleFromFileName } from './mp3.js';

describe('looksLikeMp3', () => {
  it('accepts an ID3v2 tag', () => {
    expect(looksLikeMp3(Uint8Array.from([0x49, 0x44, 0x33, 0x04]))).toBe(true);
  });

  it('accepts an MPEG-1 Layer III frame sync', () => {
    expect(looksLikeMp3(Uint8Array.from([0xff, 0xfb, 0x90, 0x00]))).toBe(true);
  });

  it('rejects other content', () => {
    expect(looksLikeMp3(new TextEncoder().encode('<html>'))).toBe(false);
    expect(looksLikeMp3(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]))).toBe(false); // PNG
    expect(looksLikeMp3(Uint8Array.from([0xff, 0xf9]))).toBe(false); // reserved layer
    expect(looksLikeMp3(new Uint8Array())).toBe(false);
  });
});

describe('titleFromFileName', () => {
  it('drops the extension and turns underscores into spaces', () => {
    expect(titleFromFileName('Unit_01_Bài nghe.mp3')).toBe('Unit 01 Bài nghe');
  });

  it('falls back when nothing is left', () => {
    expect(titleFromFileName('.mp3')).toBe('Untitled');
  });
});

/**
 * Teinte une icône dessinée d'une seule couleur (silhouette) et la renvoie en image PNG « data: »,
 * prête pour un widget. Sert à « Couleur des icônes » et à « Couleurs du fond d'écran ».
 * Fait tout en JavaScript (aucun module natif) : PNG non compressé, ~65 Ko, calculé en quelques ms.
 */
import { ICON_MASKS, MASK_SIZE } from './iconMasks';

export type MaskName = 'micro' | 'lune' | 'coucher' | 'endormissement' | 'reveil' | 'lever';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeBase64(text: string): Uint8Array {
  const lookup = new Uint8Array(128);
  for (let i = 0; i < B64.length; i++) lookup[B64.charCodeAt(i)] = i;
  const clean = text.replace(/=+$/, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = lookup[clean.charCodeAt(i)];
    const b = lookup[clean.charCodeAt(i + 1)];
    const c = i + 2 < clean.length ? lookup[clean.charCodeAt(i + 2)] : 0;
    const d = i + 3 < clean.length ? lookup[clean.charCodeAt(i + 3)] : 0;
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

export function encodeBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    s += i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=';
    s += i + 2 < bytes.length ? B64[n & 63] : '=';
  }
  return s;
}

let CRC_TABLE: Uint32Array | null = null;
function crc32(bytes: Uint8Array, start: number, end: number): number {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** PNG RGBA (8 bits) sans compression : flux zlib fait de blocs « stockés ». */
export function encodePng(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const rowLen = width * 4 + 1;
  const raw = new Uint8Array(rowLen * height);
  for (let y = 0; y < height; y++) {
    raw[y * rowLen] = 0;
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * rowLen + 1);
  }
  const blocks = Math.max(1, Math.ceil(raw.length / 65535));
  const zlib = new Uint8Array(2 + raw.length + blocks * 5 + 4);
  let p = 0;
  zlib[p++] = 0x78;
  zlib[p++] = 0x01;
  for (let b = 0; b < blocks; b++) {
    const start = b * 65535;
    const len = Math.min(65535, raw.length - start);
    zlib[p++] = b === blocks - 1 ? 1 : 0;
    zlib[p++] = len & 255;
    zlib[p++] = len >> 8;
    zlib[p++] = ~len & 255;
    zlib[p++] = (~len >> 8) & 255;
    zlib.set(raw.subarray(start, start + len), p);
    p += len;
  }
  let a = 1;
  let bb = 0;
  for (let i = 0; i < raw.length; i++) {
    a = (a + raw[i]) % 65521;
    bb = (bb + a) % 65521;
  }
  const adler = ((bb << 16) | a) >>> 0;
  zlib[p++] = adler >>> 24;
  zlib[p++] = (adler >>> 16) & 255;
  zlib[p++] = (adler >>> 8) & 255;
  zlib[p++] = adler & 255;

  const chunks: [string, Uint8Array][] = [
    ['IHDR', new Uint8Array([width >>> 24, (width >>> 16) & 255, (width >>> 8) & 255, width & 255, height >>> 24, (height >>> 16) & 255, (height >>> 8) & 255, height & 255, 8, 6, 0, 0, 0])],
    ['IDAT', zlib.subarray(0, p)],
    ['IEND', new Uint8Array(0)],
  ];
  const total = 8 + chunks.reduce((n, [, d]) => n + 12 + d.length, 0);
  const out = new Uint8Array(total);
  out.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  let q = 8;
  for (const [type, data] of chunks) {
    const len = data.length;
    out.set([len >>> 24, (len >>> 16) & 255, (len >>> 8) & 255, len & 255], q);
    q += 4;
    const typeStart = q;
    for (let i = 0; i < 4; i++) out[q++] = type.charCodeAt(i);
    out.set(data, q);
    q += len;
    const crc = crc32(out, typeStart, q);
    out.set([crc >>> 24, (crc >>> 16) & 255, (crc >>> 8) & 255, crc & 255], q);
    q += 4;
  }
  return out;
}

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

const cache = new Map<string, string>();

/** Image « data: » de l'icône `name` en silhouette de couleur `hex` (#rrggbb). */
export function tintedIcon(name: MaskName, hex: string): string {
  const key = name + hex;
  const hit = cache.get(key);
  if (hit) return hit;
  const alpha = decodeBase64(ICON_MASKS[name]);
  const [r, g, b] = parseHex(hex);
  const rgba = new Uint8Array(MASK_SIZE * MASK_SIZE * 4);
  for (let i = 0; i < alpha.length; i++) {
    rgba[i * 4] = r;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = b;
    rgba[i * 4 + 3] = alpha[i];
  }
  const uri = 'data:image/png;base64,' + encodeBase64(encodePng(MASK_SIZE, MASK_SIZE, rgba));
  cache.set(key, uri);
  return uri;
}

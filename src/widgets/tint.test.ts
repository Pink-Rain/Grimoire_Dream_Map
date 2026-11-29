import { describe, expect, it } from 'vitest';
import { encodeBase64, encodePng, tintedIcon } from './tint';

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

describe('icônes teintées des widgets', () => {
  it('fabrique un PNG valide (zlib et pixels relus)', async () => {
    const rgba = new Uint8Array(3 * 2 * 4).map((_, i) => (i * 7) & 255);
    const png = encodePng(3, 2, rgba);
    expect([...png.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const view = new DataView(png.buffer);
    const idatLen = view.getUint32(33);
    expect(String.fromCharCode(...png.slice(37, 41))).toBe('IDAT');
    const raw = await inflate(png.slice(41, 41 + idatLen));
    expect(raw.length).toBe(2 * (3 * 4 + 1));
    expect([...raw.slice(1, 13)]).toEqual([...rgba.slice(0, 12)]);
  });

  it('gère les gros PNG (plusieurs blocs) et le base64', async () => {
    const big = encodePng(200, 200, new Uint8Array(200 * 200 * 4).fill(9));
    const idatLen = new DataView(big.buffer).getUint32(33);
    expect((await inflate(big.slice(41, 41 + idatLen))).length).toBe(200 * 801);
    expect(encodeBase64(new Uint8Array([77, 97, 110]))).toBe('TWFu');
    expect(encodeBase64(new Uint8Array([77, 97]))).toBe('TWE=');
  });

  it('teinte le micro dans la couleur demandée', () => {
    const uri = tintedIcon('micro', '#d9a6b0');
    expect(uri.startsWith('data:image/png;base64,iVBORw0KGgo')).toBe(true);
    expect(tintedIcon('micro', '#d9a6b0')).toBe(uri);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createVillageTextures } from './villageTextures';

describe('village image readiness', () => {
  const decode = vi.fn(async () => {});
  const fetchImage = vi.fn(async (_url: string) => new Response('image'));

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', { createElement: () => ({}) });
    vi.stubGlobal('Image', class { decode = decode; });
    vi.stubGlobal('fetch', fetchImage);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    fetchImage.mockReset();
    decode.mockReset();
  });

  it('never marks the 3D scene ready before the images decode', async () => {
    let finish!: () => void;
    const blocked = new Promise<void>((resolve) => { finish = resolve; });
    decode.mockReturnValue(blocked);
    const village = createVillageTextures();
    const onReady = vi.fn();
    const ready = village.ready('moonlit-clearing').then(onReady);
    await vi.advanceTimersByTimeAsync(1);
    expect(onReady).not.toHaveBeenCalled();
    finish();
    await ready;
    expect(onReady).toHaveBeenCalledWith(true);
  });

  it('recovers from a transient image error with one fresh request', async () => {
    fetchImage.mockResolvedValueOnce(new Response(null, { status: 503 }));
    const village = createVillageTextures();
    await vi.advanceTimersByTimeAsync(500);
    expect(await village.ready('woodland-cabin')).toBe(true);
    expect(fetchImage).toHaveBeenCalledTimes(5);
    expect(fetchImage).toHaveBeenLastCalledWith(
      expect.stringContaining('village-main.jpg'), expect.objectContaining({ cache: 'reload' })
    );
  });

  it('keeps the painted village usable when the cottage atlas is denied', async () => {
    fetchImage.mockImplementation(async url => new Response(null, {
      status: url.endsWith('cottages-atlas.png') ? 403 : 200,
    }));
    const village = createVillageTextures();
    expect(await village.ready('moonlit-clearing')).toBe(false);
    expect(await village.ready('woodland-cabin')).toBe(true);
    expect(fetchImage).toHaveBeenCalledTimes(4);
  });

  it('gives up on undecodable responses instead of showing empty billboards', async () => {
    decode.mockRejectedValue(new Error('invalid image'));
    const village = createVillageTextures();
    await vi.advanceTimersByTimeAsync(500);
    expect(await village.ready('moonlit-clearing')).toBe(false);
    expect(await village.ready('woodland-cabin')).toBe(false);
    expect(fetchImage).toHaveBeenCalledTimes(8);
  });
});

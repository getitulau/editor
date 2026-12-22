// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Tests page-wide document fonts. Register a family from bytes or a URL, then inspect the faces
 * available for browser layout.
 */
import {Font} from '../../src/fonts/font.ts';
import {registerFontFamily} from '../../src/index.ts';
import regular from '../../assets/fonts/liberation_sans/LiberationSans-Regular.ttf?no-inline';
import variable from '../../assets/fonts/roboto/Roboto-Italic.ttf?no-inline';

/** All faces the browser has registered for this family. */
function faces(name: string) {
  return [...document.fonts].filter((face) => face.family.replace(/['"]/g, '') === name);
}

describe('registerFontFamily', () => {
  it('registers a static face from bytes and a variable face from a URL', async () => {
    const bytes = await (await fetch(regular)).arrayBuffer();
    await registerFontFamily('Spec Sans', [
      {source: bytes}, {source: variable, style: 'italic', weight: [100, 900]},
    ]);
    expect(faces('Spec Sans').map((face) => [face.status, face.style, face.weight])).toEqual([
      ['loaded', 'normal', '400'], ['loaded', 'italic', '100 900'],
    ]);
  });

  it.each(['Math', 'Foo.Bar'])('selects the registered face when CSS could misread %s', async (name) => {
    await registerFontFamily(name, [{source: regular}]);
    const font = new Font(name);
    const loaded = await document.fonts.load(font.getCssFontString('16px'), 'Hello');
    expect(loaded).toContain(faces(name)[0]);
  });

  it('rejects duplicate families even during the first registration', async () => {
    const loading = registerFontFamily('Spec First', [{source: regular}]);
    await expect(registerFontFamily('spec first', [{source: regular}])).rejects.toThrow('already registered');
    await loading;
    await expect(registerFontFamily('Spec First', [{source: regular}])).rejects.toThrow('already registered');
    expect(faces('Spec First')).toHaveLength(1);
  });

  it('rejects a reversed variable weight range', async () => {
    await expect(registerFontFamily('Spec Range', [
      {source: variable, weight: [900, 100]},
    ])).rejects.toThrow('ascending range');
    expect(faces('Spec Range')).toHaveLength(0);
  });

  it('rejects overlapping ranges within the same style', async () => {
    await expect(registerFontFamily('Spec Overlap', [
      {source: variable, weight: [100, 900]}, {source: regular, weight: 700},
    ])).rejects.toThrow('same style and weight');
    expect(faces('Spec Overlap')).toHaveLength(0);
  });

  it('registers no faces if one file is invalid and accepts a retry', async () => {
    const bytes = await (await fetch(regular)).arrayBuffer();
    await expect(registerFontFamily('Spec Invalid', [
      {source: bytes}, {source: new ArrayBuffer(8), weight: 700},
    ])).rejects.toThrow('TTF or OTF');
    expect(faces('Spec Invalid')).toHaveLength(0);
    await registerFontFamily('Spec Invalid', [{source: bytes}]);
    expect(faces('Spec Invalid')).toHaveLength(1);
  });

  it('retries only the file with a temporary server error', async () => {
    const request = vi.spyOn(window, 'fetch').mockResolvedValueOnce(new Response(null, {status: 503}));
    await registerFontFamily('Spec Retry', [{source: regular}, {source: variable, style: 'italic'}]);
    expect(request.mock.calls.map(([url]) => url)).toEqual([regular, variable, regular]);
    expect(faces('Spec Retry')).toHaveLength(2);
  });

  it('recovers from an interrupted download', async () => {
    const request = vi.spyOn(window, 'fetch').mockRejectedValueOnce(new TypeError('Network error'));
    await registerFontFamily('Spec Network', [{source: regular}]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(faces('Spec Network')).toHaveLength(1);
  });

  it('stops after one retry and leaves the family available for a new attempt', async () => {
    const request = vi.spyOn(window, 'fetch')
        .mockResolvedValueOnce(new Response(null, {status: 502}))
        .mockResolvedValueOnce(new Response(null, {status: 503}));
    vi.useFakeTimers({toFake: ['setTimeout']});
    try {
      const failure = expect(registerFontFamily('Spec Gateway', [{source: regular}])).rejects.toThrow('503');
      await vi.advanceTimersByTimeAsync(999);
      const requestsBeforeRetry = request.mock.calls.length;
      await vi.advanceTimersByTimeAsync(1);
      await failure;
      expect(requestsBeforeRetry).toBe(1);
      expect(request).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
    expect(faces('Spec Gateway')).toHaveLength(0);
    await registerFontFamily('Spec Gateway', [{source: regular}]);
    expect(faces('Spec Gateway')).toHaveLength(1);
  });

  it('respects a server that asks for a later retry', async () => {
    const response = new Response(null, {status: 503, headers: {'Retry-After': '60'}});
    const request = vi.spyOn(window, 'fetch').mockResolvedValueOnce(response);
    await expect(registerFontFamily('Spec Busy', [{source: regular}])).rejects.toThrow('503');
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('does not repeat a missing file request or an invalid download', async () => {
    const request = vi.spyOn(window, 'fetch')
        .mockResolvedValueOnce(new Response(null, {status: 404}))
        .mockResolvedValueOnce(new Response('invalid data'));
    await expect(registerFontFamily('Spec Gone', [{source: regular}])).rejects.toThrow('404');
    await expect(registerFontFamily('Spec Gone', [{source: regular}])).rejects.toThrow('TTF or OTF');
    expect(request).toHaveBeenCalledTimes(2);
    expect(faces('Spec Gone')).toHaveLength(0);
  });
});

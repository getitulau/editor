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

function faces(name) {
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

  it('reports the HTTP error and retries the file on the next registration', async () => {
    vi.spyOn(window, 'fetch').mockResolvedValueOnce(new Response(null, {status: 503}));
    await expect(registerFontFamily('Spec Retry', [{source: regular}])).rejects.toThrow('503');
    await registerFontFamily('Spec Retry', [{source: regular}]);
    expect(faces('Spec Retry')).toHaveLength(1);
  });
});

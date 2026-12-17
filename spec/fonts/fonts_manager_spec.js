// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Tests parsing font variations and loading the configured faces. Google Fonts requests
 * get a local stylesheet and a bundled font.
 */
import {Font} from '../../src/fonts/font.ts';
import {FontsManager, buildGoogleFontsCssUrl, parseFontFaces} from '../../src/fonts/fonts_manager.ts';

describe('FontsManager', () => {
  describe('getFontFromVariationDescription', () => {
    it('should read the whole description after the first colon as the variation', () => {
      const manager = new FontsManager();

      expect(manager.getFontFromVariationDescription('Liberation Sans:i7').toCssString())
          .toBe('italic 700 300px \'Liberation Sans\'');
      expect(manager.getFontFromVariationDescription('Liberation Sans:n7:extra').toCssString())
          .toBe('normal 400 300px \'Liberation Sans\'');
    });

    it('should read a family named as a property every object has as that family', () => {
      const manager = new FontsManager();

      for (const name of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) {
        expect(manager.getFontFromVariationDescription(name).toCssString(), name).toBe(`normal 400 300px ${name}`);
      }
    });
  });

  describe('preloadFonts', () => {
    const url = new URL('../../assets/fonts/liberation_sans/LiberationSans-Regular.ttf', import.meta.url);
    const face = (weight) => `@font-face { font-family: Spec; font-weight: ${weight}; src: url(${url}); }`;
    let manager;
    let add;

    beforeEach(() => {
      manager = new FontsManager();
      add = vi.spyOn(document.fonts, 'add');
    });

    afterEach(() => {
      for (const [font] of add.mock.calls) {
        document.fonts.delete(font);
      }
    });

    function load(variations) {
      return new Promise((resolve) => manager.preloadFonts({Google: {Spec: variations}}, resolve));
    }

    it('shares a pending variation and requests only the additional weight', async () => {
      const request = vi.spyOn(window, 'fetch').mockImplementation(async (url) =>
        new Response(face(url.endsWith('400') ? 400 : 700)));

      await Promise.all([load(['n4']), load(['n4', 'n7'])]);

      expect(request.mock.calls.map(([url]) => url.split('@')[1])).toEqual(['0,400', '0,700']);
      expect(add.mock.calls.map(([font]) => font.weight).sort()).toEqual(['400', '700']);
    });

    it('retries failed loads without registering a face twice', async () => {
      const request = vi.spyOn(window, 'fetch').mockImplementation(async () => new Response(face(400) + face(700)));
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      vi.spyOn(FontFace.prototype, 'load').mockRejectedValueOnce(new Error('Font unavailable'));

      await load(['n4', 'n7']);
      expect(warn).toHaveBeenCalledOnce();
      await load(['n4', 'n7']);

      expect(request).toHaveBeenCalledTimes(2);
      expect(add.mock.calls.map(([font]) => font.weight).sort()).toEqual(['400', '700']);
    });
  });

  describe('buildGoogleFontsCssUrl', () => {
    it('should request every variation once, sorted by italic axis and weight', () => {
      const fonts = [
        new Font('Open Sans', 'i7'),
        new Font('Open Sans', 'n4'),
        new Font('Open Sans', 'n4'),
        new Font('Roboto', 'n1'),
      ];

      expect(buildGoogleFontsCssUrl(fonts)).toEqual(
          'https://fonts.googleapis.com/css2?family=Open+Sans:ital,wght@0,400;1,700&family=Roboto:ital,wght@0,100');
    });
  });

  describe('parseFontFaces', () => {
    it('should create a font face for every @font-face rule', () => {
      const css = `
/* cyrillic */
@font-face {
  font-family: 'Roboto';
  font-style: italic;
  font-weight: 100;
  font-stretch: 100%;
  src: url(https://fonts.gstatic.com/s/roboto/v1/a.woff2) format('woff2');
  unicode-range: U+0301, U+0400-045F;
}
/* latin */
@font-face {
  font-family: 'Roboto';
  font-style: normal;
  font-weight: 400;
  src: url(https://fonts.gstatic.com/s/roboto/v1/b.woff2) format('woff2');
  unicode-range: U+0000-00FF;
}`;

      const faces = parseFontFaces(css);

      expect(faces.length).toEqual(2);
      expect(faces[0].family.replace(/"/g, '')).toEqual('Roboto');
      expect(faces[0].style).toEqual('italic');
      expect(faces[0].weight).toEqual('100');
      expect(faces[0].status).toEqual('unloaded');
      expect(faces[1].style).toEqual('normal');
      expect(faces[1].weight).toEqual('400');
    });

    it('should skip rules without a family or a source', () => {
      expect(parseFontFaces('@font-face { font-style: normal; }').length).toEqual(0);
      expect(parseFontFaces('body { color: red; }').length).toEqual(0);
    });
  });
});

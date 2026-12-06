// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/fonts/font_width_calculator.js.
 */
import {Size} from '../../src/utils/math.ts';
import {toCharCode} from '../../src/i18n/uchar.ts';
import {FontWidthCalculator} from '../../src/fonts/font_width_calculator.js';
import {FontsManager} from '../../src/fonts/fonts_manager.js';
import {env} from '../../src/env.js';


describe('FontWidthCalculator', () => {
  /** @type {!FontWidthCalculator} */
  let fontWidthCalculator;

  FontsManager.initialize(env['fonts']);

  /** @const {!FontsManager} */
  const fontsManager = FontsManager.getInstance();

  beforeEach(() => {
    fontWidthCalculator = new FontWidthCalculator();
  });

  afterEach(() => {
    let textMetricsElement = fontWidthCalculator['textMetricsElement_'];
    if (textMetricsElement) {
      textMetricsElement.parentElement.removeChild(textMetricsElement);
    }
  });

  beforeAll(() => {
    return new Promise((resolve, reject) => {
      fontsManager.preloadFonts(resolve);
    });
  });

  it('should measure text using DOM', () => {
    let font = fontsManager.getFontFromVariationDescription('Liberation Sans:i4');
    let textSize = fontWidthCalculator.measureTextInDom('text', font, '12');

    expect(textSize).toEqual(expect.any(Size));
    expect(textSize.width).toBeGreaterThan(10);
    expect(textSize.height).toBeGreaterThan(10);
  });

  it('should return canvas 2d context', () => {
    expect(fontWidthCalculator.getContext2d()).toEqual(
        expect.any(CanvasRenderingContext2D));
  });

  it('should return text width using canvas', () => {
    let width = fontWidthCalculator.getTextWidth('text', 'Liberation Sans:i4', '12');
    expect(width).toBeGreaterThan(10);
  });

  it('should return char width using canvas by char code', () => {
    let charCode = toCharCode('D');
    let fvd = 'Liberation Sans:i4';
    let fontSize = '12';
    let size = fontWidthCalculator.getCharSizeByCharCode(charCode, fvd, fontSize);
    expect(size).not.toBeNull();
    expect(size.width).toBeGreaterThan(0);
    expect(size.height).toBeGreaterThan(0);
  });

  it('should return char width using DOM for non-ASCII and ASCII chars', () => {
    let charCode1 = toCharCode('æ');
    let charCode2 = toCharCode('D');
    let fvd = 'Liberation Sans:i4';
    let fontSize = '12';
    let size1 = fontWidthCalculator.getCharSizeByCharCode(charCode1, fvd, fontSize);
    let size2 = fontWidthCalculator.getCharSizeByCharCode(charCode2, fvd, fontSize);

    expect(size1).not.toBeNull();
    expect(size1.width).toBeGreaterThan(0);
    expect(size1.height).toBeGreaterThan(0);
    expect(size2).not.toBeNull();
    expect(size2.width).toBeGreaterThan(0);
    expect(size2.height).toBeGreaterThan(0);
  });
});

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/document/document_settings.ts.
 */
import {DocumentSettings} from '../../src/document/document_settings.ts';

describe('DocumentSettings', () => {
  it('defaults to a pageless Letter page with 1 inch margins', () => {
    const settings = new DocumentSettings();

    expect(settings.getDocumentType()).toBe('pageless');
    expect(settings.getPaperSizeName()).toBe('Letter');
    expect(settings.getMargins()).toEqual({top: 1, right: 1, bottom: 1, left: 1});
    expect(settings.getMarginsPixel()).toEqual({top: 96, right: 96, bottom: 96, left: 96});
  });

  it('takes the margins a document sets, and the default for the others', () => {
    const settings = new DocumentSettings({type: 'pages', paperSize: 'A4', margins: {left: 0.75, right: 0.5}});

    expect(settings.getPaperSizeName()).toBe('A4');
    expect(settings.getMargins()).toEqual({top: 1, right: 0.5, bottom: 1, left: 0.75});
  });

  it('sets lines between the side margins on pages', () => {
    const settings = new DocumentSettings({type: 'pages', paperSize: 'Letter', margins: {left: 1.25, right: 0.75}});

    expect(settings.getContentWidthPixel()).toBe(816 - 120 - 72);
    expect(settings.getContentHeightPixel()).toBe(1056 - 96 - 96);
  });

  it('sets lines on the whole page width without pages', () => {
    const settings = new DocumentSettings({type: 'pageless', paperSize: 'Letter'});

    expect(settings.getContentWidthPixel()).toBe(settings.getPageWidthPixel());
  });

  it('sizes each paper in CSS pixels, at 96 to the inch', () => {
    const size = (paperSize: string) => {
      const settings = new DocumentSettings({type: 'pages', paperSize});
      return [settings.getPageWidthPixel(), settings.getPageHeightPixel()];
    };

    expect(size('Letter')).toEqual([816, 1056]);
    expect(size('Legal')).toEqual([816, 1344]);
    expect(size('Pocket Book')[0]).toBeCloseTo(408, 6);
    expect(size('Pocket Book')[1]).toBeCloseTo(659.52, 6);
    // 210 by 297 millimeters.
    expect(size('A4')[0]).toBeCloseTo(793.7, 1);
    expect(size('A4')[1]).toBeCloseTo(1122.5, 1);
  });

  it('sets a paper size it does not know on Letter, by name and by size', () => {
    // 'constructor' is a key PaperSize inherits from Object.prototype.
    for (const paperSize of ['B5', 'constructor']) {
      const settings = new DocumentSettings({type: 'pages', paperSize});

      expect(settings.getPaperSizeName()).toBe('Letter');
      expect([settings.getPageWidthPixel(), settings.getPageHeightPixel()]).toEqual([816, 1056]);
    }
  });

  it('does not share margins between settings', () => {
    const settings = new DocumentSettings();
    settings.getMargins().top = 3;

    expect(settings.getMargins().top).toBe(1);
  });
});

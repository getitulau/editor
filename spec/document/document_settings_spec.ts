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
    expect(size('A3')[0]).toBeCloseTo(1122.5, 1);
    expect(size('A3')[1]).toBeCloseTo(1587.4, 1);
    expect(size('A5')[0]).toBeCloseTo(559.4, 1);
    expect(size('A5')[1]).toBeCloseTo(793.7, 1);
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

  it('saves a custom landscape size in inches without sharing dimensions or margins', () => {
    const paperSize = {width: 11, height: 8.5};
    const settings = new DocumentSettings({type: 'pages', paperSize, margins: {right: 0.25}});
    paperSize.width = 5;
    const copy = settings.toModel();
    if (typeof copy.paperSize !== 'object') {
      throw new Error('Expected custom paper');
    }
    copy.paperSize.height = 10;
    copy.margins!.right = 1;
    expect(settings.getPaperSizeName()).toBe('Custom');
    expect(settings.getContentWidthPixel()).toBe(936);
    expect(settings.toModel()).toEqual({
      type: 'pages', paperSize: {width: 11, height: 8.5}, margins: {top: 1, bottom: 1, left: 1, right: 0.25},
    });
  });

  it('allows the limits and requires room for one inch of text in flow too', () => {
    const margins = {left: 0, right: 0, top: 10, bottom: 11};
    const model = {type: 'pageless' as const, paperSize: {width: 1, height: 22}, margins};
    expect(new DocumentSettings(model).toModel()).toEqual(model);
    for (const width of [0.99, 22.01, -1, Infinity, NaN]) {
      expect(new DocumentSettings({...model, paperSize: {width, height: 22}}).getPaperSizeName()).toBe('Letter');
    }
    for (const top of [10.01, -1, Infinity, NaN]) {
      const invalid = new DocumentSettings({...model, margins: {...margins, top}});
      expect(invalid.getMargins()).toEqual({top: 1, bottom: 1, left: 1, right: 1});
    }
  });

  it('opens invalid margins on named paper with the defaults', () => {
    for (const left of [-0.01, 6.51, NaN, Infinity]) {
      const settings = new DocumentSettings({type: 'pages', paperSize: 'Legal', margins: {left}});
      expect(settings.getMargins().left).toBe(1);
      expect(settings.getPaperSizeName()).toBe('Legal');
    }
  });

  it('keeps custom paper when only its margins are unusable', () => {
    const paperSize = {width: 6, height: 9};
    const settings = new DocumentSettings({type: 'pages', paperSize, margins: {left: 5.5}});
    expect(settings.toModel()).toEqual({type: 'pages', paperSize, margins: {top: 1, right: 1, bottom: 1, left: 1}});
  });

  it('accepts decimal margins that leave exactly one inch', () => {
    const paperSize = {width: 3.05, height: 9};
    const margins = {top: 1, right: 0.2, bottom: 1, left: 1.85};
    const settings = new DocumentSettings({type: 'pages', paperSize, margins});
    expect(settings.toModel()).toEqual({type: 'pages', paperSize, margins});
    expect(settings.withChanges({margins: {left: 1.86}})).toBeNull();
  });

  it('does not share margins between settings', () => {
    const settings = new DocumentSettings();
    settings.getMargins().top = 3;

    expect(settings.getMargins().top).toBe(1);
  });
});

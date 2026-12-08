// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/range/range_offset.js.
 */
import {createElement} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {Rect} from '../../src/utils/math.ts';
import {Content} from '../../src/content/content.js';
import {NodeOffsetInfo} from '../../src/range/node_offset_info.js';
import {Paragraph} from '../../src/content/paragraph.js';
import {RangeOffset} from '../../src/range/range_offset.js';
/** @import {Line} from '../../src/content/line.js' */


describe('RangeOffset', () => {
  let fakeParentElement = createElement('div');

  beforeAll(() => {
    document.body.appendChild(fakeParentElement);
  });

  afterAll(() => {
    document.body.removeChild(fakeParentElement);
  });

  it('should create range offset instance', () => {
    let text = '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.';
    let styles = {
      backgroundColor: [{
        color: '#3C3C3C',
        offsets: [{start: 0, end: 10}]
      }],
      font: [{
        variation: 'liberation sans:n4',
        size: '14',
        offsets: [{start: 0, end: 30}]
      }]
    };
    let content = new Content(text, styles);
    let paragraph = new Paragraph(content);
    paragraph.render(fakeParentElement);

    let firstLine = /** @type {!Line} */(paragraph.getChildAt(0));
    let nodeOffsetInfo = new NodeOffsetInfo(firstLine, 0, 10, 10);
    let rect = new Rect(100, 20, 0, 20);
    let rangeOffset = new RangeOffset(paragraph, nodeOffsetInfo, rect);

    expect(rangeOffset.getNode()).toEqual(paragraph);
    expect(rangeOffset.getNodeOffsetInfo()).toEqual(nodeOffsetInfo);
    expect(rangeOffset.getNodeBounds()).toEqual(rect);

    dispose(paragraph);
  });

  it('should check equality with another range offset', () => {
    let text1 = '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.';
    let styles1 = {
      backgroundColor: [{
        color: '#3C3C3C',
        offsets: [{start: 0, end: 10}]
      }],
      font: [{
        variation: 'liberation sans:n4',
        size: '14',
        offsets: [{start: 0, end: 30}]
      }]
    };
    let content1 = new Content(text1, styles1);
    let paragraph1 = new Paragraph(content1);
    let text2 = '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.';
    let styles2 = {
      backgroundColor: [{
        color: '#3C3C3C',
        offsets: [{start: 0, end: 10}]
      }],
      font: [{
        variation: 'liberation sans:n4',
        size: '14',
        offsets: [{start: 0, end: 30}]
      }]
    };
    let content2 = new Content(text2, styles2);
    let paragraph2 = new Paragraph(content2);

    paragraph1.render(fakeParentElement);
    paragraph2.render(fakeParentElement);

    let firstLineP1 = /** @type {!Line} */(paragraph1.getChildAt(0));
    let firstLineP2 = /** @type {!Line} */(paragraph2.getChildAt(0));
    let nodeOffsetInfo1 = new NodeOffsetInfo(firstLineP1, 0, 10, 10);
    let nodeOffsetInfo2 = new NodeOffsetInfo(firstLineP2, 0, 15, 15);
    let rect = new Rect(100, 20, 0, 20);
    let rangeOffset1 = new RangeOffset(paragraph1, nodeOffsetInfo1, rect);
    let rangeOffset2 = new RangeOffset(paragraph2, nodeOffsetInfo2, rect);
    let rangeOffset3 = new RangeOffset(paragraph1, nodeOffsetInfo1, rect);

    expect(rangeOffset1.equalTo(rangeOffset2)).toBeFalsy();
    expect(rangeOffset1.equalTo(rangeOffset3)).toBeTruthy();
  });
});

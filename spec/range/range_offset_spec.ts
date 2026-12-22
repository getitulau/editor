// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/range/range_offset.ts.
 */
import {createElement} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {Rect} from '../../src/utils/math.ts';
import {Content} from '../../src/content/content.ts';
import {RangeOffset} from '../../src/range/range_offset.ts';
import {ParagraphWrapper} from '../fixtures/paragraph_wrapper.ts';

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
    let paragraph = new ParagraphWrapper(content);
    paragraph.render(fakeParentElement);

    const nodeOffsetInfo = paragraph.getOffsetInfo(10)!;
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
    let paragraph1 = new ParagraphWrapper(content1);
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
    let paragraph2 = new ParagraphWrapper(content2);

    paragraph1.render(fakeParentElement);
    paragraph2.render(fakeParentElement);

    const rect = new Rect(100, 20, 0, 20);
    const offset = new RangeOffset(paragraph1, paragraph1.getOffsetInfo(10)!, rect);
    const otherParagraph = new RangeOffset(paragraph2, paragraph2.getOffsetInfo(10)!, rect);
    const sameOffset = new RangeOffset(paragraph1, paragraph1.getOffsetInfo(10)!, rect);
    const otherOffset = new RangeOffset(paragraph1, paragraph1.getOffsetInfo(15)!, rect);

    expect(offset.equalTo(otherParagraph)).toBeFalsy();
    expect(offset.equalTo(sameOffset)).toBeTruthy();
    expect(offset.equalTo(otherOffset)).toBeFalsy();

    dispose(paragraph1);
    dispose(paragraph2);
  });
});

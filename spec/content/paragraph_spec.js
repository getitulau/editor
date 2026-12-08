// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/content/paragraph.js.
 */
import {Content} from '../../src/content/content.js';
import {NodeType} from '../../src/content/node_type.ts';
import {ParagraphWrapper} from '../fixtures/paragraph_wrapper.js';
import {Paragraph} from '../../src/content/paragraph.js';
import {createElement} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
/** @import {NodeOffsetInfo} from '../../src/range/node_offset_info.js' */


describe('Paragraph', () => {
  let fakeParentElement = createElement('div');
  let lineText = '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.';
  let styles = {
    backgroundColor: [{
      color: '#3C3C3C',
      offsets: [{start: 0, end: 10}]
    }],
    font: [{
      'variation': 'liberation sans:n4',
      'size': '14',
      offsets: [{start: 0, end: 30}]
    }]
  };

  beforeAll(() => {
    document.body.appendChild(fakeParentElement);
  });

  afterAll(() => {
    document.body.removeChild(fakeParentElement);
  });

  it('should create paragraph and render content', () => {
    let content = new Content(lineText, styles);
    let paragraph = new ParagraphWrapper(content);
    paragraph.render(fakeParentElement);

    let el = paragraph.getContentElement();
    let expectedClass = Paragraph.CSS_CLASS;

    expect(el).toEqual(expect.any(Element));
    expect(el.className.indexOf(expectedClass) !== -1).toBeTruthy();
    expect(paragraph.getNodeType()).toEqual(NodeType.PARAGRAPH);

    dispose(paragraph);
  });

  it('should split the paragraph', () => {
    let content = new Content(lineText, styles);
    let paragraph = new ParagraphWrapper(content);
    paragraph.render(fakeParentElement);

    let nodeOffset = /** @type {!NodeOffsetInfo} */(paragraph.getOffsetInfo(15));
    let newParagraph = paragraph.split(nodeOffset);

    let expectedText = 'OLOR 𝌆sit amet.';
    let expectedStyle = {
      'font': [{
        'variation': 'liberation sans:n4',
        'size': '14',
        'offsets': [{'start': 0, 'end': 15}]
      }]
    };

    expect(newParagraph).toBeDefined();
    expect(newParagraph.getContent().getText()).toEqual(expectedText);
    expect(newParagraph.getContent().getTextStyles()).toEqual(expectedStyle);
  });
});

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/content/line.ts: rendering, selection, width and
 * alignment of a line.
 */
import {Content} from '../../src/content/content.ts';
import {getSize} from '../../src/utils/style.ts';
import {Line} from '../../src/content/line.ts';
import {NodeStyle} from '../../src/style/node/node_style.ts';
import {SelectionOverlay} from '../../src/selection/selection_overlay.ts';
import {TextAlign} from '../../src/typedefs.ts';

describe('Line', () => {
  it('should render without text', () => {
    const defaultStyles = {font: {variation: 'Roboto:i4', size: 10}};
    const content = new Content('', {}, undefined, defaultStyles);
    const line = new Line(content);

    line.render(document.body);

    expect(line.getContentRootElement()).toEqual(expect.any(Element));
    expect(line.getContentRootElement()!.textContent).toEqual('\u200B');

    line.dispose();
  });

  it('should render with text', () => {
    const lineText = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. ';
    const textStyles = {
      font: [{
        variation: 'liberation sans:n4',
        size: '14',
        offsets: [{start: 0, end: 31}]
      }]
    };
    const content = new Content(lineText, textStyles);
    const line = new Line(content);

    line.render(document.body);

    expect(line.getContentRootElement()!.textContent).toEqual(lineText.trimEnd());
    expect(line.getContent().getText()).toEqual(lineText);

    line.dispose();
  });

  it('should assign id', () => {
    const content = new Content('', {});
    const line = new Line(content);

    line.render(document.body);

    expect(line.getElement()!.getAttribute('id')).toEqual(expect.any(String));

    line.dispose();
  });

  it('should select line content and remove selection', () => {
    const lineText = '𐐀Lorem \t𝌆iPsum DOLOR 𝌆sit amet. \t';
    const styles = {
      'font': [{
        'variation': 'liberation sans:n4',
        'size': '14',
        'offsets': [{'start': 0, 'end': 33}]
      }]
    };
    const content = new Content(lineText, styles);
    const line = new Line(content);

    line.render(document.body);

    line.select();
    const element = line.getElementStrict().querySelector<HTMLElement>('.' + SelectionOverlay.CSS_CLASS);
    expect(element).toBeInstanceOf(HTMLElement);
    const wholeWidth = getSize(element).width;
    expect(wholeWidth).toBeGreaterThan(0);
    expect(wholeWidth).toBe(Math.round(content.getOffsetWidth(0, content.getLength())));

    line.select(0, 6);
    expect(getSize(element).width).toBeLessThan(wholeWidth);
    expect(getSize(element).width).toBe(Math.round(content.getOffsetWidth(0, 6)));

    line.unselect();
    expect(element!.isConnected).toBe(true);
    expect(element!.style.display).toBe('none');

    line.dispose();
  });

  it('selection overlay position should be different depending on text ' +
     'alignment', () => {
    const lineText = '𐐀Lorem \t𝌆iPsum DOLOR 𝌆sit amet. \t';
    const styles = {
      'font': [{
        'variation': 'liberation sans:n4',
        'size': '14',
        'offsets': [{'start': 0, 'end': 33}]
      }]
    };
    const content = new Content(lineText, styles);
    const line = new Line(content);
    const getSelectionOverlayBounds = () => {
      const element = line.getElement()!;
      const selectionOverlay =
          element.getElementsByClassName(SelectionOverlay.CSS_CLASS);
      return selectionOverlay[0].getBoundingClientRect();
    };

    line.render(document.body);

    // Left is the default alignment.
    line.select(0, 6);
    const xLeft = getSelectionOverlayBounds().x;

    content.setNodeStyle(NodeStyle.TEXT_ALIGN, TextAlign.CENTER);
    line.setContent(content);
    line.select(0, 6);
    const xCenter = getSelectionOverlayBounds().x;

    content.setNodeStyle(NodeStyle.TEXT_ALIGN, TextAlign.RIGHT);
    line.setContent(content);
    line.select(0, 6);
    const xRight = getSelectionOverlayBounds().x;

    expect(xLeft).toEqual(0);
    expect(xCenter).toBeGreaterThan(xLeft);
    expect(xRight).toBeGreaterThan(xCenter);

    line.dispose();
  });

  it('should select empty line', () => {
    const content = new Content('', {});
    const line = new Line(content);

    line.render(document.body);

    line.select(0, 0, true);
    const selectionOverlayElement =
        document.querySelector('.' + SelectionOverlay.CSS_CLASS);
    const selectionOverlaySize = getSize(selectionOverlayElement);

    expect(selectionOverlayElement).toEqual(expect.any(Element));
    expect(selectionOverlaySize.width).toEqual(Line.EXTRA_SELECTION_WIDTH);

    line.dispose();
  });

  it('should render extra selection for latest position of the line', () => {
    const lineText = '𐐀Lorem \t𝌆iPsum DOLOR 𝌆sit amet. \t';
    const styles = {
      'font': [{
        'variation': 'liberation sans:n4',
        'size': '14',
        'offsets': [{'start': 0, 'end': 33}]
      }]
    };
    const content = new Content(lineText, styles);
    const line = new Line(content);

    line.render(document.body);
    line.select(33, 33, true);

    const selectionOverlayElement =
        document.querySelector('.' + SelectionOverlay.CSS_CLASS);
    const selectionOverlaySize = getSize(selectionOverlayElement);

    expect(selectionOverlayElement).toEqual(expect.any(Element));
    expect(selectionOverlaySize.width).toEqual(Line.EXTRA_SELECTION_WIDTH);

    line.dispose();
  });

  it('positions the selection overlay at the selected offsets', () => {
    const content = new Content('abcdef', {
      font: [{variation: 'Liberation Sans:n4', size: 14, offsets: [{start: 0, end: 6}]}],
    });
    const line = new Line(content);
    line.render(document.body);
    const element = line.getElementStrict();
    const selector = '.' + SelectionOverlay.CSS_CLASS;
    expect(element.querySelector(selector)).toBeNull();

    line.select(2, 5);
    const overlay = element.querySelector<HTMLElement>(selector)!;
    expect(parseFloat(overlay.style.left)).toBeCloseTo(content.getOffsetWidth(0, 2), 0);
    expect(parseFloat(overlay.style.width)).toBe(Math.round(content.getOffsetWidth(2, 5)));

    line.unselect();
    expect(overlay.style.display).toBe('none');
    line.dispose();
  });

  it('should get the line width', () => {
    const lineText = '𐐀Lorem \t𝌆iPsum DOLOR 𝌆sit amet. \t';
    const styles = {
      'font': [{
        'variation': 'liberation sans:n4',
        'size': '14',
        'offsets': [{'start': 0, 'end': 33}]
      }]
    };
    const content = new Content(lineText, styles);
    const line = new Line(content);

    line.render(document.body);

    expect(line.getWidth()).toBeTypeOf('number');
    expect(line.getWidth()).toBeGreaterThan(0);

    line.dispose();
  });

  it('should set the width during setting content if ResizeObserver is not ' +
     'supported', ({onTestFinished}) => {
    vi.stubGlobal('ResizeObserver', undefined);
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });

    const lineText = '𐐀Lorem \t𝌆iPsum DOLOR 𝌆sit amet. \t';
    const styles = {
      'font': [{
        'variation': 'liberation sans:n4',
        'size': '14',
        'offsets': [{'start': 0, 'end': 33}]
      }]
    };
    const content = new Content(lineText, styles);
    const emptyContent = new Content('', {});
    const line = new Line(emptyContent);

    line.render(document.body);
    line.setContent(content);

    expect(line.getWidth()).toBeTypeOf('number');
    expect(line.getWidth()).toBeGreaterThan(0);

    line.dispose();
  });

  it('positions the caret according to the text alignment', () => {
    const lineText = '𐐀Lorem \t𝌆iPsum DOLOR 𝌆sit amet. \t';
    const styles = {
      'font': [{
        'variation': 'liberation sans:n4',
        'size': '14',
        'offsets': [{'start': 0, 'end': 33}]
      }]
    };
    const content = new Content(lineText, styles);
    const line = new Line(content);

    line.render(document.body);

    // Left is the default alignment.
    const xLeft = line.getCaretBounds(0, 0).left;

    content.setNodeStyle(NodeStyle.TEXT_ALIGN, TextAlign.CENTER);
    line.setContent(content);
    const xCenter = line.getCaretBounds(0, 0).left;

    content.setNodeStyle(NodeStyle.TEXT_ALIGN, TextAlign.RIGHT);
    line.setContent(content);
    const xRight = line.getCaretBounds(0, 0).left;

    expect(xLeft).toEqual(0);
    expect(xCenter).toBeGreaterThan(xLeft);
    expect(xRight).toBeGreaterThan(xCenter);

    line.dispose();
  });

  it.each([TextAlign.LEFT, TextAlign.CENTER, TextAlign.RIGHT, TextAlign.JUSTIFY])(
      'keeps clicks, the caret and the highlight together on a %s line', (textAlign) => {
        const text = 'b\tB e\u0301F  ';
        const content = new Content(text, {
          font: [{variation: 'Liberation Sans:n4', size: 14, offsets: [{start: 0, end: text.length}]}],
        }, {textAlign});
        if (textAlign === TextAlign.JUSTIFY) {
          content.setJustifyOffset(12);
        }
        const line = new Line(content);
        line.render(document.body);
        const midpoint = line.getCaretBounds(0, 0).left + content.getOffsetWidth(0, 1) / 2;
        expect(line.getOffsetByX(midpoint)).toBe(1);

        // The accent and its base share a single click target after the tab and space.
        const start = line.getCaretBounds(4, 0).left;
        const end = line.getCaretBounds(6, 0).left;
        expect(line.getOffsetByX(start + (end - start) * 0.4)).toBe(4);
        expect(line.getOffsetByX(start + (end - start) * 0.6)).toBe(6);

        line.select(4, 6);
        const highlight = line.getElementStrict().querySelector<HTMLElement>('.' + SelectionOverlay.CSS_CLASS)!;
        expect(parseFloat(highlight.style.left)).toBeCloseTo(start, 2);
        expect(highlight.offsetWidth).toBe(Math.round(end - start));
        line.dispose();
      });

  it('keeps the selected break inside the right edge of an empty right-aligned line', () => {
    const line = new Line(new Content('', {}, {textAlign: TextAlign.RIGHT}));
    line.render(document.body);
    line.select(0, 0, true);

    const element = line.getElementStrict();
    const highlight = element.querySelector('.' + SelectionOverlay.CSS_CLASS)!.getBoundingClientRect();
    expect(highlight.right).toBe(element.getBoundingClientRect().right);
    expect(highlight.width).toBe(Line.EXTRA_SELECTION_WIDTH);
    line.dispose();
  });

  it.each([
    {text: 'AiW', runs: [0, 0, 1, 2]},
    {text: 'x  ', runs: [0, 0, 0, 0]},
    {text: '\t\t\t', runs: [0, 0, 0, 0]},
  ])('takes the caret height from the visible run at each offset in "$text"', ({text, runs}) => {
    const font = [12, 10, 42].map((size, start) => ({
      variation: 'Liberation Sans:n4', size, offsets: [{start, end: start + 1}],
    }));
    const line = new Line(new Content(text, {font}));
    line.render(document.body);
    const nodeTop = line.getElementStrict().getBoundingClientRect().top;
    const spans = line.getContentRootElement()!.children;

    runs.forEach((index, offset) => {
      const span = spans[index] as HTMLElement;
      const visible = span.querySelector<HTMLElement>('.itulau-zwsp') ?? span;
      const caret = line.getCaretBounds(offset, nodeTop);
      expect(caret.height).toBeGreaterThan(0);
      expect(caret.height).toBe(visible.offsetHeight);
      expect(caret.top).toBeCloseTo(visible.getBoundingClientRect().top - nodeTop);
    });
    line.dispose();
  });

  it('takes the caret height and top from the raised text inside a styled run', () => {
    const line = new Line(new Content('ab23', {
      font: [{variation: 'Liberation Sans:n4', size: 16, offsets: [{start: 0, end: 4}]}],
      superscript: [{offsets: [{start: 2, end: 4}]}],
    }));
    line.render(document.body);
    const nodeTop = line.getElementStrict().getBoundingClientRect().top;
    const raised = line.getContentRootElement()!.lastElementChild!.firstElementChild as HTMLElement;
    const caret = line.getCaretBounds(3, nodeTop);

    expect(caret.top).toBeCloseTo(raised.getBoundingClientRect().top - nodeTop);
    expect(caret.height).toBe(raised.offsetHeight);
    line.dispose();
  });
});

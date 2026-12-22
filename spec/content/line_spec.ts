// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/content/line.ts: rendering, selection, width and
 * alignment of a line.
 */
import {Content} from '../../src/content/content.ts';
import {getSize} from '../../src/utils/style.ts';
import {Line} from '../../src/content/line.ts';
import {SelectionOverlay} from '../../src/selection/selection_overlay.ts';
import {TextAlign} from '../../src/typedefs.ts';
import {isElementShown} from '../../src/utils/style.ts';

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
    let selectionOverlayElement =
        document.querySelector('.' + SelectionOverlay.CSS_CLASS);
    let selectionOverlaySize = getSize(selectionOverlayElement);
    const wholeLineSelectionWidth = selectionOverlaySize.width;

    expect(selectionOverlayElement).toEqual(expect.any(Element));
    expect(wholeLineSelectionWidth > 0).toBeTruthy();

    line.select(0, 6);
    selectionOverlayElement =
        document.querySelector('.' + SelectionOverlay.CSS_CLASS);
    selectionOverlaySize = getSize(selectionOverlayElement);

    expect(selectionOverlayElement).toEqual(expect.any(Element));
    expect(selectionOverlaySize.width).toBeLessThan(wholeLineSelectionWidth);

    line.unselect();

    selectionOverlayElement =
        document.querySelector('.' + SelectionOverlay.CSS_CLASS);
    expect(selectionOverlayElement).toEqual(expect.any(Element));
    expect(isElementShown(selectionOverlayElement)).toBeFalsy();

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

    content.setTextAlign(TextAlign.CENTER);
    line.setContent(content);
    line.select(0, 6);
    const xCenter = getSelectionOverlayBounds().x;

    content.setTextAlign(TextAlign.RIGHT);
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

  it('should determine whether the entire line is selected', () => {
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
    expect(line.isEntireSelected()).toBeTruthy();

    line.select(0, 6);
    expect(line.isEntireSelected()).toBeFalsy();

    line.dispose();
  });

  it('should return selection range', () => {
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

    expect(line.getSelectionRange()).toBeNull();

    line.select(0, 6);
    expect(line.getSelectionRange()!.startOffset).toEqual(0);
    expect(line.getSelectionRange()!.endOffset).toEqual(6);

    line.unselect();
    expect(line.getSelectionRange()).toBeNull();

    line.dispose();
  });

  it('should remove selection', () => {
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

    line.select(0, 8);

    line.removeSelection();

    expect(line.getContent().getText()).toEqual(
        '𝌆iPsum DOLOR 𝌆sit amet. \t');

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

  it('should return X for offset based on text alignment', () => {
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
    const xLeft = line.getXForOffset(0);

    content.setTextAlign(TextAlign.CENTER);
    line.setContent(content);
    const xCenter = line.getXForOffset(0);

    content.setTextAlign(TextAlign.RIGHT);
    line.setContent(content);
    const xRight = line.getXForOffset(0);

    expect(xLeft).toEqual(0);
    expect(xCenter).toBeGreaterThan(xLeft);
    expect(xRight).toBeGreaterThan(xCenter);

    line.dispose();
  });
});

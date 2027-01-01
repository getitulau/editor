// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/selection/selection.ts on a rendered document:
 * selecting with the mouse and the keyboard, the caret, the text styles of the
 * selection, its plain text, HTML and model, and keeping the caret in view on
 * long documents and wide pages.
 */
import {TextStyle} from '../../src/style/text/text_style.ts';
import {TEXT_STYLE_CONFIGURATION_TEMPLATE, waitFor} from '../helpers.ts';
import {createElement, getElementByClass} from '../../src/utils/dom.ts';
import {getBounds, getSize, setStyle} from '../../src/utils/style.ts';
import {clone, unsafeClone} from '../../src/utils/object.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {platform} from '../../src/utils/user_agent.ts';
import {Caret} from '../../src/caret.ts';
import {Content} from '../../src/content/content.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {FontDetails} from '../../src/fonts/font_details.ts';
import {ListItem} from '../../src/content/list_item.ts';
import {List} from '../../src/content/list.ts';
import {Paragraph} from '../../src/content/paragraph.ts';
import {Range} from '../../src/range/range.ts';
import {RuntimeTextStylesConfigurationEventType} from '../../src/text/runtime_text_styles_configuration_event_type.ts';
import {SelectionEventType} from '../../src/selection/selection_event_type.ts';
import {SelectionScroll} from '../../src/selection/selection_scroll.ts';
import {SelectionOverlay} from '../../src/selection/selection_overlay.ts';
import {InsertTextCommand} from '../../src/command/insert_text_command.ts';
import {DirectionCommand, JustifyCommand} from '../../src/command/paragraph_style_command.ts';
import {RemoveCommand} from '../../src/command/remove_command.ts';
import {ReturnCommand} from '../../src/command/return_command.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {KeyCodes} from '../../src/events/key_codes.ts';
import {listenOnce} from '../../src/events/events.ts';
import {fireKeySequence, fireMouseDownEvent, fireMouseMoveEvent, fireMouseUpEvent} from '../test_events.ts';
import {MouseButton} from '../../src/events/browser_event.ts';
import {flowDocument, sansText} from '../fixtures/editing.ts';
import {ParagraphDirection, TextAlign} from '../../src/typedefs.ts';
import type {Selection} from '../../src/selection/selection.ts';
import type {BranchNodeModel, DocumentModel, ParagraphModel} from '../../src/typedefs.ts';

describe('Selection', () => {
  const testText = '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.';
  const testTextStyles = {
    backgroundColor: [{
      color: '#C1B098',
      offsets: [{start: 0, end: 10}]
    }],
    font: [{
      'variation': 'liberation sans:n4',
      'size': '14',
      offsets: [{start: 0, end: 30}]
    }]
  };

  let fakeEditorContainer: Element;

  let keyHandler: KeyHandler;

  let doc: Document;

  let docElement: Element;

  let selection: Selection;

  let caret: Element;

  let documentDefaultStylesheets = {
    'width': '600px',
    'height': '800px'
  };

  /** Simulate a selection before the first range is set. */
  function setRangeToNull() {
    selection['range'] = null;
  }

  /**
   * Creates content from the test text and a copy of its styles.
   */
  function getTestContent() {
    return new Content(testText, unsafeClone(testTextStyles));
  }

  beforeEach(() => {
    const text = 'Lorem0𐐀Lorem0𝌆ipsum0dolor0𝌆sit0amet.0𐐀Lorem0𝌆ipsum0elit.0'
        + 'Duis0sem0ƒ∂𐐀Lorem0𝌆ipsum0µ≤0ååßß0∂∂ƒƒ©©˙˙∆?∆.˚ibus0mi.0Nulla0ut0'
        + '𐐀Lorem00𝌆i0psum0dolor𝌆sitamet.00Lorem0ipsum0dolor0orci0posuere,0ti'
        + 'ncidunt0dolor0in,0rutrum0sapien. Maecenas augue mi, auctor 𐐀Lorem '
        + '𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae varius nisl. Duis\t'
        + 'feugiat quis nisl ac tristique. Nunc a luctus lectus. 𐐀Loremd𝌆ipsum'
        + 'ddolord𝌆sitdamet.g𐐀Lorem_𝌆ipsumtor.rDonecgtellusgaugue,aeleifendgne'
        + 'csdiambeget,zporttitorxauctorafelis.sPhasellusdsitgametspurusgegetg'
        + 'metusaegestasfmolestie.gAliquamavitaeaturpishultricies,aconguegorci'
        + 'aat,sconvallisaante.Lorem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆i'
        + 'psum elit. Duis sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus mi. '
        + 'Nulla ut 𐐀Lorem \t𝌆i psum dolor𝌆sitamet. \tLorem ipsum dolor '
        + 'orci posuere, tincidunt dolor in, rutrum sapien. Maecenas augue '
        + 'mi, auctor 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae '
        + 'varius nisl. Duis\tfeugiat quis nisl ac tristique. Nunc a luctus '
        + 'lectus. 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumtor. Donec '
        + 'tellus augue, eleifend nec diam eget, porttitor auctor felis. '
        + 'Phasellus sit amet purus eget metus egestas molestie. Aliquam '
        + 'vitae turpis ultricies, congue orci at, convallis ante.';
    const styles = {
      backgroundColor: [
        {
          color: '#F4CCCC',
          offsets: [
            {start: 28, end: 56},
            {start: 632, end: 660}
          ]
        }
      ],
      strikethrough: [
        {
          offsets: [
            {start: 610, end: 615},
            {start: 6, end: 11},
            {start: 40, end: 75},
            {start: 644, end: 679}
          ]
        }
      ],
      font: [
        {
          variation: 'liberation sans:n4',
          size: '10',
          offsets: [
            {start: 0, end: 150},
            {start: 604, end: 754}
          ]
        },
        {
          variation: 'roboto:n7',
          size: '12',
          offsets: [
            {start: 150, end: 250},
            {start: 754, end: 854},
            {start: 1207, end: 1208},
          ]
        },
        {
          variation: 'liberation serif:i7',
          size: '14',
          offsets: [
            {start: 250, end: 604},
            {start: 854, end: 1207}
          ]
        }
      ]
    };

    const defaultStyles = {
      backgroundColor: {color: 'transparent'},
      font: {variation: 'liberation sans:n9', size: '11'},
      strikethrough: {}
    };
    const content = new Content(text, styles);
    const emptyText = new Content('', {}, null, defaultStyles);
    const paragraph = new Paragraph(content);
    const emptyParagraph = new Paragraph(emptyText);
    const list = new List([
      new ListItem(getTestContent()),
      new ListItem(getTestContent()),
      new List([
        new ListItem(getTestContent()),
        new ListItem(getTestContent()),
        new ListItem(getTestContent()),
        new ListItem(getTestContent()),
      ]),
      new ListItem(getTestContent()),
      new ListItem(getTestContent()),
    ]);
    const contentModels: DocumentModel['content'] = [];

    for (let i = 0; i < 10; i++) {
      contentModels.push(paragraph.toModel() as ParagraphModel);
    }

    contentModels.push(emptyParagraph.toModel() as ParagraphModel);
    contentModels.push(paragraph.toModel() as ParagraphModel);
    contentModels.push(list.toModel());
    contentModels.push(paragraph.toModel() as ParagraphModel);
    keyHandler = new KeyHandler(document);
    doc = new Document(keyHandler, flowDocument(contentModels));

    fakeEditorContainer = createElement('div');
    fakeEditorContainer.id = EditorRenderer.EDITOR_CONTENT_ID;
    fakeEditorContainer.className = EditorRenderer.CSS_CLASS;
    setStyle(fakeEditorContainer, documentDefaultStylesheets);
    document.body.appendChild(fakeEditorContainer);
    doc.render(fakeEditorContainer);

    selection = doc.getSelection();
    docElement = doc.getElementStrict();
    caret = getElementByClass(Caret.CSS_CLASS)!;
  });

  afterEach(() => {
    document.body.removeChild(fakeEditorContainer);
    dispose(doc);
  });

  describe('test selection initialization', () => {
    it('should render caret to the document', () => {
      expect(caret).not.toBeNull();
    });

    it.each([
      RuntimeTextStylesConfigurationEventType.FONT_CONFIGURATION_CHANGE,
      RuntimeTextStylesConfigurationEventType.SELECTION_CHANGE,
    ])('listens for %s only while the caret is in the document', (type) => {
      const component = selection.getCaret();
      const styles = doc.getRuntimeTextStylesConfiguration();
      const listeners = () => (styles['listeners'][type] ?? []).filter((key) => key.scope === component);

      expect(listeners()).toHaveLength(1);
      component.exitDocument();
      expect.soft(listeners()).toHaveLength(0);
      component.enterDocument();
      expect(listeners()).toHaveLength(1);
      dispose(doc);
      expect(listeners()).toHaveLength(0);
    });
  });

  describe('test .setAndUpdateSelection', () => {
    it('expands a backward selection to whole graphemes without reversing it', () => {
      const paragraph = new Paragraph(new Content('x🇺🇦і\u0308y', {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 6}]}],
      }));
      doc.insertNodeAt(paragraph, 0);
      selection.setAndUpdateSelection(new Range(
          paragraph.getRangeOffsetForOffset(4)!, paragraph.getRangeOffsetForOffset(2)!));
      expect(selection.toPlainText()).toBe('🇺🇦і\u0308');
      expect(selection.getRangeOffsetsInfo()!.isReversed).toBe(true);
    });

    it('should update caret position', () => {
      let firstNode = doc.getNodeAt(0)!;
      let rangeOffset = firstNode.getRangeOffsetForOffset(0)!;
      selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));
      let initialCaretBounds = getBounds(caret);
      let range = selection.getSelectionRange()!;
      let startRange = range.getStartRangeOffset();
      let endRange = range.getEndRangeOffset();

      expect(range.isCollapsed()).toBeTruthy();
      expect(startRange.getNodeOffsetInfo().getLineIndex()).toEqual(0);
      expect(endRange.getNodeOffsetInfo().getLineIndex()).toEqual(0);
      expect(startRange.getNodeOffsetInfo().getNodeOffset()).toEqual(0);

      let secondNode = doc.getNodeAt(1)!;
      rangeOffset = secondNode.getRangeOffsetForOffset(500)!;
      selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));
      range = selection.getSelectionRange()!;
      startRange = range.getStartRangeOffset();
      endRange = range.getEndRangeOffset();

      expect(range.isCollapsed()).toBeTruthy();
      expect(startRange.getNodeOffsetInfo().getLineIndex()).not.toEqual(0);
      expect(endRange.getNodeOffsetInfo().getLineIndex()).not.toEqual(0);
      expect(startRange.getNode()).toEqual(secondNode);

      let newCaretBounds = getBounds(caret);
      // The caret has moved.
      expect(newCaretBounds).not.toEqual(initialCaretBounds);
    });

    it('should select content of several nodes. Reverse selection', () => {
      let secondNode = doc.getNodeAt(1)!;
      let fifthNode = doc.getNodeAt(4)!;
      let startOffset = fifthNode.getRangeOffsetForOffset(65)!;
      let endOffset = secondNode.getRangeOffsetForOffset(100)!;
      selection.setAndUpdateSelection(new Range(startOffset, endOffset));

      expect(selection.getSelectionRange()!.isCollapsed()).toBeFalsy();

      let startSelectionRange = fifthNode.getSelectionRange()!;
      expect(startSelectionRange.getStartOffset().getNodeOffset()).toEqual(0);
      expect(startSelectionRange.getEndOffset().getNodeOffset()).toEqual(65);

      let fourthNode = doc.getNodeAt(3)!;
      let midSelectionRange = fourthNode.getSelectionRange()!;
      expect(midSelectionRange.getStartOffset().getNodeOffset()).toEqual(0);
      expect(midSelectionRange.getEndOffset().getNodeOffset()).toEqual(
          fourthNode.getLength());

      let endSelectionRange = secondNode.getSelectionRange()!;
      expect(endSelectionRange.getStartOffset().getNodeOffset()).toEqual(100);
      expect(endSelectionRange.getEndOffset().getNodeOffset()).toEqual(
          secondNode.getLength());
    });

    it('should select whole node. Reverse selection', () => {
      let secondNode = doc.getNodeAt(1)!;
      let startRangeOffset = secondNode.getRangeOffsetForOffset(secondNode.getLength())!;
      let endRangeOffset = secondNode.getRangeOffsetForOffset(0)!;

      selection.setAndUpdateSelection(
          new Range(startRangeOffset, endRangeOffset));

      expect(secondNode.isSelectedEntirely()).toBeTruthy();
    });

    it('should add extra selection to the end of the start node which is end of node', () => {
      const secondNode = doc.getNodeAt(1)!;
      const fifthNode = doc.getNodeAt(4)!;
      const startOffset = secondNode.getRangeOffsetForOffset(1208)!;
      const endOffset = fifthNode.getRangeOffsetForOffset(100)!;
      const secondNodeLastLine = secondNode.getChildAt(secondNode.getChildCount() - 1)!;
      selection.setAndUpdateSelection(new Range(startOffset, endOffset));

      const overlayElement = secondNodeLastLine.getElement()!.querySelector('.' + SelectionOverlay.CSS_CLASS);
      const overlaySize = getSize(overlayElement);

      expect(secondNode.getSelectionRange()!.getStartOffset().getNodeOffset()).toEqual(1208);
      expect(secondNode.getSelectionRange()!.getEndOffset().getNodeOffset()).toEqual(1208);
      expect(secondNode.getSelectedContent()!.getText()).toEqual('');
      expect(overlaySize.width).toEqual(10);
    });
  });

  describe('test .setSelectionRange', () => {
    it('should scroll document down', () => new Promise<void>((done) => {
      const firstNode = doc.getNodeAt(0)!;
      const rangeOffset = firstNode.getRangeOffsetForOffset(0)!;

      // Continue once the selection has changed.
      listenOnce(
          selection,
          SelectionEventType.SELECTION_CHANGED,
          () => {
            expect(fakeEditorContainer.scrollTop).toEqual(0);

            const fifthNode = doc.getNodeAt(4)!;
            const newRangeOffset = fifthNode.getRangeOffsetForOffset(550)!;

            // Continue once the selection has changed.
            listenOnce(
                selection,
                SelectionEventType.SELECTION_CHANGED,
                () => {
                  setTimeout(() => {
                    expect(fakeEditorContainer.scrollTop).toBeGreaterThan(0);
                    done();
                  }, 1000);
                });
            selection.setAndUpdateSelection(
                new Range(newRangeOffset, newRangeOffset), true);
          });
      selection.setAndUpdateSelection(
          new Range(rangeOffset, rangeOffset), true);
    }), 10000);

    it('should scroll document up', () => {
      const fifthNode = doc.getNodeAt(4)!;
      const farOffset = fifthNode.getRangeOffsetForOffset(500)!;
      selection.setAndUpdateSelection(new Range(farOffset, farOffset), true);
      const scrolledTop = fakeEditorContainer.scrollTop;

      const firstNode = doc.getNodeAt(0)!;
      const newRangeOffset = firstNode.getRangeOffsetForOffset(0)!;
      selection.setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);

      // The view stops a line above the caret.
      const caret = newRangeOffset.getViewportBounds();
      const view = fakeEditorContainer.getBoundingClientRect();
      expect(scrolledTop).toBeGreaterThan(0);
      expect(fakeEditorContainer.scrollTop).toBeLessThan(scrolledTop);
      expect(caret.top - view.top).toBeCloseTo(Math.min(caret.height, view.height / 4), 0);
    });

    it('should leave the view while the caret stays a line inside it', () => {
      const firstNode = doc.getNodeAt(0)!;
      const start = firstNode.getRangeOffsetForOffset(0)!;
      selection.setAndUpdateSelection(new Range(start, start), true);
      const scrollTop = fakeEditorContainer.scrollTop;
      const view = fakeEditorContainer.getBoundingClientRect();
      // The farthest offset of the first node whose line ends two lines above the bottom of the view.
      let inside = start;
      for (let offset = 0; offset <= firstNode.getLength(); offset += 10) {
        const rangeOffset = firstNode.getRangeOffsetForOffset(offset)!;
        const bounds = rangeOffset.getViewportBounds();
        if (bounds.top + bounds.height * 3 > view.top + view.height) {
          break;
        }
        inside = rangeOffset;
      }

      selection.setAndUpdateSelection(new Range(inside, inside), true);

      expect(inside).not.toBe(start);
      expect(fakeEditorContainer.scrollTop).toBe(scrollTop);
    });
  });

  describe('test .setSelectionRange in a scroll container lower in the page', () => {
    it('should scroll up to a caret above the top of the scroll container', () => {
      // No resize event: the page can move the container without one.
      setStyle(fakeEditorContainer, {'marginTop': '300px'});
      const containerTop = fakeEditorContainer.getBoundingClientRect().top;
      const firstNode = doc.getNodeAt(0)!;
      const caretTop = firstNode.getRangeOffsetForOffset(0)!.getViewportBounds().top;

      // The caret goes 100px above the top of the container, out of view, but more than 100px down the page.
      fakeEditorContainer.scrollTop = caretTop - containerTop + 100;
      const scrollTop = fakeEditorContainer.scrollTop;
      const rangeOffset = firstNode.getRangeOffsetForOffset(0)!;
      expect(rangeOffset.getViewportBounds().top).toBeLessThan(containerTop);
      expect(rangeOffset.getViewportBounds().top).toBeGreaterThan(100);

      selection.setSelectionRange(new Range(rangeOffset, rangeOffset), true);

      expect(fakeEditorContainer.scrollTop).toBeLessThan(scrollTop - 100);
      expect(rangeOffset.getViewportBounds().top).toBeGreaterThanOrEqual(containerTop);
    });
  });

  describe('test .handleMouseDown & .handleMouseUp', () => {
    it('finds the same offset at the visible caret after the host page scrolls on both axes', () => {
      const offset = doc.getNodeAt(0)!.getRangeOffsetForOffset(100)!;
      selection.setAndUpdateSelection(new Range(offset, offset));
      setStyle(fakeEditorContainer, {marginLeft: '100vw', marginTop: '100vh'});

      try {
        window.scrollTo(window.innerWidth, window.innerHeight);
        expect(window.scrollX).toBeGreaterThan(0);
        expect(window.scrollY).toBeGreaterThan(0);

        const {left, top, height} = caret.getBoundingClientRect();
        const hit = selection.getRangeOffsetFromPoint(left, top + height / 2)!;
        expect(hit.equalTo(offset)).toBe(true);
        const bounds = offset.getViewportBounds();
        expect(bounds.left).toBeCloseTo(left, 1);
        expect(bounds.top).toBeCloseTo(top, 1);
      } finally {
        window.scrollTo(0, 0);
      }
    });

    it('should change caret position by mouse click', () => {
      let firstNode = doc.getNodeAt(0)!;
      let rangeOffset = firstNode.getRangeOffsetForOffset(0)!;
      selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));
      let initialCaretBounds = getBounds(caret);
      let range = selection.getSelectionRange()!;
      let startRange = range.getStartRangeOffset();
      let endRange = range.getEndRangeOffset();

      expect(range.isCollapsed()).toBeTruthy();
      expect(startRange.getNodeOffsetInfo().getLineIndex()).toEqual(0);
      expect(endRange.getNodeOffsetInfo().getLineIndex()).toEqual(0);
      expect(startRange.getNodeOffsetInfo().getNodeOffset()).toEqual(0);

      let mouseButton = MouseButton.LEFT;
      let mouseX = initialCaretBounds.left + 50;
      let mouseY = initialCaretBounds.top + 30;
      const coordinate = {x: mouseX, y: mouseY};
      const eventsProperties = {detail: 1};

      fireMouseDownEvent(
          docElement, mouseButton, coordinate, eventsProperties);

      let newCaretBounds = getBounds(caret);
      range = selection.getSelectionRange()!;
      let newStartRange = range.getStartRangeOffset();
      let newEndRange = range.getEndRangeOffset();

      expect(initialCaretBounds.left).not.toEqual(newCaretBounds.left);
      expect(initialCaretBounds.top).not.toEqual(newCaretBounds.top);
      expect(range.isCollapsed()).toBeTruthy();
      expect(startRange.getNodeOffsetInfo().getNodeOffset()).not.toEqual(
          newStartRange.getNodeOffsetInfo().getNodeOffset());
      expect(startRange.getNodeOffsetInfo().getNodeOffset()).not.toEqual(
          newEndRange.getNodeOffsetInfo().getNodeOffset());
    });

    it('should handle mouse up/down event', () => {
      const actionButton = MouseButton.LEFT;
      const eventsProperties = {detail: 1};

      fireMouseDownEvent(docElement, actionButton, null, eventsProperties);
      expect(selection['pressEvent']).toBeTruthy();

      fireMouseUpEvent(docElement, actionButton);
      expect(selection['pressEvent']).toBeFalsy();
    });
  });

  describe('test .handleMouseMove', () => {
    it('should select part of the document by mouse', () => new Promise<void>((done) => {
      setTimeout(() => {
        const firstNode = doc.getNodeAt(0)!;
        const rangeOffset = firstNode.getRangeOffsetForOffset(0)!;

        // Continue once the selection has changed.
        listenOnce(
            selection,
            SelectionEventType.SELECTION_CHANGED,
            () => {
              setTimeout(() => {
                const initialCaretBounds = getBounds(caret);

                const mouseButton = MouseButton.LEFT;
                const mouseX = initialCaretBounds.left + 50;
                const mouseY = initialCaretBounds.top + 50;
                const coordinate = {x: mouseX, y: mouseY};
                const eventsProperties = {detail: 1};

                fireMouseDownEvent(docElement,
                    mouseButton, coordinate, eventsProperties);

                setTimeout(() => {
                  const mouseDownCaretBounds = getBounds(caret);
                  const clientX = mouseDownCaretBounds.left + 500;
                  const clientY = mouseDownCaretBounds.top + 500;
                  const coordinate = {x: clientX, y: clientY};

                  fireMouseMoveEvent(
                      docElement, coordinate);

                  setTimeout(() => {
                    fireMouseUpEvent(
                        docElement, mouseButton);

                    const range = selection.getSelectionRange()!;
                    const startRangeOffset = range.getStartRangeOffset();
                    const endRangeOffset = range.getEndRangeOffset();
                    expect(range.isCollapsed()).toBe(false);
                    expect(startRangeOffset.getNode()).not.toEqual(
                        endRangeOffset.getNode());
                    done();
                  }, 3000);
                }, 3000);
              }, 3000);
            });
        setTimeout(() => {
          selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));
        }, 3000);
      }, 3000);
    }), 20000);
  });

  describe('test .handleKeyEvent', () => {
    describe('RIGHT key', () => {
      beforeEach(() => {
        const previous = {...platform};
        platform.isMac = false;
        platform.isWindows = false;
        return () => {
          Object.assign(platform, previous);
        };
      });

      it('should move caret right', () => {
        let firstNode = doc.getNodeAt(0)!;
        let rangeOffset = firstNode.getRangeOffsetForOffset(0)!;
        selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

        let initialCaretBounds = getBounds(caret);
        let initialRange = selection.getSelectionRange()!;
        let initialStartRange = initialRange.getStartRangeOffset();
        let initialEndRange = initialRange.getEndRangeOffset();

        expect(initialRange.isCollapsed()).toBeTruthy();
        expect(initialStartRange.getNodeOffsetInfo().getLineIndex()).toEqual(0);
        expect(initialEndRange.getNodeOffsetInfo().getLineIndex()).toEqual(0);
        expect(initialStartRange.getNodeOffsetInfo().getNodeOffset()).toEqual(0);

        fireKeySequence(docElement, KeyCodes.RIGHT);

        let newRange = selection.getSelectionRange()!;
        let newStartRange = newRange.getStartRangeOffset();
        let newEndRange = newRange.getEndRangeOffset();

        expect(newStartRange.getNodeOffsetInfo().getLineIndex()).toEqual(0);
        expect(newEndRange.getNodeOffsetInfo().getLineIndex()).toEqual(0);
        expect(newStartRange.getNodeOffsetInfo().getNodeOffset()).toEqual(
            initialStartRange.getNodeOffsetInfo().getNodeOffset() + 1);

        // The caret has moved.
        let newCaretBounds = getBounds(caret);
        expect(newCaretBounds).not.toEqual(initialCaretBounds);
      });

      it('should collapse selection to right', () => {
        let firstNode = doc.getNodeAt(0)!;
        let secondNode = doc.getNodeAt(1)!;
        let startRangeOffset = firstNode.getRangeOffsetForOffset(15)!;
        let endRangeOffset = secondNode.getRangeOffsetForOffset(105)!;
        selection.setAndUpdateSelection(
            new Range(startRangeOffset, endRangeOffset));

        let initialRange = selection.getSelectionRange()!;
        let initialEndRange = initialRange.getEndRangeOffset();

        expect(initialRange.isCollapsed()).toBeFalsy();

        fireKeySequence(docElement, KeyCodes.RIGHT);

        let newRange = selection.getSelectionRange()!;
        let newStartRange = newRange.getStartRangeOffset();
        let newEndRange = newRange.getEndRangeOffset();

        expect(newRange.isCollapsed()).toBeTruthy();
        expect(newStartRange.getNodeOffsetInfo().getNodeOffset()).toEqual(
            initialEndRange.getNodeOffsetInfo().getNodeOffset());
        expect(newEndRange.getNodeOffsetInfo().getNodeOffset()).toEqual(
            initialEndRange.getNodeOffsetInfo().getNodeOffset());
      });

      it('should move caret to the node below', () => {
        let firstNode = doc.getNodeAt(0)!;
        let rangeOffset = firstNode.getRangeOffsetForOffset(firstNode.getLength())!;
        selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

        let initialRange = selection.getSelectionRange()!;
        let initialStartRange = initialRange.getStartRangeOffset();
        let initialEndRange = initialRange.getEndRangeOffset();

        expect(initialRange.isCollapsed()).toBeTruthy();
        expect(initialStartRange.getNodeOffsetInfo().getLineIndex()).toEqual(
            rangeOffset.getNodeOffsetInfo().getLineIndex());
        expect(initialEndRange.getNodeOffsetInfo().getLineIndex()).toEqual(
            rangeOffset.getNodeOffsetInfo().getLineIndex());

        fireKeySequence(docElement, KeyCodes.RIGHT);

        let newRange = selection.getSelectionRange()!;
        let newStartRange = newRange.getStartRangeOffset();
        let newEndRange = newRange.getEndRangeOffset();

        expect(newRange.isCollapsed()).toBeTruthy();
        expect(newRange.getStartRangeOffset().getNode()).toEqual(
            doc.getNodeAt(1));
        expect(newStartRange.getNodeOffsetInfo().getLineIndex()).toEqual(0);
        expect(newEndRange.getNodeOffsetInfo().getLineIndex()).toEqual(0);
        expect(newStartRange.getNodeOffsetInfo().getNodeOffset()).toEqual(0);
      });

      it('moves to the end of the line on Mac when the break is inside a word', () => {
        const firstNode = doc.getNodeAt(0)!;
        const rangeOffset = firstNode.getRangeOffsetForOffset(20)!;
        const eventsProperties = {
          detail: 1,
          metaKey: true
        };

        selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

        platform.isMac = true;

        fireKeySequence(
            docElement, KeyCodes.RIGHT, eventsProperties);

        const newRange = selection.getSelectionRange()!;
        const startRange = newRange.getStartRangeOffset();
        const endRange = newRange.getEndRangeOffset();
        const startOffsetInfo = startRange.getNodeOffsetInfo();
        const endOffsetInfo = endRange.getNodeOffsetInfo();
        const firstLine = rangeOffset.getNodeOffsetInfo().getLine();
        const lineEndOffset = firstLine.getContent().getLength();

        expect(firstLine.getContent().getText()).not.toMatch(/\s$/);
        expect(startRange.equalTo(endRange)).toBe(true);
        expect(startOffsetInfo.getLine()).toBe(firstLine);
        expect(startOffsetInfo.getLineOffset()).toEqual(lineEndOffset);
        expect(endOffsetInfo.getLineOffset()).toEqual(lineEndOffset);
      });

      it('should move caret to word right', () => {
        const firstNode = doc.getNodeAt(0)!;
        const rangeOffset = firstNode.getRangeOffsetForOffset(1167)!;
        const eventsProperties = {
          detail: 1,
          ctrlKey: true
        };

        selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

        fireKeySequence(
            docElement, KeyCodes.RIGHT, eventsProperties);

        const newRange = selection.getSelectionRange()!;
        const startRange = newRange.getStartRangeOffset();
        const endRange = newRange.getEndRangeOffset();
        const startOffsetInfo = startRange.getNodeOffsetInfo();
        const endOffsetInfo = endRange.getNodeOffsetInfo();

        expect(startRange.equalTo(endRange));
        expect(startOffsetInfo.getNodeOffset()).toEqual(1175);
        expect(endOffsetInfo.getNodeOffset()).toEqual(1175);
      });

      it('should select word to right', () => {
        const firstNode = doc.getNodeAt(0)!;
        const rangeOffset = firstNode.getRangeOffsetForOffset(1168)!;
        const eventsProperties = {
          detail: 1,
          ctrlKey: true,
          shiftKey: true
        };

        selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

        fireKeySequence(
            docElement, KeyCodes.RIGHT, eventsProperties);

        const newRange = selection.getSelectionRange()!;
        const startRange = newRange.getStartRangeOffset();
        const endRange = newRange.getEndRangeOffset();
        const startOffsetInfo = startRange.getNodeOffsetInfo();
        const endOffsetInfo = endRange.getNodeOffsetInfo();

        expect(startOffsetInfo.getNodeOffset()).toEqual(1168);
        expect(endOffsetInfo.getNodeOffset()).toEqual(1175);
      });

      it('should select first offset in the node below', () => {
        const firstNode = doc.getNodeAt(0)!;
        const rangeOffset = firstNode.getRangeOffsetForOffset(firstNode.getLength())!;
        const eventsProperties = {
          detail: 1,
          ctrlKey: true,
          shiftKey: true
        };

        selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

        fireKeySequence(
            docElement, KeyCodes.RIGHT, eventsProperties);

        const newRange = selection.getSelectionRange()!;
        const startRange = newRange.getStartRangeOffset();
        const endRange = newRange.getEndRangeOffset();
        const startOffsetInfo = startRange.getNodeOffsetInfo();
        const endOffsetInfo = endRange.getNodeOffsetInfo();

        expect(startRange.getNode()).toEqual(doc.getNodeAt(0));
        expect(endRange.getNode()).toEqual(doc.getNodeAt(1));
        expect(startOffsetInfo.getNodeOffset()).toEqual(1208);
        expect(endOffsetInfo.getNodeOffset()).toEqual(0);
      });

      it('extends to the start of the next paragraph with Ctrl+Shift+Right on Windows', () => {
        platform.isWindows = true;
        const paragraph = doc.getNodeAt(0)!;
        const start = paragraph.getRangeOffsetForOffset(paragraph.getLength() - 1)!;
        selection.setAndUpdateSelection(new Range(start, start));
        const keys = {ctrlKey: true, shiftKey: true};

        fireKeySequence(docElement, KeyCodes.RIGHT, keys);
        expect(selection.toPlainText()).toBe('.');
        fireKeySequence(docElement, KeyCodes.RIGHT, keys);
        expect(selection.toPlainText()).toBe('.\n');
      });

      it('extends by word from the last full stop through the first word of the next paragraph', () => {
        const firstNode = doc.getNodeAt(0)!;
        const rangeOffset = firstNode.getRangeOffsetForOffset(1207)!;
        const eventsProperties = {
          detail: 1,
          ctrlKey: true,
          shiftKey: true
        };

        selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

        fireKeySequence(
            docElement, KeyCodes.RIGHT, eventsProperties);
        fireKeySequence(
            docElement, KeyCodes.RIGHT, eventsProperties);

        const newRange = selection.getSelectionRange()!;
        const startRange = newRange.getStartRangeOffset();
        const endRange = newRange.getEndRangeOffset();
        const startOffsetInfo = startRange.getNodeOffsetInfo();

        expect(startRange.getNode()).toEqual(doc.getNodeAt(0));
        expect(endRange.getNode()).toEqual(doc.getNodeAt(1));
        expect(startOffsetInfo.getNodeOffset()).toEqual(1207);
        // The symbol 𝌆 separates the first word from the next.
        expect(selection.toPlainText()).toBe('.\nLorem0𐐀Lorem0');
      });
    });

    describe('LEFT key', () => {
      it('should move caret left', () => {
        let firstNode = doc.getNodeAt(0)!;
        let rangeOffset = firstNode.getRangeOffsetForOffset(50)!;
        selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));
        let initialCaretBounds = getBounds(caret);
        let initialRange = selection.getSelectionRange()!;
        let initialStartRange = initialRange.getStartRangeOffset();

        expect(initialRange.isCollapsed()).toBeTruthy();
        expect(initialStartRange.getNodeOffsetInfo().getNodeOffset()).toEqual(50);

        fireKeySequence(docElement, KeyCodes.LEFT);

        let newRange = selection.getSelectionRange()!;
        let newStartRange = newRange.getStartRangeOffset();

        expect(newRange.isCollapsed()).toBeTruthy();
        expect(newStartRange.getNodeOffsetInfo().getNodeOffset()).toEqual(49);

        // The caret has moved.
        let newCaretBounds = getBounds(caret);
        expect(newCaretBounds).not.toEqual(initialCaretBounds);
      });

      it('should collapse selection to left', () => {
        let firstNode = doc.getNodeAt(0)!;
        let secondNode = doc.getNodeAt(1)!;
        let startRangeOffset = firstNode.getRangeOffsetForOffset(15)!;
        let endRangeOffset = secondNode.getRangeOffsetForOffset(105)!;
        selection.setAndUpdateSelection(
            new Range(startRangeOffset, endRangeOffset));

        let initialRange = selection.getSelectionRange()!;
        let initialStartRange = initialRange.getStartRangeOffset();

        expect(initialRange.isCollapsed()).toBeFalsy();

        fireKeySequence(docElement, KeyCodes.LEFT);

        let newRange = selection.getSelectionRange()!;
        let newStartRange = newRange.getStartRangeOffset();
        let newEndRange = newRange.getEndRangeOffset();

        expect(newRange.isCollapsed()).toBeTruthy();
        expect(newStartRange.getNode()).toEqual(firstNode);
        expect(newStartRange.getNodeOffsetInfo().getNodeOffset()).toEqual(
            initialStartRange.getNodeOffsetInfo().getNodeOffset());
        expect(newEndRange.getNodeOffsetInfo().getNodeOffset()).toEqual(
            initialStartRange.getNodeOffsetInfo().getNodeOffset());
      });

      it('should move caret to the node above', () => {
        let secondNode = doc.getNodeAt(1)!;
        let rangeOffset = secondNode.getRangeOffsetForOffset(0)!;
        selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

        let initialCaretBounds = getBounds(caret);
        let initialRange = selection.getSelectionRange()!;
        let initialStartRange = initialRange.getStartRangeOffset();
        let initialEndRange = initialRange.getEndRangeOffset();

        expect(initialRange.isCollapsed()).toBeTruthy();
        expect(initialStartRange.getNode()).toEqual(secondNode);
        expect(initialEndRange.getNodeOffsetInfo().getLineIndex()).toEqual(0);
        expect(initialStartRange.getNodeOffsetInfo().getNodeOffset()).toEqual(0);

        fireKeySequence(docElement, KeyCodes.LEFT);

        let newRange = selection.getSelectionRange()!;
        let newStartRange = newRange.getStartRangeOffset();
        let newEndRange = newRange.getEndRangeOffset();
        let firstNode = doc.getNodeAt(0)!;

        expect(newRange.isCollapsed()).toBeTruthy();
        expect(newStartRange.getNode()).toEqual(firstNode);
        expect(newEndRange.getNodeOffsetInfo().getNodeOffset()).toEqual(firstNode.getLength());

        // The caret has moved.
        let newCaretBounds = getBounds(caret);
        expect(newCaretBounds).not.toEqual(initialCaretBounds);
      });

      it('should move caret to word left', () => {
        const initialUserAgentMacValue = platform.isMac;
        const firstNode = doc.getNodeAt(0)!;
        const rangeOffset = firstNode.getRangeOffsetForOffset(1175)!;
        const eventsProperties = {
          detail: 1,
          ctrlKey: true
        };

        platform.isMac = false;

        selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

        fireKeySequence(
            docElement, KeyCodes.LEFT, eventsProperties);

        const newRange = selection.getSelectionRange()!;
        const startRange = newRange.getStartRangeOffset();
        const endRange = newRange.getEndRangeOffset();
        const startOffsetInfo = startRange.getNodeOffsetInfo();
        const endOffsetInfo = endRange.getNodeOffsetInfo();

        expect(startRange.equalTo(endRange));
        expect(startOffsetInfo.getNodeOffset()).toEqual(1166);
        expect(endOffsetInfo.getNodeOffset()).toEqual(1166);

        platform.isMac = initialUserAgentMacValue;
      });

      it('should select word to left', () => {
        const initialUserAgentMacValue = platform.isMac;
        const firstNode = doc.getNodeAt(0)!;
        const rangeOffset = firstNode.getRangeOffsetForOffset(1175)!;
        const eventsProperties = {
          detail: 1,
          ctrlKey: true,
          shiftKey: true
        };

        platform.isMac = false;

        selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

        fireKeySequence(
            docElement, KeyCodes.LEFT, eventsProperties);

        const newRange = selection.getSelectionRange()!;
        const startRange = newRange.getStartRangeOffset();
        const endRange = newRange.getEndRangeOffset();
        const startOffsetInfo = startRange.getNodeOffsetInfo();
        const endOffsetInfo = endRange.getNodeOffsetInfo();

        expect(startOffsetInfo.getNodeOffset()).toEqual(1175);
        expect(endOffsetInfo.getNodeOffset()).toEqual(1166);

        platform.isMac = initialUserAgentMacValue;
      });
    });

    describe('UP key', () => {
      it('keeps the caret in its column when the host page scrolls sideways between arrow presses', () => {
        const start = doc.getNodeAt(0)!.getRangeOffsetForOffset(100)!;
        selection.setAndUpdateSelection(new Range(start, start));
        setStyle(fakeEditorContainer, {marginLeft: '100vw'});

        try {
          window.scrollTo(window.innerWidth, 0);
          fireKeySequence(docElement, KeyCodes.DOWN);
          const before = window.scrollX;
          window.scrollBy(-80, 0);
          expect(window.scrollX).toBe(before - 80);
          fireKeySequence(docElement, KeyCodes.UP);

          expect(selection.getSelectionRange()!.getEndRangeOffset().equalTo(start)).toBe(true);
        } finally {
          window.scrollTo(0, 0);
        }
      });

      it('should move caret up inside leaf node', () => {
        let secondNode = doc.getNodeAt(1)!;
        let initialRangeOffset = secondNode.getRangeOffsetForOffset(500)!;
        selection.setAndUpdateSelection(
            new Range(initialRangeOffset, initialRangeOffset));

        fireKeySequence(docElement, KeyCodes.UP);

        let newRange = selection.getSelectionRange()!;
        let newStartRange = newRange.getStartRangeOffset();
        expect(newRange.isCollapsed()).toBeTruthy();
        expect(newStartRange.getNodeOffsetInfo().getLineIndex()).toEqual(
            initialRangeOffset.getNodeOffsetInfo().getLineIndex() - 1);
      });

      it('should select content with SHIFT key pressed inside leaf node', () => {
        const secondNode = doc.getNodeAt(1)!;
        const initialRangeOffset = secondNode.getRangeOffsetForOffset(500)!;
        const startLineIndex = initialRangeOffset.getNodeOffsetInfo().getLineIndex();
        selection.setAndUpdateSelection(new Range(initialRangeOffset, initialRangeOffset));

        fireKeySequence(docElement, KeyCodes.UP, {shiftKey: true});
        let newRange = selection.getSelectionRange()!;

        expect(newRange.isCollapsed()).toBe(false);
        expect(newRange.getStartRangeOffset().getNodeOffsetInfo().getLineIndex()).toEqual(startLineIndex);
        expect(newRange.getEndRangeOffset().getNodeOffsetInfo().getLineIndex()).toEqual(startLineIndex - 1);
      });

      it('should select content with SHIFT in two nodes', () => {
        let secondNode = doc.getNodeAt(1)!;
        let initialRangeOffset = secondNode.getRangeOffsetForOffset(50)!;
        selection.setAndUpdateSelection(new Range(initialRangeOffset, initialRangeOffset));

        fireKeySequence(docElement, KeyCodes.UP, {shiftKey: true});
        let newRange = selection.getSelectionRange()!;

        expect(newRange.isCollapsed()).toBe(false);
        expect(newRange.getStartRangeOffset().getNodeOffsetInfo().getRootNode()).toEqual(doc.getNodeAt(1));
        expect(newRange.getEndRangeOffset().getNodeOffsetInfo().getRootNode()).toEqual(doc.getNodeAt(0));
        expect(newRange.getStartRangeOffset().getNodeOffsetInfo().getLineIndex()).toEqual(0);
        expect(newRange.getEndRangeOffset().getNodeOffsetInfo().getLineIndex()).toEqual(
            doc.getNodeAt(0)!.getChildCount() - 1
        );
      });

      it('should select content up till beginning of the current node - LeafNode', () => {
        let secondNode = doc.getNodeAt(1)!;
        let initialRangeOffset = secondNode.getRangeOffsetForOffset(500)!;
        selection.setAndUpdateSelection(new Range(initialRangeOffset, initialRangeOffset));

        fireKeySequence(docElement, KeyCodes.UP, {shiftKey: true, altKey: true, ctrlKey: true});
        let newRange = selection.getSelectionRange()!;

        expect(newRange.isCollapsed()).toBe(false);
        expect(newRange.getStartRangeOffset().getNodeOffsetInfo().getRootNode()).toEqual(doc.getNodeAt(1));
        expect(newRange.getEndRangeOffset().getNodeOffsetInfo().getRootNode()).toEqual(doc.getNodeAt(1));
        expect(newRange.getStartRangeOffset().getNodeOffsetInfo().getRootNodeOffset()).toEqual(500);
        expect(newRange.getEndRangeOffset().getNodeOffsetInfo().getRootNodeOffset()).toEqual(0);
      });

      it('should select content up till beginning of the current node - BranchNode #1', () => {
        let list = doc.getNodeAt(12)!;
        let initialRangeOffset = list.getRangeOffsetForOffset(90)!;
        selection.setAndUpdateSelection(new Range(initialRangeOffset, initialRangeOffset));

        fireKeySequence(docElement, KeyCodes.UP, {shiftKey: true, altKey: true, ctrlKey: true});
        let newRange = selection.getSelectionRange()!;

        expect(newRange.isCollapsed()).toBe(false);
        expect(newRange.getStartRangeOffset().getNodeOffsetInfo().getRootNode()).toEqual(doc.getNodeAt(12));
        expect(newRange.getEndRangeOffset().getNodeOffsetInfo().getRootNode()).toEqual(doc.getNodeAt(12));
        expect(newRange.getStartRangeOffset().getNodeOffsetInfo().getRootNodeOffset()).toEqual(90);
        expect(newRange.getEndRangeOffset().getNodeOffsetInfo().getRootNodeOffset()).toEqual(62);
      });

      it('should select content up till beginning of the current node - BranchNode #2', () => {
        let list = doc.getNodeAt(12)!;
        let initialRangeOffset = list.getRangeOffsetForOffset(62)!;
        selection.setAndUpdateSelection(new Range(initialRangeOffset, initialRangeOffset));

        fireKeySequence(docElement, KeyCodes.UP, {shiftKey: true, altKey: true});
        let newRange = selection.getSelectionRange()!;

        expect(newRange.isCollapsed()).toBe(false);
        expect(newRange.getStartRangeOffset().getNodeOffsetInfo().getRootNode()).toEqual(doc.getNodeAt(12));
        expect(newRange.getEndRangeOffset().getNodeOffsetInfo().getRootNode()).toEqual(doc.getNodeAt(12));
        expect(newRange.getStartRangeOffset().getNodeOffsetInfo().getRootNodeOffset()).toEqual(62);
        expect(newRange.getEndRangeOffset().getNodeOffsetInfo().getRootNodeOffset()).toEqual(31);
      });

      it('should move caret to the leaf node above', () => {
        let secondNode = doc.getNodeAt(1)!;
        let rangeOffset = secondNode.getRangeOffsetForOffset(0)!;
        selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

        let initialCaretBounds = getBounds(caret);
        let initialRange = selection.getSelectionRange()!;
        let initialStartRange = initialRange.getStartRangeOffset();
        let initialEndRange = initialRange.getEndRangeOffset();

        expect(initialRange.isCollapsed()).toBeTruthy();
        expect(initialStartRange.getNode()).toEqual(secondNode);
        expect(initialEndRange.getNodeOffsetInfo().getLineIndex()).toEqual(0);
        expect(initialStartRange.getNodeOffsetInfo().getNodeOffset()).toEqual(0);

        fireKeySequence(docElement, KeyCodes.UP);

        let newRange = selection.getSelectionRange()!;
        let newStartRange = newRange.getStartRangeOffset();
        let firstNode = doc.getNodeAt(0);

        expect(newRange.isCollapsed()).toBeTruthy();
        expect(newStartRange.getNode()).toEqual(firstNode);

        // The caret has moved.
        let newCaretBounds = getBounds(caret);
        expect(newCaretBounds).not.toEqual(initialCaretBounds);
      });

      it('should collapse reversed selection and move caret up', () => {
        let firstNode = doc.getNodeAt(0)!;
        let secondNode = doc.getNodeAt(1)!;
        let startRangeOffset = secondNode.getRangeOffsetForOffset(105)!;
        let endRangeOffset = firstNode.getRangeOffsetForOffset(450)!;
        selection.setAndUpdateSelection(
            new Range(startRangeOffset, endRangeOffset));

        fireKeySequence(docElement, KeyCodes.UP);

        let newRange = selection.getSelectionRange()!;
        let newStartRange = newRange.getStartRangeOffset();
        let newEndRange = newRange.getEndRangeOffset();

        expect(newRange.isCollapsed()).toBeTruthy();
        expect(newStartRange.getNodeOffsetInfo().getLineIndex()).toEqual(
            endRangeOffset.getNodeOffsetInfo().getLineIndex() - 1);
        expect(newEndRange.getNodeOffsetInfo().getLineIndex()).toEqual(
            endRangeOffset.getNodeOffsetInfo().getLineIndex() - 1);
      });
    });

    describe('DOWN key', () => {
      it('should move caret down inside leaf node', () => {
        let secondNode = doc.getNodeAt(1)!;
        let initialRangeOffset = secondNode.getRangeOffsetForOffset(500)!;

        selection.setAndUpdateSelection(new Range(initialRangeOffset, initialRangeOffset));
        fireKeySequence(docElement, KeyCodes.DOWN);

        let newRange = selection.getSelectionRange()!;
        let newStartRange = newRange.getStartRangeOffset();

        expect(newRange.isCollapsed()).toBeTruthy();
        expect(newStartRange.getNodeOffsetInfo().getLineIndex()).toEqual(
            initialRangeOffset.getNodeOffsetInfo().getLineIndex() + 1);
      });

      it('should move caret to the node below', () => {
        let secondNode = doc.getNodeAt(1)!;
        let rangeOffset = secondNode.getRangeOffsetForOffset(secondNode.getLength())!;
        selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));
        let initialCaretBounds = getBounds(caret);

        fireKeySequence(docElement, KeyCodes.DOWN);

        let newRange = selection.getSelectionRange()!;
        let newStartRange = newRange.getStartRangeOffset();
        let thirdNode = doc.getNodeAt(2);

        expect(newRange.isCollapsed()).toBeTruthy();
        expect(newStartRange.getNode()).toEqual(thirdNode);
        expect(newStartRange.getNodeOffsetInfo().getLineIndex()).toEqual(0);

        // The caret has moved.
        let newCaretBounds = getBounds(caret);
        expect(newCaretBounds).not.toEqual(initialCaretBounds);
      });

      it('should collapse reversed selection and move caret down', () => {
        let firstNode = doc.getNodeAt(0)!;
        let secondNode = doc.getNodeAt(1)!;
        let startRangeOffset = secondNode.getRangeOffsetForOffset(105)!;
        let endRangeOffset = firstNode.getRangeOffsetForOffset(450)!;
        selection.setAndUpdateSelection(
            new Range(startRangeOffset, endRangeOffset));

        fireKeySequence(docElement, KeyCodes.DOWN);

        let newRange = selection.getSelectionRange()!;
        let newStartRange = newRange.getStartRangeOffset();
        let newEndRange = newRange.getEndRangeOffset();

        expect(newRange.isCollapsed()).toBeTruthy();
        expect(newStartRange.getNodeOffsetInfo().getLineIndex()).toEqual(
            startRangeOffset.getNodeOffsetInfo().getLineIndex() + 1);
        expect(newEndRange.getNodeOffsetInfo().getLineIndex()).toEqual(
            startRangeOffset.getNodeOffsetInfo().getLineIndex() + 1);
      });
    });

    describe('HOME key', () => {
      it('should move caret to the beginning of the line (multiline selection)',
          () => {
            let firstNode = doc.getNodeAt(0)!;
            let secondNode = doc.getNodeAt(1)!;
            let startRangeOffset = firstNode.getRangeOffsetForOffset(250)!;
            let endRangeOffset = secondNode.getRangeOffsetForOffset(450)!;
            selection.setAndUpdateSelection(
                new Range(startRangeOffset, endRangeOffset));

            let currentRange = selection.getSelectionRange()!;
            let currStartRange = currentRange.getStartRangeOffset();
            let currLineOffset = currStartRange.getNodeOffsetInfo().getLineOffset();

            expect(currLineOffset).toBeGreaterThan(0);

            fireKeySequence(docElement, KeyCodes.HOME);

            let newRange = selection.getSelectionRange()!;
            let newLineOffset =
                newRange.getStartRangeOffset().getNodeOffsetInfo().getLineOffset();

            expect(newRange.isCollapsed()).toBeTruthy();
            expect(newLineOffset).toEqual(0);
          });

      it('should move caret to the beginning of the line (collapsed selection)',
          () => {
            let node = doc.getNodeAt(1)!;
            let startRangeOffset = node.getRangeOffsetForOffset(250)!;
            selection.setAndUpdateSelection(
                new Range(startRangeOffset, startRangeOffset));

            let currentRange = selection.getSelectionRange()!;
            let currStartRange = currentRange.getStartRangeOffset();
            let currLineOffset =
                currStartRange.getNodeOffsetInfo().getLineOffset();

            expect(currLineOffset).toBeGreaterThan(0);

            fireKeySequence(docElement, KeyCodes.HOME);

            let newRange = selection.getSelectionRange()!;
            let newLineOffset =
                newRange.getStartRangeOffset().getNodeOffsetInfo().getLineOffset();

            expect(newRange.isCollapsed()).toBeTruthy();
            expect(newLineOffset).toEqual(0);
          });
    });

    describe('END key', () => {
      it('should move caret to the end of the line', () => {
        let node = doc.getNodeAt(1)!;
        let startRangeOffset = node.getRangeOffsetForOffset(250)!;
        selection.setAndUpdateSelection(
            new Range(startRangeOffset, startRangeOffset));

        let currentRange = selection.getSelectionRange()!;
        let currEndRange = currentRange.getEndRangeOffset();
        let currEndRangeInfo = currEndRange.getNodeOffsetInfo();
        let currLineOffset = currEndRangeInfo.getLineOffset();
        let currLineLength =
            currEndRangeInfo.getLine().getContent().getLength();

        expect(currLineOffset).toBeLessThan(currLineLength - 1);

        fireKeySequence(docElement, KeyCodes.END);

        let newRange = selection.getSelectionRange()!;
        let newLineOffset =
            newRange.getEndRangeOffset().getNodeOffsetInfo().getLineOffset();

        expect(newRange.isCollapsed()).toBeTruthy();
        expect(newLineOffset).toEqual(currLineLength - 1);
      });
    });
  });

  describe('test .getTextStyles', () => {
    it('should return text style for collapsed selection', () => {
      let node = doc.getNodeAt(0)!;
      let nodeOffset = node.getRangeOffsetForOffset(30)!;
      let range = new Range(nodeOffset, nodeOffset);
      let expectedFirstResult = {
        'styles': {
          ...TEXT_STYLE_CONFIGURATION_TEMPLATE,
          backgroundColor: {color: '#F4CCCC'},
          font: {
            variation: 'liberation sans:n4',
            size: '10'
          },
        },
        'fontDetails': new FontDetails('liberation sans', '10', 'normal', '400')
      };
      selection.setAndUpdateSelection(range);
      expect(selection.getTextStyles()).toEqual(expectedFirstResult);

      let secondNode = doc.getNodeAt(1)!;
      let secondNodeOffset = secondNode.getRangeOffsetForOffset(612)!;
      let secondRange = new Range(secondNodeOffset, secondNodeOffset);
      let expectedSecondResult = {
        'styles': {
          ...TEXT_STYLE_CONFIGURATION_TEMPLATE,
          strikethrough: {},
          font: {
            variation: 'liberation sans:n4',
            size: '10'
          },
        },
        'fontDetails': new FontDetails('liberation sans', '10', 'normal', '400')
      };
      selection.setAndUpdateSelection(secondRange);
      expect(selection.getTextStyles()).toEqual(expectedSecondResult);
    });

    it('should return null for all styles', () => {
      let node = doc.getNodeAt(0)!;
      let startRangeOffset = node.getRangeOffsetForOffset(1205)!;
      let endRangeOffset = node.getRangeOffsetForOffset(10)!;
      let range = new Range(startRangeOffset, endRangeOffset);
      let expectedResult = {
        'styles': {
          ...TEXT_STYLE_CONFIGURATION_TEMPLATE,
        },
        'fontDetails': new FontDetails(null, null, null, null)
      };
      selection.setAndUpdateSelection(range);

      expect(selection.getTextStyles()).toEqual(expectedResult);
    });

    it('should return only common text styles', () => {
      let node = doc.getNodeAt(0)!;
      let startRangeOffset = node.getRangeOffsetForOffset(610)!;
      let endRangeOffset = node.getRangeOffsetForOffset(620)!;
      let range = new Range(startRangeOffset, endRangeOffset);
      let expectedResult = {
        'styles': {
          ...TEXT_STYLE_CONFIGURATION_TEMPLATE,
          'backgroundColor': null,
          'font': {
            'variation': 'liberation sans:n4',
            'size': '10'
          },
        },
        'fontDetails': new FontDetails('liberation sans', '10', 'normal', '400')
      };
      selection.setAndUpdateSelection(range);

      expect(selection.getTextStyles()).toEqual(expectedResult);
    });

    it('preserves adjacent font ranges when selecting a whole paragraph', () => {
      const paragraph = new Paragraph(new Content('AB', {
        font: [
          {variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 1}]},
          {variation: 'Liberation Sans:n7', size: 12, offsets: [{start: 1, end: 2}]},
        ],
      }));
      doc.insertNodeAt(paragraph, 1);
      const before = unsafeClone(paragraph.getContent().getTextStyles());
      selection.setAndUpdateSelection(new Range(
          paragraph.getRangeOffsetForOffset(0)!, paragraph.getRangeOffsetForOffset(2)!));

      expect(selection.getTextStyles().styles.font).toBeNull();
      expect(paragraph.getContent().getTextStyles()).toEqual(before);
    });

    it('reads the common font details of a supplied range without moving the caret', () => {
      const paragraph = new Paragraph(new Content('ABC', {
        font: [
          {variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 1}, {start: 2, end: 3}]},
          {variation: 'Liberation Sans:n7', size: '12', offsets: [{start: 1, end: 2}]},
        ],
        underline: [{offsets: [{start: 0, end: 1}, {start: 2, end: 3}]}],
      }));
      doc.insertNodeAt(paragraph, 1);
      const caret = paragraph.getRangeOffsetForOffset(1)!;
      selection.setAndUpdateSelection(new Range(caret, caret));
      const active = selection.getSelectionRange();

      const range = new Range(paragraph.getRangeOffsetForOffset(3)!, paragraph.getRangeOffsetForOffset(0)!);
      const {styles, fontDetails} = selection.getTextStyles(range);
      expect(styles.font).toBeNull();
      expect(styles.underline).toBeNull();
      expect(fontDetails).toEqual(new FontDetails('Liberation Sans', 12, 'normal', null));
      expect(selection.getSelectionRange()).toBe(active);
      expect(selection.getTextStyles().styles.underline).toEqual({});
    });

    it('reads only the next paragraph when the selection starts at the end of a paragraph', () => {
      const first = doc.getNodeAt(0)!;
      const start = first.getRangeOffsetForOffset(first.getLength())!;
      const end = doc.getNodeAt(1)!.getRangeOffsetForOffset(3)!;
      selection.setAndUpdateSelection(new Range(start, end));

      const {styles, fontDetails} = selection.getTextStyles();
      expect(styles.font).toEqual({variation: 'liberation sans:n4', size: '10'});
      expect(fontDetails).toEqual(new FontDetails('liberation sans', 10, 'normal', '400'));
    });

    it('reads the font set on a backward selection up to the end of the preceding paragraph', () => {
      const first = doc.getNodeAt(0)!;
      const start = doc.getNodeAt(1)!.getRangeOffsetForOffset(3)!;
      const end = first.getRangeOffsetForOffset(first.getLength())!;
      selection.setAndUpdateSelection(new Range(start, end));
      const configuration = doc.getRuntimeTextStylesConfiguration();
      configuration.setFontStyleConfiguration(new FontDetails(null, null, 'italic'));

      const {styles, fontDetails} = selection.getTextStyles();
      expect(configuration.getTextStyleConfiguration(TextStyle.FONT))
          .toEqual({variation: 'liberation sans:i4', size: '10'});
      expect(styles.font).toEqual(configuration.getTextStyleConfiguration(TextStyle.FONT));
      expect(fontDetails).toEqual(configuration.getFontStyleConfiguration());
    });

    it('reads the styles of the preceding character when only the paragraph break is selected', () => {
      let startNode = doc.getNodeAt(0)!;
      let endNode = doc.getNodeAt(1)!;
      let startRangeOffset = startNode.getRangeOffsetForOffset(1208)!;
      let endRangeOffset = endNode.getRangeOffsetForOffset(0)!;
      let range = new Range(startRangeOffset, endRangeOffset);
      let expectedResult = {
        'styles': {
          ...TEXT_STYLE_CONFIGURATION_TEMPLATE,
          'font': {'variation': 'roboto:n7', 'size': '12'},
        },
        'fontDetails': new FontDetails('roboto', '12', 'normal', '700')
      };
      selection.setAndUpdateSelection(range);

      expect(selection.getTextStyles()).toEqual(expectedResult);
    });

    it('reads the default font of a whole empty paragraph between two breaks', () => {
      const first = doc.getNodeAt(9)!;
      const start = first.getRangeOffsetForOffset(first.getLength())!;
      const end = doc.getNodeAt(11)!.getRangeOffsetForOffset(0)!;
      selection.setAndUpdateSelection(new Range(start, end));

      expect(selection.getTextStyles().styles.font).toEqual({variation: 'liberation sans:n9', size: '11'});
    });

    it('reads the default font of a whole empty list item between two breaks', () => {
      const empty = new Content('', {}, null, {font: {variation: 'liberation sans:n4', size: 10}});
      const list = new List([new ListItem(empty), new ListItem(getTestContent())]);
      doc.insertNodeAt(list, 1);
      const first = doc.getNodeAt(0)!;
      const end = first.getRangeOffsetForOffset(first.getLength())!;
      // Offset 1 starts the second item. The entire empty item lies between the breaks.
      selection.setAndUpdateSelection(new Range(list.getRangeOffsetForOffset(1)!, end));

      expect(selection.getTextStyles().styles.font).toEqual({variation: 'liberation sans:n4', size: 10});
    });

    it('uses the preceding character for just the break between two list items with text', () => {
      const first = new Content('A', {
        font: [{variation: 'roboto:n7', size: 12, offsets: [{start: 0, end: 1}]}],
      });
      const list = new List([new ListItem(first), new ListItem(getTestContent())]);
      doc.insertNodeAt(list, 1);
      selection.setAndUpdateSelection(new Range(list.getRangeOffsetForOffset(1)!, list.getRangeOffsetForOffset(2)!));

      expect(selection.getTextStyles().styles.font).toEqual({variation: 'roboto:n7', size: 12});
    });

    it('should return default styles for empty content (collapsed)', () => {
      let node = doc.getNodeAt(10)!;
      let nodeOffset = node.getRangeOffsetForOffset(0)!;
      let range = new Range(nodeOffset, nodeOffset);
      let expectedResult = {
        'styles': {
          ...TEXT_STYLE_CONFIGURATION_TEMPLATE,
          'backgroundColor': {'color': 'transparent'},
          'font': {'variation': 'liberation sans:n9', 'size': '11'},
          'strikethrough': {},
        },
        'fontDetails': new FontDetails('liberation sans', '11', 'normal', '900')
      };
      selection.setAndUpdateSelection(range);

      expect(selection.getTextStyles()).toEqual(expectedResult);
    });

    it('should skip default styles for bottommost empty content', () => {
      let startNode = doc.getNodeAt(9)!;
      let endNode = doc.getNodeAt(10)!;
      let startRangeOffset = startNode.getRangeOffsetForOffset(1207)!;
      let endRangeOffset = endNode.getRangeOffsetForOffset(0)!;
      let range = new Range(startRangeOffset, endRangeOffset);
      let expectedResult = {
        'styles': {
          ...TEXT_STYLE_CONFIGURATION_TEMPLATE,
          'font': {'variation': 'roboto:n7', 'size': '12'},
        },
        'fontDetails': new FontDetails('roboto', '12', 'normal', '700')
      };
      selection.setAndUpdateSelection(range);

      expect(selection.getTextStyles()).toEqual(expectedResult);
    });

    it('should skip default styles for empty content', () => {
      let startNode = doc.getNodeAt(9)!;
      let endNode = doc.getNodeAt(11)!;
      let startRangeOffset = startNode.getRangeOffsetForOffset(1207)!;
      let endRangeOffset = endNode.getRangeOffsetForOffset(10)!;
      let range = new Range(startRangeOffset, endRangeOffset);
      let expectedResult = {
        'styles': {
          ...TEXT_STYLE_CONFIGURATION_TEMPLATE,
        },
        'fontDetails': new FontDetails(null, null, 'normal', null)
      };
      selection.setAndUpdateSelection(range);

      expect(selection.getTextStyles()).toEqual(expectedResult);
    });

    it('should return default empty result', () => {
      setRangeToNull();
      let expectedResult = {
        'styles': {},
        'fontDetails': new FontDetails()
      };

      expect(selection.getTextStyles()).toEqual(expectedResult);
    });
  });

  describe('test .updateContentStyle', () => {
    it('should update font style in several leaf nodes', () => {
      const firstNode = doc.getNodeAt(0)!;
      const secondNode = doc.getNodeAt(1)!;
      const thirdNode = doc.getNodeAt(2)!;
      const fourthNode = doc.getNodeAt(3)!;
      const startRangeOffset = firstNode.getRangeOffsetForOffset(100)!;
      const endRangeOffset = fourthNode.getRangeOffsetForOffset(500)!;
      const fontStyleToSet = {
        'variation': 'DejaVu Sans:n4',
        'size': '10'
      };
      const firstNodeExpectedStyles = {
        'backgroundColor': [
          {
            'color': '#F4CCCC',
            'offsets': [
              {
                'start': 28,
                'end': 56
              },
              {
                'start': 632,
                'end': 660
              }
            ]
          }
        ],
        'strikethrough': [
          {
            'offsets': [
              {
                'start': 610,
                'end': 615
              },
              {
                'start': 6,
                'end': 11
              },
              {
                'start': 40,
                'end': 75
              },
              {
                'start': 644,
                'end': 679
              }
            ]
          }
        ],
        'font': [
          {
            'variation': 'liberation sans:n4',
            'size': '10',
            'offsets': [
              {
                'start': 0,
                'end': 100
              }
            ]
          },
          {
            'variation': 'DejaVu Sans:n4',
            'size': '10',
            'offsets': [
              {
                'start': 100,
                'end': 1208
              }
            ]
          }
        ]
      };
      const fourthNodeExpectedStyles = {
        'backgroundColor': [
          {
            'color': '#F4CCCC',
            'offsets': [
              {
                'start': 28,
                'end': 56
              },
              {
                'start': 632,
                'end': 660
              }
            ]
          }
        ],
        'strikethrough': [
          {
            'offsets': [
              {
                'start': 610,
                'end': 615
              },
              {
                'start': 6,
                'end': 11
              },
              {
                'start': 40,
                'end': 75
              },
              {
                'start': 644,
                'end': 679
              }
            ]
          }
        ],
        'font': [
          {
            'variation': 'liberation sans:n4',
            'size': '10',
            'offsets': [
              {
                'start': 604,
                'end': 754
              }
            ]
          },
          {
            'variation': 'roboto:n7',
            'size': '12',
            'offsets': [
              {
                'start': 754,
                'end': 854
              },
              {
                'start': 1207,
                'end': 1208
              }
            ]
          },
          {
            'variation': 'liberation serif:i7',
            'size': '14',
            'offsets': [
              {
                'start': 500,
                'end': 604
              },
              {
                'start': 854,
                'end': 1207
              }
            ]
          },
          {
            'variation': 'DejaVu Sans:n4',
            'size': '10',
            'offsets': [
              {
                'start': 0,
                'end': 500
              }
            ]
          }
        ]
      };
      const secondThirdNodesExpectedStyles = {
        'backgroundColor': [
          {
            'color': '#F4CCCC',
            'offsets': [
              {
                'start': 28,
                'end': 56
              },
              {
                'start': 632,
                'end': 660
              }
            ]
          }
        ],
        'strikethrough': [
          {
            'offsets': [
              {
                'start': 610,
                'end': 615
              },
              {
                'start': 6,
                'end': 11
              },
              {
                'start': 40,
                'end': 75
              },
              {
                'start': 644,
                'end': 679
              }
            ]
          }
        ],
        'font': [
          {
            'variation': 'DejaVu Sans:n4',
            'size': '10',
            'offsets': [
              {
                'start': 0,
                'end': 1208
              }
            ]
          }
        ]
      };

      selection.setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));
      selection.updateContentStyle(TextStyle.FONT, fontStyleToSet);

      expect(firstNode.getContent().getTextStyles()).toEqual(firstNodeExpectedStyles);
      expect(secondNode.getContent().getTextStyles()).toEqual(secondThirdNodesExpectedStyles);
      expect(thirdNode.getContent().getTextStyles()).toEqual(secondThirdNodesExpectedStyles);
      expect(fourthNode.getContent().getTextStyles()).toEqual(fourthNodeExpectedStyles);
    });

    it('should update font style in several leaf nodes. Reverse selection',
        () => {
          let firstNode = doc.getNodeAt(0)!;
          let secondNode = doc.getNodeAt(1)!;
          let thirdNode = doc.getNodeAt(2)!;
          let fourthNode = doc.getNodeAt(3)!;
          let startRangeOffset = fourthNode.getRangeOffsetForOffset(500)!;
          let endRangeOffset = firstNode.getRangeOffsetForOffset(100)!;
          let fontStyleToSet = {
            'variation': 'DejaVu Sans:n4',
            'size': '10'
          };
          let firstNodeExpectedStyles = {
            'backgroundColor': [
              {
                'color': '#F4CCCC',
                'offsets': [
                  {
                    'start': 28,
                    'end': 56
                  },
                  {
                    'start': 632,
                    'end': 660
                  }
                ]
              }
            ],
            'strikethrough': [
              {
                'offsets': [
                  {
                    'start': 610,
                    'end': 615
                  },
                  {
                    'start': 6,
                    'end': 11
                  },
                  {
                    'start': 40,
                    'end': 75
                  },
                  {
                    'start': 644,
                    'end': 679
                  }
                ]
              }
            ],
            'font': [
              {
                'variation': 'liberation sans:n4',
                'size': '10',
                'offsets': [
                  {
                    'start': 0,
                    'end': 100
                  }
                ]
              },
              {
                'variation': 'DejaVu Sans:n4',
                'size': '10',
                'offsets': [
                  {
                    'start': 100,
                    'end': 1208
                  }
                ]
              }
            ]
          };
          let fourthNodeExpectedStyles = {
            'backgroundColor': [
              {
                'color': '#F4CCCC',
                'offsets': [
                  {
                    'start': 28,
                    'end': 56
                  },
                  {
                    'start': 632,
                    'end': 660
                  }
                ]
              }
            ],
            'strikethrough': [
              {
                'offsets': [
                  {
                    'start': 610,
                    'end': 615
                  },
                  {
                    'start': 6,
                    'end': 11
                  },
                  {
                    'start': 40,
                    'end': 75
                  },
                  {
                    'start': 644,
                    'end': 679
                  }
                ]
              }
            ],
            'font': [
              {
                'variation': 'liberation sans:n4',
                'size': '10',
                'offsets': [
                  {
                    'start': 604,
                    'end': 754
                  }
                ]
              },
              {
                'variation': 'roboto:n7',
                'size': '12',
                'offsets': [
                  {
                    'start': 754,
                    'end': 854
                  },
                  {
                    'start': 1207,
                    'end': 1208
                  }
                ]
              },
              {
                'variation': 'liberation serif:i7',
                'size': '14',
                'offsets': [
                  {
                    'start': 500,
                    'end': 604
                  },
                  {
                    'start': 854,
                    'end': 1207
                  }
                ]
              },
              {
                'variation': 'DejaVu Sans:n4',
                'size': '10',
                'offsets': [
                  {
                    'start': 0,
                    'end': 500
                  }
                ]
              }
            ]
          };
          let secondThirdNodesExpectedStyles = {
            'backgroundColor': [
              {
                'color': '#F4CCCC',
                'offsets': [
                  {
                    'start': 28,
                    'end': 56
                  },
                  {
                    'start': 632,
                    'end': 660
                  }
                ]
              }
            ],
            'strikethrough': [
              {
                'offsets': [
                  {
                    'start': 610,
                    'end': 615
                  },
                  {
                    'start': 6,
                    'end': 11
                  },
                  {
                    'start': 40,
                    'end': 75
                  },
                  {
                    'start': 644,
                    'end': 679
                  }
                ]
              }
            ],
            'font': [
              {
                'variation': 'DejaVu Sans:n4',
                'size': '10',
                'offsets': [
                  {
                    'start': 0,
                    'end': 1208
                  }
                ]
              }
            ]
          };

          selection.setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));
          selection.updateContentStyle(TextStyle.FONT, fontStyleToSet);

          expect(firstNode.getContent().getTextStyles()).toEqual(firstNodeExpectedStyles);
          expect(secondNode.getContent().getTextStyles()).toEqual(secondThirdNodesExpectedStyles);
          expect(thirdNode.getContent().getTextStyles()).toEqual(secondThirdNodesExpectedStyles);
          expect(fourthNode.getContent().getTextStyles()).toEqual(fourthNodeExpectedStyles);
        });

    it('should update font style inside leaf node. Reverse selection', () => {
      let node = doc.getNodeAt(0)!;
      let startRangeOffset = node.getRangeOffsetForOffset(500)!;
      let endRangeOffset = node.getRangeOffsetForOffset(100)!;
      let fontStyleToSet = {
        'variation': 'DejaVu Sans:n4',
        'size': '10'
      };
      let expectedStyles = {
        'backgroundColor': [
          {
            'color': '#F4CCCC',
            'offsets': [
              {
                'start': 28,
                'end': 56
              },
              {
                'start': 632,
                'end': 660
              }
            ]
          }
        ],
        'strikethrough': [
          {
            'offsets': [
              {
                'start': 610,
                'end': 615
              },
              {
                'start': 6,
                'end': 11
              },
              {
                'start': 40,
                'end': 75
              },
              {
                'start': 644,
                'end': 679
              }
            ]
          }
        ],
        'font': [
          {
            'variation': 'liberation sans:n4',
            'size': '10',
            'offsets': [
              {
                'start': 0,
                'end': 100
              },
              {
                'start': 604,
                'end': 754
              }
            ]
          },
          {
            'variation': 'roboto:n7',
            'size': '12',
            'offsets': [
              {
                'start': 754,
                'end': 854
              },
              {
                'start': 1207,
                'end': 1208
              }
            ]
          },
          {
            'variation': 'liberation serif:i7',
            'size': '14',
            'offsets': [
              {
                'start': 500,
                'end': 604
              },
              {
                'start': 854,
                'end': 1207
              }
            ]
          },
          {
            'variation': 'DejaVu Sans:n4',
            'size': '10',
            'offsets': [
              {
                'start': 100,
                'end': 500
              }
            ]
          }
        ]
      };

      selection.setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));
      selection.updateContentStyle(TextStyle.FONT, fontStyleToSet);

      expect(expectedStyles).toEqual(node.getContent().getTextStyles());
    });

    it('should update font style in several leaf nodes using preprocessor function', () => {
      const firstNode = doc.getNodeAt(0)!;
      const secondNode = doc.getNodeAt(1)!;
      const thirdNode = doc.getNodeAt(2)!;
      const fourthNode = doc.getNodeAt(3)!;
      const startRangeOffset = firstNode.getRangeOffsetForOffset(100)!;
      const endRangeOffset = fourthNode.getRangeOffsetForOffset(500)!;
      let firstNodeExpectedStyles = {
        'backgroundColor': [
          {
            'color': '#F4CCCC',
            'offsets': [
              {
                'start': 28,
                'end': 56
              },
              {
                'start': 632,
                'end': 660
              }
            ]
          }
        ],
        'strikethrough': [
          {
            'offsets': [
              {
                'start': 610,
                'end': 615
              },
              {
                'start': 6,
                'end': 11
              },
              {
                'start': 40,
                'end': 75
              },
              {
                'start': 644,
                'end': 679
              }
            ]
          }
        ],
        'font': [
          {
            'variation': 'liberation sans:n4',
            'size': '10',
            'offsets': [
              {
                'start': 0,
                'end': 100
              }
            ]
          },
          {
            'variation': 'liberation sans:n4',
            'size': 15,
            'offsets': [
              {
                'start': 100,
                'end': 150
              },
              {
                'start': 604,
                'end': 754
              }
            ]
          },
          {
            'variation': 'roboto:n7',
            'size': 18,
            'offsets': [
              {
                'start': 754,
                'end': 854
              },
              {
                'start': 150,
                'end': 250
              },
              {
                'start': 1207,
                'end': 1208
              }
            ]
          },
          {
            'variation': 'liberation serif:i7',
            'size': 21,
            'offsets': [
              {
                'start': 250,
                'end': 604
              },
              {
                'start': 854,
                'end': 1207
              }
            ]
          }
        ]
      };
      let fourthNodeExpectedStyles = {
        'backgroundColor': [
          {
            'color': '#F4CCCC',
            'offsets': [
              {
                'start': 28,
                'end': 56
              },
              {
                'start': 632,
                'end': 660
              }
            ]
          }
        ],
        'strikethrough': [
          {
            'offsets': [
              {
                'start': 610,
                'end': 615
              },
              {
                'start': 6,
                'end': 11
              },
              {
                'start': 40,
                'end': 75
              },
              {
                'start': 644,
                'end': 679
              }
            ]
          }
        ],
        'font': [
          {
            'variation': 'liberation sans:n4',
            'size': '10',
            'offsets': [
              {
                'start': 604,
                'end': 754
              }
            ]
          },
          {
            'variation': 'roboto:n7',
            'size': '12',
            'offsets': [
              {
                'start': 754,
                'end': 854
              },
              {
                'start': 1207,
                'end': 1208
              }
            ]
          },
          {
            'variation': 'liberation serif:i7',
            'size': '14',
            'offsets': [
              {
                'start': 500,
                'end': 604
              },
              {
                'start': 854,
                'end': 1207
              }
            ]
          },
          {
            'variation': 'liberation sans:n4',
            'size': 15,
            'offsets': [
              {
                'start': 0,
                'end': 150
              }
            ]
          },
          {
            'variation': 'roboto:n7',
            'size': 18,
            'offsets': [
              {
                'start': 150,
                'end': 250
              }
            ]
          },
          {
            'variation': 'liberation serif:i7',
            'size': 21,
            'offsets': [
              {
                'start': 250,
                'end': 500
              }
            ]
          }
        ]
      };
      let secondThirdNodesExpectedStyles = {
        'backgroundColor': [
          {
            'color': '#F4CCCC',
            'offsets': [
              {
                'start': 28,
                'end': 56
              },
              {
                'start': 632,
                'end': 660
              }
            ]
          }
        ],
        'strikethrough': [
          {
            'offsets': [
              {
                'start': 610,
                'end': 615
              },
              {
                'start': 6,
                'end': 11
              },
              {
                'start': 40,
                'end': 75
              },
              {
                'start': 644,
                'end': 679
              }
            ]
          }
        ],
        'font': [
          {
            'variation': 'liberation sans:n4',
            'size': 15,
            'offsets': [
              {
                'start': 0,
                'end': 150
              },
              {
                'start': 604,
                'end': 754
              }
            ]
          },
          {
            'variation': 'roboto:n7',
            'size': 18,
            'offsets': [
              {
                'start': 754,
                'end': 854
              },
              {
                'start': 150,
                'end': 250
              },
              {
                'start': 1207,
                'end': 1208
              }
            ]
          },
          {
            'variation': 'liberation serif:i7',
            'size': 21,
            'offsets': [
              {
                'start': 250,
                'end': 604
              },
              {
                'start': 854,
                'end': 1207
              }
            ]
          }
        ]
      };

      selection.setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));
      selection.updateContentStyle(TextStyle.FONT, {}, (
          configuration, currentInlineStyle) => {
        const newConfiguration = clone(currentInlineStyle as Record<string, string | number>);

        delete newConfiguration['offsets'];

        newConfiguration['size'] = parseInt(String(newConfiguration['size']), 10) * 1.5;
        return newConfiguration;
      });

      expect(firstNode.getContent().getTextStyles()).toEqual(firstNodeExpectedStyles);
      expect(secondNode.getContent().getTextStyles()).toEqual(secondThirdNodesExpectedStyles);
      expect(thirdNode.getContent().getTextStyles()).toEqual(secondThirdNodesExpectedStyles);
      expect(fourthNode.getContent().getTextStyles()).toEqual(fourthNodeExpectedStyles);
    });

    it('should update default styles for empty leaf node', () => {
      let secondNode = doc.getNodeAt(1)!;
      secondNode.removeAt(0);

      let firstNode = doc.getNodeAt(0)!;
      let fourthNode = doc.getNodeAt(3)!;
      let startRangeOffset = firstNode.getRangeOffsetForOffset(100)!;
      let endRangeOffset = fourthNode.getRangeOffsetForOffset(500)!;
      let secondNodeExpectedDefaultStyles = {
        font: {
          variation: 'liberation sans:n4',
          size: '15'
        }
      };

      selection.setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));
      selection.updateContentStyle(TextStyle.FONT, {},
          (configuration, currentInlineStyle) => {
            const newConfiguration = clone(currentInlineStyle as Record<string, string | number>);
            delete newConfiguration['offsets'];

            newConfiguration['size'] =
                String(parseInt(String(newConfiguration['size']), 10) * 1.5);

            return newConfiguration;
          });

      expect(secondNode.getContent().getTextStyles()).toEqual({});
      expect(secondNode.getContent().getDefaultStyles()).toEqual(secondNodeExpectedDefaultStyles);
    });

    it('should update font style inside branch node.', () => {
      const listNode = doc.getNodeAt(12)!;
      const startRangeOffset = listNode.getRangeOffsetForOffset(70)!;
      const endRangeOffset = listNode.getRangeOffsetForOffset(76)!;
      const fontStyleToSet = {
        'variation': 'liberation sans:n9',
        'size': '10'
      };
      const expectedStyles = {
        'backgroundColor': [{
          'color': '#C1B098',
          'offsets': [{'start': 180, 'end': 190}, {'start': 90, 'end': 100},
            {'start': 120, 'end': 130}, {'start': 0, 'end': 10}, {'start': 30, 'end': 40},
            {'start': 60, 'end': 70}, {'start': 150, 'end': 160}, {'start': 210, 'end': 220}]
        }],
        'font': [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{'start': 0, 'end': 68}, {'start': 74, 'end': 240}]
        }, {
          'variation': 'liberation sans:n9',
          'size': '10',
          'offsets': [{'start': 68, 'end': 74}]
        }]
      };

      selection.setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));
      selection.updateContentStyle(TextStyle.FONT, fontStyleToSet);

      expect(expectedStyles).toEqual(listNode.getContent().getTextStyles());
    });
  });

  describe('test .toPlainText', () => {
    it('should return plain text string of selected content', () => {
      const expectedResult =
          'g𐐀Lorem_𝌆ipsumtor.rDonecgtellusgaugue,aeleifendgnecsdiambeget,' +
          'zporttitorxauctorafelis.sPhasellusdsitgametspurusgegetgmetusaege' +
          'stasfmolestie.gAliquamavitaeaturpishultricies,aconguegorciaat,scon' +
          'vallisaante.Lorem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsum elit. ' +
          'Duis sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus mi. Nulla ut 𐐀Lorem ' +
          '\t𝌆i psum dolor𝌆sitamet. \tLorem ipsum dolor orci posuere, tincidunt dolor ' +
          'in, rutrum sapien. Maecenas augue mi, auctor 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. ' +
          '𐐀Lorem 𝌆ipsumm vitae varius nisl. Duis\tfeugiat quis nisl ac tristique. Nunc a ' +
          'luctus lectus. 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumtor. Donec tellus augue, ' +
          'eleifend nec diam eget, porttitor auctor felis. Phasellus sit amet purus eget ' +
          'metus egestas molestie. Aliquam vitae turpis ultricies, congue orci at, convallis ante.\n' +
          '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.\n' +
          '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.\n' +
          '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit ame';
      const list = doc.getNodeAt(12)!;
      const paragraph = doc.getNodeAt(11)!;
      const startRangeOffset = paragraph.getRangeOffsetForOffset(400)!;
      const endRangeOffset = list.getRangeOffsetForOffset(90)!;
      selection.setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      expect(selection.toPlainText()).toEqual(expectedResult);
    });
  });

  describe('test .toHtml', () => {
    for (const [direction, side] of [
      [ParagraphDirection.LTR, 'marginLeft'],
      [ParagraphDirection.RTL, 'marginRight'],
    ] as const) {
      it(`copies ${direction} paragraph and list indents as ${side}, counting nesting once`, () => {
        const paragraph = doc.nodeFromModel({
          nodeType: 'paragraph', content: {...sansText('text'), nodeStyles: {direction, indent: 50}},
        });
        const list = doc.nodeFromModel({nodeType: 'list', nodeStyles: {indent: 100}, childNodes: [
          {nodeType: 'list-item', content: {...sansText('one'), nodeStyles: {direction}}},
          {nodeType: 'list', nodeStyles: {indent: 100}, childNodes: [
            {nodeType: 'list-item', content: {...sansText('two'), nodeStyles: {direction}}},
          ]},
        ]});
        doc.insertNodeAt(paragraph, 0);
        doc.insertNodeAt(list, 1);
        selection.setAndUpdateSelection(new Range(
            paragraph.getRangeOffsetForOffset(0)!, list.getRangeOffsetForOffset(list.getLength())!));
        const copy = document.createElement('div');
        copy.innerHTML = selection.toHtml();
        const blocks = [...copy.querySelectorAll<HTMLElement>('p, ul')];
        expect(blocks.map(block => block.style[side])).toEqual(['50px', '100px', '50px']);
        expect(blocks.every(block => !block.style.marginInlineStart)).toBe(true);
      });
    }

    it('should return HTML string of selected content', () => {
      const expectedResult =
          `<p dir="ltr" style="text-align: left; width: auto; margin-left: 0px; ` +
              `margin-top: 0px; margin-bottom: 0px;">` +
            `<span class="itulau-line-content" style="justify-content: flex-start;">` +
              `<span style="font-family:'liberation serif';font-size:18.666666666666668px;` +
                  `font-weight:700;font-style:italic">g𐐀Lorem_𝌆ipsumtor.rDonecgtellusgaugue,aeleifendgnecsdiambeget,z` +
                  `porttitorxauctorafelis.sPhasellusdsitgametspurusgegetgmetusaegestasfmolestie.gAliquamavitaeaturpis` +
                  `hultricies,aconguegorciaat,sconvallisaante.</span>` +
              `<span style="font-family:'liberation sans';font-size:13.333333333333334px;` +
                  `font-weight:400;font-style:normal">Lorem </span>` +
              `<span style="text-decoration:line-through;text-decoration-thickness:7%;font-family:'liberation sans';` +
                  `font-size:13.333333333333334px;font-weight:400;font-style:normal">𐐀Lore</span>` +
              `<span style="font-family:'liberation sans';font-size:13.333333333333334px;` +
                  `font-weight:400;font-style:normal">m 𝌆ipsum dolor 𝌆s</span>` +
              `<span style="background-color:#F4CCCC;font-family:'liberation sans';` +
                  `font-size:13.333333333333334px;font-weight:400;font-style:normal">it amet. 𐐀Lo</span>` +
              `<span style="background-color:#F4CCCC;text-decoration:line-through;text-decoration-thickness:7%;` +
                  `font-family:'liberation sans';font-size:13.333333333333334px;` +
                  `font-weight:400;font-style:normal">rem 𝌆ipsum elit.</span>` +
              `<span style="text-decoration:line-through;text-decoration-thickness:7%;font-family:'liberation sans';` +
                  `font-size:13.333333333333334px;font-weight:400;font-style:normal"> Duis sem ` +
                  `ƒ∂𐐀Lorem </span>` +
              `<span style="font-family:'liberation sans';font-size:13.333333333333334px;` +
                  `font-weight:400;font-style:normal">𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus mi. Nulla ut ` +
                  `𐐀Lorem <span class="itulau-char">` +
                  `        </span>𝌆i psum dolor𝌆sitamet</span>` +
              `<span style="font-family:'roboto';font-size:16px;font-weight:700;` +
                  `font-style:normal">. <span class="itulau-char">        </span>Lorem ipsum dolor orci posuere, ` +
                  `tincidunt dolor in, rutrum sapien. Maecenas augue mi, auctor 𐐀Lor</span>` +
              `<span style="font-family:'liberation serif';font-size:18.666666666666668px;` +
                  `font-weight:700;font-style:italic">em 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae varius nisl. ` +
                  `Duis<span class="itulau-char">        </span>feugiat quis nisl ac tristique. Nunc a luctus ` +
                  `lectus. 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumtor. Donec tellus augue, eleifend nec diam ` +
                  `eget, porttitor auctor felis. Phasellus sit amet purus eget metus egestas molestie. Aliquam vitae ` +
                  `turpis ultricies, congue orci at, convallis ante</span>` +
              `<span style="font-family:'roboto';font-size:16px;font-weight:700;` +
                  `font-style:normal">.</span>` +
            `</span>` +
          `</p>` +
          `<ul dir="ltr" style="margin-left: 0px; margin-top: 0px; margin-bottom: 0px; width: auto;">` +
            `<li dir="ltr" style="text-align: left; margin-top: 0px; margin-bottom: 0px;">` +
              `<span class="itulau-line-content" style="justify-content: flex-start;"><span ` +
                `style="background-color:#C1B098;font-family:'liberation sans';` +
                `font-size:18.666666666666668px;font-weight:400;font-style:normal">𐐀Lorem 𝌆iP</span><span ` +
                `style="font-family:'liberation sans';font-size:18.666666666666668px;font-weight:400;` +
                `font-style:normal">sum DOLOR 𝌆sit amet.</span></span></li>` +
            `<li dir="ltr" style="text-align: left; margin-top: 0px; margin-bottom: 0px;">` +
              `<span class="itulau-line-content" style="justify-content: flex-start;"><span ` +
                `style="background-color:#C1B098;font-family:'liberation sans';` +
                `font-size:18.666666666666668px;font-weight:400;font-style:normal">𐐀Lorem 𝌆iP</span><span ` +
                `style="font-family:'liberation sans';font-size:18.666666666666668px;font-weight:400;` +
                `font-style:normal">sum DOLOR 𝌆sit amet.</span></span></li>` +
            `<ul dir="ltr" style="margin-left: 0px; margin-top: 0px; margin-bottom: 0px; width: auto;">` +
              `<li dir="ltr" style="text-align: left; margin-top: 0px; margin-bottom: 0px;">` +
                `<span class="itulau-line-content" style="justify-content: flex-start;"><span ` +
                  `style="background-color:#C1B098;font-family:'liberation sans';` +
                  `font-size:18.666666666666668px;font-weight:400;font-style:normal">𐐀Lorem 𝌆iP</span><span ` +
                  `style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                  `font-weight:400;font-style:normal">sum DOLOR 𝌆sit ame</span></span></li>` +
            `</ul>` +
          `</ul>`;
      const list = doc.getNodeAt(12)!;
      const paragraph = doc.getNodeAt(11)!;
      const startRangeOffset = paragraph.getRangeOffsetForOffset(400)!;
      const endRangeOffset = list.getRangeOffsetForOffset(90)!;
      selection.setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      expect(selection.toHtml()).toEqual(expectedResult);
    });

    it('should return an empty string for a collapsed selection', () => {
      const rangeOffset = doc.getNodeAt(11)!.getRangeOffsetForOffset(400)!;
      selection.setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

      expect(selection.toHtml()).toEqual('');
    });
  });

  describe('test .toModelList', () => {
    it('should return list of models for the selected content', () => {
      const text = 'g𐐀Lorem_𝌆ipsumtor.rDonecgtellusgaugue,aeleifendgnecsdiambeget,zporttitorxau'
          + 'ctorafelis.sPhasellusdsitgametspurusgegetgmetusaegestasfmolestie.gAliquamavitaeaturpishultricies,aconguego'
          + 'rciaat,sconvallisaante.Lorem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsum elit. Duis sem ƒ∂𐐀Lorem 𝌆ipsum '
          + 'µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus mi. Nulla ut 𐐀Lorem \t𝌆i psum dolor𝌆sitamet. \tLorem ipsum dolor orci posuere, '
          + 'tincidunt dolor in, rutrum sapien. Maecenas augue mi, auctor 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem '
          + '𝌆ipsumm vitae varius nisl. Duis\tfeugiat quis nisl ac tristique. Nunc a '
          + 'luctus lectus. 𐐀Lorem 𝌆ipsum dolor '
          + '𝌆sit amet. 𐐀Lorem 𝌆ipsumtor. Donec tellus augue, eleifend nec diam eget, porttitor auctor felis. '
          + 'Phasellus sit amet purus eget metus egestas molestie. Aliquam vitae turpis ultricies, congue orci at, '
          + 'convallis ante.';
      const styles = {
        'backgroundColor': [
          {
            'color': '#F4CCCC',
            'offsets': [
              {
                'start': 232,
                'end': 260
              }
            ]
          }
        ],
        'strikethrough': [
          {
            'offsets': [
              {
                'start': 210,
                'end': 215
              },
              {
                'start': 244,
                'end': 279
              }
            ]
          }
        ],
        'font': [
          {
            'variation': 'liberation sans:n4',
            'size': '10',
            'offsets': [
              {
                'start': 204,
                'end': 354
              }
            ]
          },
          {
            'variation': 'roboto:n7',
            'size': '12',
            'offsets': [
              {
                'start': 354,
                'end': 454
              },
              {
                'start': 807,
                'end': 808
              }
            ]
          },
          {
            'variation': 'liberation serif:i7',
            'size': '14',
            'offsets': [
              {
                'start': 0,
                'end': 204
              },
              {
                'start': 454,
                'end': 807
              }
            ]
          }
        ]
      };
      const expectedLeafNodeModel: ParagraphModel = {
        nodeType: 'paragraph',
        content: {text, nodeStyles: {}, styles},
      };

      const expectedBranchNodeModel: BranchNodeModel = {
        nodeType: 'list',
        nodeStyles: {},
        childNodes: [0, 1].map(() => ({
          nodeType: 'list-item',
          content: {text: testText, styles: testTextStyles, nodeStyles: {}},
        })),
      };

      const expectedResult = [expectedLeafNodeModel, expectedBranchNodeModel];
      const list = doc.getNodeAt(12)!;
      const paragraph = doc.getNodeAt(11)!;
      const startRangeOffset = paragraph.getRangeOffsetForOffset(400)!;
      const endRangeOffset = list.getRangeOffsetForOffset(61)!;
      selection.setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      expect(selection.toModelList()).toEqual(expectedResult);
    });
  });
});

describe('Selection in a narrow view', () => {
  const scroller = document.createElement('div');
  scroller.id = EditorRenderer.EDITOR_CONTENT_ID;
  scroller.style.cssText = 'width: 240px; height: 320px; overflow: auto; margin-left: 30px; border: 20px solid;';
  let doc: Document;

  beforeEach(() => {
    document.body.appendChild(scroller);
    const english = sansText('A long line that runs past the edge of the window', 18);
    const hebrew = sansText('שלום עולם שלום עולם שלום עולם שלום עולם', 18);
    doc = new Document(new KeyHandler(document), flowDocument([
      {nodeType: 'paragraph', content: english},
      {nodeType: 'paragraph', content: {...hebrew, nodeStyles: {direction: ParagraphDirection.RTL}}},
    ]));
    doc.render(scroller);
  });

  afterEach(() => {
    dispose(doc);
    scroller.remove();
  });

  /** Places the caret without scrolling to it. */
  function placeCaret(paragraph: number, offset: number): void {
    const point = doc.getNodeAt(paragraph)!.getRangeOffsetForOffset(offset)!;
    doc.getSelection().setAndUpdateSelection(new Range(point, point));
  }

  /** Checks both sides of the drawn caret against the scrollable area. */
  function expectCaretInView(): void {
    const caret = doc.getSelection().getCaret().getElement()!.getBoundingClientRect();
    const left = scroller.getBoundingClientRect().left + scroller.clientLeft;
    expect(caret.left).toBeGreaterThanOrEqual(left);
    expect(caret.right).toBeLessThanOrEqual(left + scroller.clientWidth);
  }

  it('follows the arrows past either edge and stays while the caret is visible', () => {
    placeCaret(0, 0);
    for (const key of [KeyCodes.RIGHT, KeyCodes.LEFT]) {
      for (let i = 0; i < 30; i++) {
        const before = scroller.scrollLeft;
        fireKeySequence(doc.getElementStrict(), key);
        expectCaretInView();
        if (i === 0) {
          expect(scroller.scrollLeft).toBe(before);
        }
      }
    }
  });

  it('follows Home and End on a right-to-left line', () => {
    placeCaret(1, 2);
    fireKeySequence(doc.getElementStrict(), KeyCodes.HOME);
    expectCaretInView();
    const right = scroller.scrollLeft;
    fireKeySequence(doc.getElementStrict(), KeyCodes.END);
    expectCaretInView();
    expect(scroller.scrollLeft).toBeLessThan(right);
  });

  it('shows the first letter typed beyond the edge and the new line after Enter', async () => {
    placeCaret(0, 30);
    const manager = doc.getCommandManager();
    manager.executeCommand(new InsertTextCommand('x'));
    await waitFor(() => !manager.executionInProgress());
    expectCaretInView();
    const right = scroller.scrollLeft;
    manager.executeCommand(new ReturnCommand());
    await waitFor(() => !manager.executionInProgress());
    expectCaretInView();
    expect(scroller.scrollLeft).toBeLessThan(right);
  });

  it('brings the caret back sideways when Undo restores it on the same line', async () => {
    placeCaret(0, 30);
    const manager = doc.getCommandManager();
    manager.executeCommand(new InsertTextCommand('x'));
    await waitFor(() => !manager.executionInProgress());
    fireKeySequence(doc.getElementStrict(), KeyCodes.HOME);
    expectCaretInView();
    const top = scroller.scrollTop;

    manager.undo();
    await waitFor(() => !manager.executionInProgress());

    expectCaretInView();
    expect(scroller.scrollTop).toBe(top);
  });

  it('brings deleted text back sideways when Undo restores it on the same line', async () => {
    const line = doc.getNodeAt(0)!;
    doc.getSelection().setAndUpdateSelection(
        new Range(line.getRangeOffsetForOffset(40)!, line.getRangeOffsetForOffset(46)!));
    const manager = doc.getCommandManager();
    manager.executeCommand(new RemoveCommand());
    await waitFor(() => !manager.executionInProgress());
    fireKeySequence(doc.getElementStrict(), KeyCodes.HOME);

    manager.undo();
    await waitFor(() => !manager.executionInProgress());

    const start = doc.getSelection().getSelectionRange()!.getStartRangeOffset().getViewportBounds().left -
        scroller.getBoundingClientRect().left - scroller.clientLeft;
    expect(start).toBeGreaterThanOrEqual(0);
    expect(start).toBeLessThan(scroller.clientWidth);
  });

  for (const style of ['alignment', 'direction']) {
    it(`follows a change of ${style} sideways on an empty line without scrolling vertically`, async () => {
      scroller.style.height = '54px';
      doc.insertNodeAt(doc.nodeFromModel({nodeType: 'paragraph', content: {...sansText(''), nodeStyles: {}}}), 1);
      placeCaret(1, 0);
      const caret = doc.getSelection().getCaret().getElement()!;
      const viewTop = scroller.getBoundingClientRect().top + scroller.clientTop;
      scroller.scrollTop = caret.getBoundingClientRect().top - viewTop;
      const top = scroller.scrollTop;
      expect(top).toBeGreaterThan(0);
      const manager = doc.getCommandManager();

      manager.executeCommand(style === 'alignment' ?
          new JustifyCommand(TextAlign.RIGHT) : new DirectionCommand(ParagraphDirection.RTL));
      await waitFor(() => !manager.executionInProgress());
      expectCaretInView();
      expect(scroller.scrollTop).toBe(top);

      manager.undo();
      await waitFor(() => !manager.executionInProgress());
      expectCaretInView();
      expect(scroller.scrollTop).toBe(top);
    });
  }

  it('follows a selected word sideways when its line is aligned', async () => {
    doc.insertNodeAt(doc.nodeFromModel({nodeType: 'paragraph', content: sansText('Labs', 18)}), 1);
    const line = doc.getNodeAt(1)!;
    doc.getSelection().setAndUpdateSelection(
        new Range(line.getRangeOffsetForOffset(0)!, line.getRangeOffsetForOffset(4)!));
    const manager = doc.getCommandManager();

    manager.executeCommand(new JustifyCommand(TextAlign.RIGHT));
    await waitFor(() => !manager.executionInProgress());

    const range = doc.getSelection().getSelectionRange()!;
    const left = scroller.getBoundingClientRect().left + scroller.clientLeft;
    expect(range.getStartRangeOffset().getViewportBounds().left).toBeGreaterThanOrEqual(left);
    expect(range.getEndRangeOffset().getViewportBounds().left).toBeLessThanOrEqual(left + scroller.clientWidth);
  });

  it('leaves the view in place when the aligned line is above it', async () => {
    scroller.style.height = '30px';
    doc.insertNodeAt(doc.nodeFromModel({nodeType: 'paragraph', content: sansText('', 18)}), 0);
    placeCaret(0, 0);
    scroller.scrollTop = scroller.scrollHeight;
    const caret = doc.getSelection().getCaret().getElement()!;
    expect(caret.getBoundingClientRect().bottom).toBeLessThan(scroller.getBoundingClientRect().top);
    const manager = doc.getCommandManager();

    manager.executeCommand(new JustifyCommand(TextAlign.RIGHT));
    await waitFor(() => !manager.executionInProgress());

    expect(scroller.scrollLeft).toBe(0);
  });

  it('leaves the view in place when the pointer moves a pixel during a click at a corner', async () => {
    scroller.style.height = '90px';
    const target = doc.getElementStrict();
    const view = scroller.getBoundingClientRect();
    const x = view.left + scroller.clientLeft + scroller.clientWidth - 10;
    const y = view.top + scroller.clientTop + scroller.clientHeight - 10;
    fireMouseDownEvent(target, MouseButton.LEFT, {x, y}, {detail: 1});
    fireMouseMoveEvent(target, {x: x + 1, y});
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    fireMouseUpEvent(target);
    expect(scroller.scrollLeft).toBe(0);
    expect(scroller.scrollTop).toBe(0);
  });

  it('selects the text up to the pointer when the button is released while the view scrolls', () => {
    const target = doc.getElementStrict();
    placeCaret(0, 5);
    const selection = doc.getSelection();
    const caret = selection.getCaret().getElement()!.getBoundingClientRect();
    const y = caret.top + caret.height / 2;
    const right = scroller.getBoundingClientRect().left + scroller.clientLeft + scroller.clientWidth;
    fireMouseDownEvent(target, MouseButton.LEFT, {x: caret.left, y}, {detail: 1});
    fireMouseMoveEvent(target, {x: right - 24, y});
    fireMouseMoveEvent(target, {x: right + 40, y});
    fireMouseUpEvent(target);
    expect(selection.getSelectionRange()!.getEndRangeOffset().equalTo(
        selection.getRangeOffsetFromPoint(right + 40, y)!)).toBe(true);
  });

  it('extends a drag past the right and left edges without another mouse move', async () => {
    const target = doc.getElementStrict();
    placeCaret(0, 5);
    const caret = doc.getSelection().getCaret().getElement()!.getBoundingClientRect();
    const y = caret.top + caret.height / 2;
    const left = scroller.getBoundingClientRect().left + scroller.clientLeft;
    const end = () => doc.getSelection().getSelectionRange()!.getEndRangeOffset().getNodeOffsetInfo().getNodeOffset();
    fireMouseDownEvent(target, MouseButton.LEFT, {x: caret.left, y}, {detail: 1});
    try {
      fireMouseMoveEvent(target, {x: left + scroller.clientWidth + 5, y});
      await waitFor(() => end() === doc.getNodeAt(0)!.getLength(), 3000);
      expect(scroller.scrollLeft).toBeGreaterThan(0);
      fireMouseMoveEvent(target, {x: left - 5, y});
      await waitFor(() => scroller.scrollLeft === 0, 3000);
      expect(end()).toBe(0);
    } finally {
      fireMouseUpEvent(target);
    }
  });

  it('scrolls both ways at a corner and stops on mouseup', async () => {
    scroller.style.height = '90px';
    placeCaret(0, 5);
    const target = doc.getElementStrict();
    const caret = doc.getSelection().getCaret().getElement()!.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    fireMouseDownEvent(target, MouseButton.LEFT, {x: caret.left, y: caret.top + caret.height / 2}, {detail: 1});
    fireMouseMoveEvent(target, {
      x: view.left + scroller.clientLeft + scroller.clientWidth - 5,
      y: view.top + scroller.clientTop + scroller.clientHeight - 5,
    });
    await new Promise(requestAnimationFrame);
    fireMouseUpEvent(target);
    const {scrollLeft, scrollTop} = scroller;
    expect(scrollLeft).toBeGreaterThan(0);
    expect(scrollTop).toBeGreaterThan(0);
    await new Promise(requestAnimationFrame);
    expect(scroller.scrollLeft).toBe(scrollLeft);
    expect(scroller.scrollTop).toBe(scrollTop);
  });

  it('leaves a page that fits in place', () => {
    scroller.style.width = '1100px';
    placeCaret(0, 0);
    fireKeySequence(doc.getElementStrict(), KeyCodes.END);
    expectCaretInView();
    expect(scroller.scrollLeft).toBe(0);
  });
});

describe('Selection in a long document', () => {
  const LOREM = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Pellentesque interdum dapibus pharetra. ' +
      'Aliquam erat volutpat. Curabitur eget nunc turpis. Sed vulputate tincidunt mauris a rhoncus.';

  let scroller: HTMLElement;
  let doc: Document;
  /** Scrolls to the middle of the document before each test. */
  let middle: number;

  beforeEach(async () => {
    scroller = document.createElement('div');
    scroller.id = EditorRenderer.EDITOR_CONTENT_ID;
    scroller.style.cssText = 'height: 600px; overflow-y: auto;';
    document.body.appendChild(scroller);
    doc = new Document(new KeyHandler(document), {
      title: 'Long',
      settings: {type: 'pageless', paperSize: 'Letter'},
      content: Array.from({length: 200}, () => ({
        nodeType: 'paragraph' as const,
        content: {
          text: LOREM,
          nodeStyles: {textAlign: 'left' as const},
          styles: {font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: LOREM.length}]}]},
          defaultStyles: {font: {variation: 'Liberation Sans:n4', size: 12}},
        },
      })),
    });
    doc.render(scroller);
    await Promise.resolve();
    middle = Math.round((scroller.scrollHeight - scroller.clientHeight) / 2);
    scroller.scrollTop = middle;
    scroller.dispatchEvent(new Event('scroll'));
  });

  afterEach(() => {
    dispose(doc);
    scroller.remove();
  });

  for (const edge of ['top', 'bottom'] as const) {
    it(`stays when typing near the ${edge} edge and moves when that edge clips the caret`, async () => {
      const node = doc.getNodeAt(100)!;
      const offset = node.getRangeOffsetForOffset(node.getLength())!;
      doc.getSelection().setAndUpdateSelection(new Range(offset, offset));
      const view = scroller.getBoundingClientRect();
      const caret = doc.getSelection().getCaret().getElement()!;
      const line = caret.getBoundingClientRect();
      const inside = edge === 'top' ? 3 : -3;
      scroller.scrollTop += line[edge] - view[edge] - inside;
      scroller.dispatchEvent(new Event('scroll'));
      const top = scroller.scrollTop;

      const manager = doc.getCommandManager();
      manager.executeCommand(new InsertTextCommand('x'));
      await waitFor(() => !manager.executionInProgress());
      expect(scroller.scrollTop).toBe(top);

      scroller.scrollTop += 2 * inside;
      scroller.dispatchEvent(new Event('scroll'));
      manager.executeCommand(new InsertTextCommand('y'));
      await waitFor(() => !manager.executionInProgress());
      const after = caret.getBoundingClientRect();
      expect(after.top).toBeGreaterThanOrEqual(view.top);
      expect(after.bottom).toBeLessThanOrEqual(view.bottom);
    });
  }

  for (const lines of [0.8, 1.2]) {
    it(`stays in one place while typing in a view ${lines} lines tall`, async () => {
      const node = doc.getNodeAt(100)!;
      const offset = node.getRangeOffsetForOffset(node.getLength())!;
      doc.getSelection().setAndUpdateSelection(new Range(offset, offset));
      const line = doc.getSelection().getCaret().getElement()!.getBoundingClientRect();
      scroller.style.height = `${line.height * lines}px`;
      window.dispatchEvent(new Event('resize'));

      const manager = doc.getCommandManager();
      const tops: number[] = [];
      for (const letter of 'xyz') {
        manager.executeCommand(new InsertTextCommand(letter));
        await waitFor(() => !manager.executionInProgress());
        tops.push(scroller.scrollTop);
      }
      expect(tops).toEqual([tops[0], tops[0], tops[0]]);
    });
  }

  it('keeps the view when a selection put back covers it', () => {
    const last = doc.getNodeAt(199)!;
    const range = new Range(doc.getNodeAt(0)!.getRangeOffsetForOffset(0)!,
        last.getRangeOffsetForOffset(last.getLength())!);

    doc.getSelection().setAndUpdateSelection(range, SelectionScroll.RESTORE);

    expect(scroller.scrollTop).toBe(middle);
  });

  it('brings a selection put back from out of view to its start', async () => {
    // Longer than the view, so that its start and its end cannot both be in it.
    const node = doc.getNodeAt(10)!;
    const range = new Range(node.getRangeOffsetForOffset(0)!, doc.getNodeAt(40)!.getRangeOffsetForOffset(5)!);

    doc.getSelection().setAndUpdateSelection(range, SelectionScroll.RESTORE);
    // The view goes most of the way at once and the rest smoothly.
    await new Promise((resolve) => setTimeout(resolve, 1000));

    const view = scroller.getBoundingClientRect();
    const start = node.getElement()!.getBoundingClientRect();
    expect(start.top).toBeGreaterThanOrEqual(view.top);
    expect(start.top).toBeLessThan(view.bottom);
  });
});

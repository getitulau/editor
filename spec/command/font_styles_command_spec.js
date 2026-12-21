// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/font_styles_command.ts.
 */
import {DocumentModel, NodeModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.js';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {FontDetails} from '../../src/fonts/font_details.ts';
import {FontLoadError, registerFontFamily} from '../../src/fonts/font_family.ts';
import {FontStylesCommand} from '../../src/command/font_styles_command.ts';
import {InsertTextCommand} from '../../src/command/insert_text_command.ts';
import {Range} from '../../src/range/range.ts';
import {RuntimeTextStylesConfigurationEventType} from '../../src/text/runtime_text_styles_configuration_event_type.ts';
import {TextStyle} from '../../src/style/text/text_style.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {listen, unlisten} from '../../src/events/events.ts';
import {waitFor} from '../helpers.js';
import {KeyHandler} from '../../src/events/key_handler.ts';
import regular from '../../assets/fonts/liberation_sans/LiberationSans-Regular.ttf?no-inline';

describe('FontStylesCommand', () => {
  /** @const {!Element} */
  const fakeEditorContainer = createElement('div');
  fakeEditorContainer.id = EditorRenderer.EDITOR_CONTENT_ID;

  /** @type {!DocumentModel} */
  let documentModel;

  /** @type {!KeyHandler} */
  let keyHandler;

  /** @type {!Document} */
  let doc;

  /** @return {!NodeModel} */
  function getTestParagraphModel() {
    return Object.assign(new NodeModel, {
      'nodeType': 'paragraph',
      'content': {
        'text': 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
            + 'Pellentesque interdum dapibus pharetra. Aliquam erat '
            + 'volutpat. Curabitur eget nunc turpis. Sed vulputate tincidunt '
            + 'mauris a rhoncus. Nullam at euismod est, vel congue neque. '
            + 'Vestibulum ante ipsum primis in faucibus orci luctus et '
            + 'ultrices posuere cubilia Curae; Vestibulum justo dui, posuere '
            + 'non tincidunt sit amet, tristique non tellus. Sed malesuada, '
            + 'diam non efficitur maximus, felis metus pellentesque velit, '
            + 'in tempor dolor metus vitae metus. Proin consectetur massa ut '
            + 'lorem auctor, eget porttitor elit tincidunt. Nunc risus nisl, '
            + 'scelerisque a elit blandit, faucibus gravida tellus. Proin '
            + 'sed neque in urna fermentum pretium eget ut dolor. Nunc non '
            + 'aliquet justo, tincidunt pharetra sapien. Sed fermentum '
            + 'fermentum dolor, consectetur iaculis orci finibus et. Cras '
            + 'efficitur scelerisque ante, elementum ornare mauris blandit '
            + 'at. Vivamus non massa ac turpis congue tristique vitae ac '
            + 'nibh. Integer iaculis massa et risus iaculis luctus. Aenean '
            + 'suscipit finibus libero vel porta. Quisque erat dolor, '
            + 'ultricies vitae mi vel, vulputate interdum lacus. Proin nibh '
            + 'massa, consectetur et velit vitae, tincidunt elementum '
            + 'mauris. Morbi volutpat posuere.',
        'styles': {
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
              'variation': 'Liberation Sans:i7',
              'size': '8',
              'offsets': [
                {
                  'start': 0,
                  'end': 150
                }
              ]
            },
            {
              'variation': 'Liberation Sans:i4',
              'size': '8',
              'offsets': [
                {
                  'start': 604,
                  'end': 754
                }
              ]
            },
            {
              'variation': 'Roboto:i4',
              'size': '10',
              'offsets': [
                {
                  'start': 150,
                  'end': 250
                },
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
              'variation': 'Liberation Mono:i7',
              'size': '17',
              'offsets': [
                {
                  'start': 250,
                  'end': 604
                }
              ]
            },
            {
              'variation': 'Liberation Mono:i4',
              'size': '14.5',
              'offsets': [
                {
                  'start': 854,
                  'end': 1207
                }
              ]
            }
          ]
        },
        'nodeStyles': {
          'textAlign': 'justify',
          'indent': 100
        },
      }
    });
  }

  beforeAll(() => {
    document.body.appendChild(fakeEditorContainer);
  });

  afterAll(() => {
    removeNode(fakeEditorContainer);
  });

  beforeEach(() => {
    documentModel = new DocumentModel();
    documentModel.content = [
      getTestParagraphModel()
    ];

    keyHandler = new KeyHandler(document);

    doc = new Document(keyHandler, documentModel);

    doc.render(fakeEditorContainer);
  });

  afterEach(() => {
    dispose(doc);
    removeChildren(fakeEditorContainer);
  });

  describe('test execute', () => {
    it('rejects an unloaded family before changing the selection or the document', () => {
      const node = doc.getNodeAt(0);
      const original = node.toModel();
      const selection = doc.getSelection();
      selection.setAndUpdateSelection(new Range(node.getRangeOffsetForOffset(0), node.getRangeOffsetForOffset(5)));
      const command = new FontStylesCommand(new FontDetails('Missing Book'));
      expect(() => command.execute(doc)).toThrow(FontLoadError);
      expect(node.toModel()).toEqual(original);
      expect(doc.getRuntimeTextStylesConfiguration().getFontStyleConfiguration().fontName).not.toBe('Missing Book');
    });

    it('should apply text style', async () => {
      const fontDetails = new FontDetails('liberation sans', '10', 'normal', '400');
      const commandManager = doc.getCommandManager();
      const paragraph = doc.getNodeAt(0);
      const startRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(0));
      const endRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(paragraph.getLength()));
      doc.getSelection().setSelectionRange(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new FontStylesCommand(fontDetails));

      await waitFor(() => !commandManager.executionInProgress());
      const textStyles = doc.getNodeAt(0).getContent().getTextStyles();
      const expectedFontStyles = [
        {
          "variation": "liberation sans:n4",
          "size": 10,
          "offsets": [
            {
              "start": 0,
              "end": 1208
            }
          ]
        }
      ];
      expect(textStyles.hasOwnProperty('font')).toBe(true);
      expect(textStyles['font']).toEqual(expectedFontStyles);
    });

    it('should save a size set at the caret as a number in the text typed there', async () => {
      const commandManager = doc.getCommandManager();
      const paragraph = doc.getNodeAt(0);
      const caret = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(100));
      doc.getSelection().setSelectionRange(new Range(caret, caret));

      commandManager.executeCommand(new FontStylesCommand(new FontDetails(null, '23')));
      await waitFor(() => !commandManager.executionInProgress());
      commandManager.executeCommand(new InsertTextCommand('abc'));
      await waitFor(() => !commandManager.executionInProgress());

      const typedFont = paragraph.toModel().content.styles['font'].find((font) =>
          font['offsets'].some((offset) => offset['start'] <= 100 && offset['end'] >= 103));
      expect(typedFont['size']).toBe(23);
    });

    it('should read sizes 8 and \'8\' as one size, and leave text that has it alone', async () => {
      dispose(doc);
      removeChildren(fakeEditorContainer);
      documentModel.content = [Object.assign(new NodeModel, {
        'nodeType': 'paragraph',
        'content': {
          'text': 'Lorem ipsum dolor sit amet',
          'styles': {
            'font': [
              {'variation': 'Liberation Sans:n4', 'size': 8, 'offsets': [{'start': 0, 'end': 12}]},
              {'variation': 'Liberation Sans:n4', 'size': '8', 'offsets': [{'start': 12, 'end': 26}]},
            ],
          },
        },
      })];
      keyHandler = new KeyHandler(document);
      doc = new Document(keyHandler, documentModel);
      doc.render(fakeEditorContainer);

      const commandManager = doc.getCommandManager();
      const paragraph = doc.getNodeAt(0);
      expect(paragraph.toModel().content.styles['font'].map((font) => font['size'])).toEqual([8, '8']);

      const startRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(6));
      const endRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(18));
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));
      expect(doc.getSelection().getTextStyles().fontDetails.fontSize).toBe(8);

      commandManager.executeCommand(new FontStylesCommand(new FontDetails(null, 8)));
      await waitFor(() => !commandManager.executionInProgress());

      expect(commandManager.undoStack().length).toEqual(0);
    });

    /**
     * Renders nodes in place of the test paragraph.
     * @param {!Array<!NodeModel>} nodes
     */
    function renderNodes(nodes) {
      dispose(doc);
      removeChildren(fakeEditorContainer);
      documentModel.content = nodes;
      keyHandler = new KeyHandler(document);
      doc = new Document(keyHandler, documentModel);
      doc.render(fakeEditorContainer);
    }

    /**
     * Renders 'Lorem ipsum dolor sit amet' set in fonts, in place of the test paragraph.
     * @param {!Array<!Object>} fonts Font ranges that cover the text.
     * @return {!Paragraph}
     */
    function renderParagraphInFonts(fonts) {
      renderNodes([Object.assign(new NodeModel, {
        'nodeType': 'paragraph',
        'content': {'text': 'Lorem ipsum dolor sit amet', 'styles': {'font': fonts}},
      })]);
      return doc.getNodeAt(0);
    }

    /**
     * Renders 'Lorem ipsum dolor sit amet' set in one font variation at size 12, in place of the test paragraph.
     * @return {!Paragraph}
     */
    function renderParagraphIn(variation) {
      return renderParagraphInFonts([{'variation': variation, 'size': 12, 'offsets': [{'start': 0, 'end': 26}]}]);
    }

    // The editor sets such text in normal 400, so italic keeps that weight.
    const UNREADABLE_VARIATIONS =
        ['Liberation Sans:I7', 'Liberation Sans:x7', 'Liberation Sans:n7:extra', 'Liberation Sans'];

    it('should make a selected range in a variation it can\'t read italic at weight 400', async () => {
      for (const variation of UNREADABLE_VARIATIONS) {
        const paragraph = renderParagraphIn(variation);
        const commandManager = doc.getCommandManager();
        doc.getSelection().setAndUpdateSelection(
            new Range(paragraph.getRangeOffsetForOffset(6), paragraph.getRangeOffsetForOffset(11)));

        commandManager.executeCommand(new FontStylesCommand(new FontDetails(null, null, 'italic')));
        await waitFor(() => !commandManager.executionInProgress());

        const italic = paragraph.toModel().content.styles['font'].find((font) =>
            font['offsets'].some((offset) => offset['start'] === 6 && offset['end'] === 11));
        expect(italic['variation'], variation).toBe('Liberation Sans:i4');
      }
    });

    it('should type italic at weight 400 at a caret in a variation it can\'t read', async () => {
      for (const variation of UNREADABLE_VARIATIONS) {
        const paragraph = renderParagraphIn(variation);
        const commandManager = doc.getCommandManager();
        const caret = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(11));
        doc.getSelection().setAndUpdateSelection(new Range(caret, caret));

        commandManager.executeCommand(new FontStylesCommand(new FontDetails(null, null, 'italic')));
        await waitFor(() => !commandManager.executionInProgress());
        commandManager.executeCommand(new InsertTextCommand('abc'));
        await waitFor(() => !commandManager.executionInProgress());

        const typed = paragraph.toModel().content.styles['font'].find((font) =>
            font['offsets'].some((offset) => offset['start'] <= 11 && offset['end'] >= 14));
        expect(typed['variation'], variation).toBe('Liberation Sans:i4');
      }
    });

    it('should set and format text in a family named as a property every object has', async () => {
      for (const family of ['constructor', '__proto__']) {
        await registerFontFamily(family, [{source: regular}]);
        const paragraph = renderParagraphIn(family);
        const commandManager = doc.getCommandManager();
        doc.getSelection().setAndUpdateSelection(
            new Range(paragraph.getRangeOffsetForOffset(6), paragraph.getRangeOffsetForOffset(11)));

        commandManager.executeCommand(new FontStylesCommand(new FontDetails(null, null, 'italic')));
        await waitFor(() => !commandManager.executionInProgress());

        const italic = paragraph.toModel().content.styles['font'].find((font) =>
            font['offsets'].some((offset) => offset['start'] === 6 && offset['end'] === 11));
        expect(italic['variation'], family).toBe(`${family}:i4`);
      }
    });

    it('should keep the text\'s style or weight in place of one it can\'t read', async () => {
      const cases = [['italic', 'bold', 'Roboto:i3'], ['Italic', '700', 'Roboto:n7']];
      for (const [style, weight, expected] of cases) {
        const paragraph = renderParagraphIn('Roboto:n3');
        const commandManager = doc.getCommandManager();
        doc.getSelection().setAndUpdateSelection(
            new Range(paragraph.getRangeOffsetForOffset(6), paragraph.getRangeOffsetForOffset(11)));

        commandManager.executeCommand(new FontStylesCommand(new FontDetails(null, null, style, weight)));
        await waitFor(() => !commandManager.executionInProgress());

        const changed = paragraph.toModel().content.styles['font'].find((font) =>
            font['offsets'].some((offset) => offset['start'] === 6 && offset['end'] === 11));
        expect(changed['variation'], `${style} ${weight}`).toBe(expected);
      }
    });

    it('should report the font the selected text takes after font details given with the font style', async () => {
      const paragraph = renderParagraphInFonts([
        {'variation': 'Roboto:n3', 'size': 12, 'offsets': [{'start': 0, 'end': 10}]},
        {'variation': 'Roboto:i3', 'size': 12, 'offsets': [{'start': 10, 'end': 26}]},
      ]);
      const commandManager = doc.getCommandManager();
      const configuration = doc.getRuntimeTextStylesConfiguration();
      const types = [RuntimeTextStylesConfigurationEventType.FONT_CONFIGURATION_CHANGE,
        RuntimeTextStylesConfigurationEventType.TEXT_STYLE_CONFIGURATION_CHANGE];
      const reported = [];
      const listener = (e) => reported.push([e.type, configuration.getTextStyleConfiguration(TextStyle.FONT)]);
      doc.getSelection().setAndUpdateSelection(
          new Range(paragraph.getRangeOffsetForOffset(6), paragraph.getRangeOffsetForOffset(17)));

      types.forEach((type) => listen(configuration, type, listener));
      try {
        configuration.setTextStyleConfiguration(
            TextStyle.FONT, {'variation': 'Roboto:i3', 'size': 12}, new FontDetails(null, null, 'italic'));
      } finally {
        types.forEach((type) => unlisten(configuration, type, listener));
      }

      const italic = {'variation': 'Roboto:i3', 'size': 12};
      expect(reported).toEqual([[types[0], italic], [types[1], italic]]);

      // The space before the selection is in Roboto:n3, so text typed over it is italic only in the reported font.
      commandManager.executeCommand(new InsertTextCommand('x'));
      await waitFor(() => !commandManager.executionInProgress());

      const typed = doc.getNodeAt(0).toModel().content.styles['font'].find((font) =>
          font['offsets'].some((offset) => offset['start'] <= 6 && offset['end'] >= 7));
      expect([typed['variation'], typed['size']]).toEqual(['Roboto:i3', 12]);
    });

    it('should report the font the selected text takes after a change, for the text typed over it', async () => {
      /**
       * Makes 'ipsum dolor' italic in 'Lorem ipsum dolor sit amet', set in Roboto:n3 at size 12 up to the 'm' of
       * 'ipsum' and in another font from there.
       * @param {!Object} font The other font.
       * @return {!Promise<!Array<?Object>>} The font of the selection, as each font change reported it.
       */
      const makeItalic = async (font) => {
        const paragraph = renderParagraphInFonts([
          {'variation': 'Roboto:n3', 'size': 12, 'offsets': [{'start': 0, 'end': 10}]},
          {...font, 'offsets': [{'start': 10, 'end': 26}]},
        ]);
        const commandManager = doc.getCommandManager();
        const configuration = doc.getRuntimeTextStylesConfiguration();
        const type = RuntimeTextStylesConfigurationEventType.FONT_CONFIGURATION_CHANGE;
        const reported = [];
        const listener = () => reported.push(configuration.getTextStyleConfiguration(TextStyle.FONT));
        doc.getSelection().setAndUpdateSelection(
            new Range(paragraph.getRangeOffsetForOffset(6), paragraph.getRangeOffsetForOffset(17)));

        listen(configuration, type, listener);
        try {
          commandManager.executeCommand(new FontStylesCommand(new FontDetails(null, null, 'italic')));
          await waitFor(() => !commandManager.executionInProgress());
        } finally {
          unlisten(configuration, type, listener);
        }
        return reported;
      };

      // Two families stay two fonts, and so do a size saved as a number and as a string.
      expect(await makeItalic({'variation': 'Liberation Sans:n4', 'size': 12})).toEqual([null]);
      expect(await makeItalic({'variation': 'Roboto:i3', 'size': '12'})).toEqual([null]);
      expect(await makeItalic({'variation': 'Roboto:i3', 'size': 12}))
          .toEqual([{'variation': 'Roboto:i3', 'size': 12}]);

      // The space before the selection is in Roboto:n3, so text typed over it is italic only in the reported font.
      const commandManager = doc.getCommandManager();
      commandManager.executeCommand(new InsertTextCommand('x'));
      await waitFor(() => !commandManager.executionInProgress());

      const typed = doc.getNodeAt(0).toModel().content.styles['font'].find((font) =>
          font['offsets'].some((offset) => offset['start'] <= 6 && offset['end'] >= 7));
      expect([typed['variation'], typed['size']]).toEqual(['Roboto:i3', 12]);
    });

    it('should leave an empty paragraph the selection ends at out of the font it reports after a change', async () => {
      renderNodes([
        Object.assign(new NodeModel, {'nodeType': 'paragraph', 'content': {'text': 'abc',
          'styles': {'font': [{'variation': 'Roboto:n3', 'size': 12, 'offsets': [{'start': 0, 'end': 3}]}]}}}),
        Object.assign(new NodeModel, {'nodeType': 'paragraph', 'content': {'text': '', 'styles': {},
          'defaultStyles': {'font': {'variation': 'Liberation Sans:n4', 'size': 12}}}}),
      ]);
      const commandManager = doc.getCommandManager();
      doc.getSelection().setAndUpdateSelection(
          new Range(doc.getNodeAt(0).getRangeOffsetForOffset(1), doc.getNodeAt(1).getRangeOffsetForOffset(0)));

      commandManager.executeCommand(new FontStylesCommand(new FontDetails(null, null, 'italic')));
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getRuntimeTextStylesConfiguration().getTextStyleConfiguration(TextStyle.FONT))
          .toEqual({'variation': 'Roboto:i3', 'size': 12});

      // The 'a' before the selection is in Roboto:n3, so text typed over it is italic only in the reported font.
      commandManager.executeCommand(new InsertTextCommand('x'));
      await waitFor(() => !commandManager.executionInProgress());

      const typed = doc.getNodeAt(0).toModel().content.styles['font'].find((font) =>
          font['offsets'].some((offset) => offset['start'] <= 1 && offset['end'] >= 2));
      expect([typed['variation'], typed['size']]).toEqual(['Roboto:i3', 12]);
    });

    it('should count an empty paragraph inside the selection or at its start in the font it reports after a change',
        async () => {
      const text = () => Object.assign(new NodeModel, {'nodeType': 'paragraph', 'content': {'text': 'abc',
        'styles': {'font': [{'variation': 'Roboto:n3', 'size': 12, 'offsets': [{'start': 0, 'end': 3}]}]}}});
      const empty = () => Object.assign(new NodeModel, {'nodeType': 'paragraph', 'content': {'text': '', 'styles': {},
        'defaultStyles': {'font': {'variation': 'Liberation Sans:n4', 'size': 12}}}});

      for (const nodes of [[text(), empty(), text()], [empty(), text()]]) {
        renderNodes(nodes);
        const commandManager = doc.getCommandManager();
        doc.getSelection().setAndUpdateSelection(new Range(
            doc.getNodeAt(0).getRangeOffsetForOffset(0), doc.getNodeAt(nodes.length - 1).getRangeOffsetForOffset(3)));

        commandManager.executeCommand(new FontStylesCommand(new FontDetails(null, null, 'italic')));
        await waitFor(() => !commandManager.executionInProgress());
        // The empty paragraph is in another family.
        expect(doc.getRuntimeTextStylesConfiguration().getTextStyleConfiguration(TextStyle.FONT)).toBeNull();
      }
    });

    it('should compare the fonts of a selection that ends at the start of an empty list', async () => {
      renderNodes([
        Object.assign(new NodeModel, {'nodeType': 'paragraph', 'content': {'text': 'abcdef', 'styles': {'font': [
          {'variation': 'Roboto:n3', 'size': 12, 'offsets': [{'start': 0, 'end': 3}]},
          {'variation': 'Liberation Sans:n4', 'size': 12, 'offsets': [{'start': 3, 'end': 6}]},
        ]}}}),
        Object.assign(new NodeModel, {'nodeType': 'list', 'childNodes': [{'nodeType': 'list-item',
          'content': {'text': '', 'styles': {}, 'defaultStyles': {'font': {'variation': 'Roboto:n3', 'size': 12}}}}]}),
      ]);
      const commandManager = doc.getCommandManager();
      doc.getSelection().setAndUpdateSelection(
          new Range(doc.getNodeAt(0).getRangeOffsetForOffset(0), doc.getNodeAt(1).getRangeOffsetForOffset(0)));

      commandManager.executeCommand(new FontStylesCommand(new FontDetails(null, null, 'italic')));
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getRuntimeTextStylesConfiguration().getTextStyleConfiguration(TextStyle.FONT)).toBeNull();
    });
  });
});

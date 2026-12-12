// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/text_style_command.ts.
 */
import {DocumentModel, NodeModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.js';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {FontDetails} from '../../src/fonts/font_details.ts';
import {InsertTextCommand} from '../../src/command/insert_text_command.ts';
import {Range} from '../../src/range/range.js';
import {RuntimeTextStylesConfigurationEventType} from '../../src/text/runtime_text_styles_configuration_event_type.ts';
import {TextStyleCommand} from '../../src/command/text_style_command.ts';
import {TextStyle} from '../../src/style/text/text_style.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {listen, unlisten} from '../../src/events/events.ts';
import {waitFor} from '../helpers.js';
import {KeyHandler} from '../../src/events/key_handler.ts';

describe('TextStyleCommand', () => {
  /** @const {!Element} */
  const fakeEditorContainer = createElement('div');
  fakeEditorContainer.id = EditorRenderer.EDITOR_CONTENT_ID;

  /** @type {!KeyHandler} */
  let keyHandler;

  /** @type {!DocumentModel} */
  let documentModel;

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

  it('undoes underline across a backward selection without duplicating paragraphs', async () => {
    const paragraphs = ['alpha', 'beta', 'gamma'];
    paragraphs.forEach((text, index) => {
      const font = {variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]};
      doc.insertNodeAt(doc.nodeFromModel({nodeType: 'paragraph', content: {text, styles: {font: [font]}}}), index);
    });
    const selection = doc.getSelection();
    selection.setAndUpdateSelection(new Range(
        doc.getNodeAt(1).getRangeOffsetForOffset(2), doc.getNodeAt(0).getRangeOffsetForOffset(1)));
    const manager = doc.getCommandManager();
    manager.executeCommand(new TextStyleCommand(TextStyle.UNDERLINE, {}));
    await waitFor(() => !manager.executionInProgress());
    expect(doc.getNodeAt(0).toModel().content.styles.underline).toEqual([{offsets: [{start: 1, end: 5}]}]);

    manager.undo();
    await waitFor(() => !manager.executionInProgress());
    expect(paragraphs.map((_, i) => doc.getNodeAt(i).getContent().getText())).toEqual(paragraphs);
    expect(selection.toPlainText()).toBe('lpha\nbe');
    expect(doc.getNodeAt(0).toModel().content.styles.underline).toBeUndefined();

    manager.redo();
    await waitFor(() => !manager.executionInProgress());
    expect(doc.getNodeAt(1).toModel().content.styles.underline).toEqual([{offsets: [{start: 0, end: 2}]}]);
  });

  describe('test execute', () => {
    it('should apply strikethrough style in selection', async () => {
      const commandManager = doc.getCommandManager();
      const paragraph = doc.getNodeAt(0);
      const startRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(28));
      const endRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(56));
      doc.getSelection().setSelectionRange(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new TextStyleCommand(TextStyle.STRIKETHROUGH, {}));

      await waitFor(() => !commandManager.executionInProgress());
      const textStyles = doc.getNodeAt(0).getContentAt(28, 56).getTextStyles();
      const expectedDecorationStyles = [
        {
          "offsets": [
            {
              "start": 0,
              "end": 28
            }
          ]
        }
      ];
      expect(textStyles.hasOwnProperty(TextStyle.STRIKETHROUGH)).toBe(true);
      expect(textStyles[TextStyle.STRIKETHROUGH]).toEqual(expectedDecorationStyles);
    });

    it('should clean background color style in selection', async () => {
      const commandManager = doc.getCommandManager();
      const paragraph = doc.getNodeAt(0);
      const startRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(28));
      const endRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(56));
      doc.getSelection().setSelectionRange(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new TextStyleCommand(TextStyle.BACKGROUND_COLOR, null));

      await waitFor(() => !commandManager.executionInProgress());
      const textStyles = doc.getNodeAt(0).getContentAt(28, 56).getTextStyles();
      expect(textStyles.hasOwnProperty('backgroundColor')).toBe(false);
    });

    it('should apply the font details given with the font style to the selected text', async () => {
      const commandManager = doc.getCommandManager();
      const paragraph = doc.getNodeAt(0);
      doc.getSelection().setAndUpdateSelection(
          new Range(paragraph.getRangeOffsetForOffset(6), paragraph.getRangeOffsetForOffset(11)));

      commandManager.executeCommand(new TextStyleCommand(TextStyle.FONT, {},
          new FontDetails(null, '14', 'oblique', 'bold')));
      await waitFor(() => !commandManager.executionInProgress());

      // The text there is in Liberation Sans:i7, and FontDetails reads no weight from 'bold', so the weight stays.
      const changed = paragraph.toModel().content.styles['font'].find((font) =>
          font['offsets'].some((offset) => offset['start'] === 6 && offset['end'] === 11));
      expect([changed['variation'], changed['size']]).toEqual(['Liberation Sans:o7', 14]);
    });

    it('should set the font details given with the font style for the text typed at the caret', async () => {
      const commandManager = doc.getCommandManager();
      const paragraph = doc.getNodeAt(0);
      const caret = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(20));
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));

      commandManager.executeCommand(new TextStyleCommand(TextStyle.FONT, {},
          new FontDetails(null, '14', 'oblique', 'bold')));
      await waitFor(() => !commandManager.executionInProgress());

      const reported = doc.getRuntimeTextStylesConfiguration().getFontStyleConfiguration();
      expect([reported.fontStyle, reported.fontSize]).toEqual(['oblique', 14]);

      commandManager.executeCommand(new InsertTextCommand('x'));
      await waitFor(() => !commandManager.executionInProgress());

      // The text there is in Liberation Sans:i7.
      const typed = paragraph.toModel().content.styles['font'].find((font) =>
          font['offsets'].some((offset) => offset['start'] <= 20 && offset['end'] >= 21));
      expect([typed['variation'], typed['size']]).toEqual(['Liberation Sans:o7', 14]);
    });

    it('should tell the listeners of the font and of the text styles about font details set at the caret', async () => {
      const commandManager = doc.getCommandManager();
      const paragraph = doc.getNodeAt(0);
      const caret = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(20));
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      const configuration = doc.getRuntimeTextStylesConfiguration();
      const types = [RuntimeTextStylesConfigurationEventType.FONT_CONFIGURATION_CHANGE,
        RuntimeTextStylesConfigurationEventType.TEXT_STYLE_CONFIGURATION_CHANGE];
      const reported = [];
      const listener = (e) => {
        const font = configuration.getFontStyleConfiguration();
        reported.push([e.type, font.fontStyle, font.fontSize]);
      };

      types.forEach((type) => listen(configuration, type, listener));
      try {
        commandManager.executeCommand(new TextStyleCommand(TextStyle.FONT, {}, new FontDetails(null, 14, 'oblique')));
        await waitFor(() => !commandManager.executionInProgress());
      } finally {
        types.forEach((type) => unlisten(configuration, type, listener));
      }

      expect(reported).toEqual([[types[0], 'oblique', 14], [types[1], 'oblique', 14]]);
    });
  });
});

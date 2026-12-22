// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/remove_command.ts.
 */
import {BranchNodeModel, DocumentModel, NodeModel} from '../../src/typedefs.ts';
import {Content} from '../../src/content/content.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {InsertTextCommand} from '../../src/command/insert_text_command.ts';
import {List} from '../../src/content/list.ts';
import {Paragraph} from '../../src/content/paragraph.ts';
import {Range} from '../../src/range/range.ts';
import {RemoveCommand} from '../../src/command/remove_command.ts';
import {ReturnCommand} from '../../src/command/return_command.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.js';
import {KeyHandler} from '../../src/events/key_handler.ts';

describe('RemoveCommand', () => {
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

  /** @return {!BranchNodeModel} */
  function getTestListModel() {
    return Object.assign(new BranchNodeModel, {
      "nodeType": "list",
      "nodeStyles": {
        "indent": 0
      },
      "childNodes": [
        {
          "nodeType": "list-item",
          "content": {
            "text": "1. First list item.",
            "nodeStyles": {
              "textAlign": "left"
            },
            "styles": {
              "font": [
                {
                  "variation": "DejaVu Sans:n4",
                  "size": "14",
                  "offsets": [
                    {
                      "start": 0,
                      "end": 19
                    }
                  ]
                }
              ]
            }
          }
        },
        {
          "nodeType": "list",
          "childNodes": [
            {
              "nodeType": "list-item",
              "content": {
                "text": "2. First list item.",
                "nodeStyles": {
                  "textAlign": "left"
                },
                "styles": {
                  "font": [
                    {
                      "variation": "DejaVu Sans:n4",
                      "size": "14",
                      "offsets": [
                        {
                          "start": 0,
                          "end": 19
                        }
                      ]
                    }
                  ]
                }
              }
            },
            {
              "nodeType": "list-item",
              "content": {
                "text": "3. Second list item.",
                "nodeStyles": {
                  "textAlign": "left"
                },
                "styles": {
                  "font": [
                    {
                      "variation": "DejaVu Sans:n4",
                      "size": "14",
                      "offsets": [
                        {
                          "start": 0,
                          "end": 20
                        }
                      ]
                    }
                  ]
                }
              }
            },
            {
              "nodeType": "list-item",
              "content": {
                "text": "4. Third list item.",
                "nodeStyles": {
                  "textAlign": "left"
                },
                "styles": {
                  "font": [
                    {
                      "variation": "DejaVu Sans:n4",
                      "size": "14",
                      "offsets": [
                        {
                          "start": 0,
                          "end": 19
                        }
                      ]
                    }
                  ]
                }
              }
            },
            {
              "nodeType": "list-item",
              "content": {
                "text": "5. First list item.",
                "nodeStyles": {
                  "textAlign": "left"
                },
                "styles": {
                  "font": [
                    {
                      "variation": "DejaVu Sans:n4",
                      "size": "14",
                      "offsets": [
                        {
                          "start": 0,
                          "end": 19
                        }
                      ]
                    }
                  ]
                }
              }
            },
            {
              "nodeType": "list-item",
              "content": {
                "text": "6. Second list item.",
                "nodeStyles": {
                  "textAlign": "left"
                },
                "styles": {
                  "font": [
                    {
                      "variation": "DejaVu Sans:n4",
                      "size": "14",
                      "offsets": [
                        {
                          "start": 0,
                          "end": 20
                        }
                      ]
                    }
                  ]
                }
              }
            },
            {
              "nodeType": "list-item",
              "content": {
                "text": "7. Third list item.",
                "nodeStyles": {
                  "textAlign": "left"
                },
                "styles": {
                  "font": [
                    {
                      "variation": "DejaVu Sans:n4",
                      "size": "14",
                      "offsets": [
                        {
                          "start": 0,
                          "end": 19
                        }
                      ]
                    }
                  ]
                }
              }
            }
          ]
        },
        {
          "nodeType": "list-item",
          "content": {
            "text": "8. Second list item.",
            "nodeStyles": {
              "textAlign": "left"
            },
            "styles": {
              "font": [
                {
                  "variation": "DejaVu Sans:n4",
                  "size": "14",
                  "offsets": [
                    {
                      "start": 0,
                      "end": 20
                    }
                  ]
                }
              ]
            }
          }
        },
        {
          "nodeType": "list-item",
          "content": {
            "text": "9. Third list item.",
            "nodeStyles": {
              "textAlign": "left"
            },
            "styles": {
              "font": [
                {
                  "variation": "DejaVu Sans:n4",
                  "size": "14",
                  "offsets": [
                    {
                      "start": 0,
                      "end": 19
                    }
                  ]
                }
              ]
            }
          }
        },
        {
          "nodeType": "list-item",
          "content": {
            "text": "10. First list item.",
            "nodeStyles": {
              "textAlign": "left"
            },
            "styles": {
              "font": [
                {
                  "variation": "DejaVu Sans:n4",
                  "size": "14",
                  "offsets": [
                    {
                      "start": 0,
                      "end": 20
                    }
                  ]
                }
              ]
            }
          }
        },
        {
          "nodeType": "list",
          "childNodes": [
            {
              "nodeType": "list-item",
              "content": {
                "text": "11. First list item.",
                "nodeStyles": {
                  "textAlign": "left"
                },
                "styles": {
                  "font": [
                    {
                      "variation": "DejaVu Sans:n4",
                      "size": "14",
                      "offsets": [
                        {
                          "start": 0,
                          "end": 20
                        }
                      ]
                    }
                  ]
                }
              }
            },
            {
              "nodeType": "list-item",
              "content": {
                "text": "12. Second list item.",
                "nodeStyles": {
                  "textAlign": "left"
                },
                "styles": {
                  "font": [
                    {
                      "variation": "DejaVu Sans:n4",
                      "size": "14",
                      "offsets": [
                        {
                          "start": 0,
                          "end": 21
                        }
                      ]
                    }
                  ]
                }
              }
            },
            {
              "nodeType": "list-item",
              "content": {
                "text": "13. Third list item.",
                "nodeStyles": {
                  "textAlign": "left"
                },
                "styles": {
                  "font": [
                    {
                      "variation": "DejaVu Sans:n4",
                      "size": "14",
                      "offsets": [
                        {
                          "start": 0,
                          "end": 20
                        }
                      ]
                    }
                  ]
                }
              }
            },
            {
              "nodeType": "list",
              "childNodes": [
                {
                  "nodeType": "list-item",
                  "content": {
                    "text": "14. First list item.",
                    "nodeStyles": {
                      "textAlign": "left"
                    },
                    "styles": {
                      "font": [
                        {
                          "variation": "DejaVu Sans:n4",
                          "size": "14",
                          "offsets": [
                            {
                              "start": 0,
                              "end": 20
                            }
                          ]
                        }
                      ]
                    }
                  }
                },
                {
                  "nodeType": "list-item",
                  "content": {
                    "text": "15. Second list item.",
                    "nodeStyles": {
                      "textAlign": "left"
                    },
                    "styles": {
                      "font": [
                        {
                          "variation": "DejaVu Sans:n4",
                          "size": "14",
                          "offsets": [
                            {
                              "start": 0,
                              "end": 21
                            }
                          ]
                        }
                      ]
                    }
                  }
                },
                {
                  "nodeType": "list-item",
                  "content": {
                    "text": "16. Nunc iaculis orci justo. Morbi id ex erat. Donec vel est in diam cursus porta vel non "
                        + "sapien. Morbi vulputate sed arcu quis gravida. Curabitur ac varius urna. In neque lectus, "
                        + "finibus id tortor a, vestibulum ornare dui. Maecenas sed commodo tortor. Maecenas orci "
                        + "nisl, maximus eu rhoncus ac, egestas congue risus.",
                    "nodeStyles": {
                      "textAlign": "left"
                    },
                    "styles": {
                      "font": [
                        {
                          "variation": "Liberation Serif:i4",
                          "size": "14",
                          "offsets": [
                            {
                              "start": 0,
                              "end": 317
                            }
                          ]
                        }
                      ]
                    }
                  }
                },
                {
                  "nodeType": "list-item",
                  "content": {
                    "text": "17. First list item.",
                    "nodeStyles": {
                      "textAlign": "left"
                    },
                    "styles": {
                      "font": [
                        {
                          "variation": "DejaVu Sans:n4",
                          "size": "14",
                          "offsets": [
                            {
                              "start": 0,
                              "end": 20
                            }
                          ]
                        }
                      ]
                    }
                  }
                },
                {
                  "nodeType": "list-item",
                  "content": {
                    "text": "18. Second list item.",
                    "nodeStyles": {
                      "textAlign": "left"
                    },
                    "styles": {
                      "font": [
                        {
                          "variation": "DejaVu Sans:n4",
                          "size": "14",
                          "offsets": [
                            {
                              "start": 0,
                              "end": 21
                            }
                          ]
                        }
                      ]
                    }
                  }
                },
                {
                  "nodeType": "list-item",
                  "content": {
                    "text": "19. Third list item.",
                    "nodeStyles": {
                      "textAlign": "left"
                    },
                    "styles": {
                      "font": [
                        {
                          "variation": "DejaVu Sans:n4",
                          "size": "14",
                          "offsets": [
                            {
                              "start": 0,
                              "end": 20
                            }
                          ]
                        }
                      ]
                    }
                  }
                }
              ]
            },
            {
              "nodeType": "list-item",
              "content": {
                "text": "20. First list item.",
                "nodeStyles": {
                  "textAlign": "left"
                },
                "styles": {
                  "font": [
                    {
                      "variation": "DejaVu Sans:n4",
                      "size": "14",
                      "offsets": [
                        {
                          "start": 0,
                          "end": 20
                        }
                      ]
                    }
                  ]
                }
              }
            },
            {
              "nodeType": "list-item",
              "content": {
                "text": "21. Second list item.",
                "nodeStyles": {
                  "textAlign": "left"
                },
                "styles": {
                  "font": [
                    {
                      "variation": "DejaVu Sans:n4",
                      "size": "14",
                      "offsets": [
                        {
                          "start": 0,
                          "end": 21
                        }
                      ]
                    }
                  ]
                }
              }
            },
            {
              "nodeType": "list-item",
              "content": {
                "text": "22. Third list item.",
                "nodeStyles": {
                  "textAlign": "left"
                },
                "styles": {
                  "font": [
                    {
                      "variation": "DejaVu Sans:n4",
                      "size": "14",
                      "offsets": [
                        {
                          "start": 0,
                          "end": 20
                        }
                      ]
                    }
                  ]
                }
              }
            }
          ]
        },
        {
          "nodeType": "list-item",
          "content": {
            "text": "23. Second list item.",
            "nodeStyles": {
              "textAlign": "left"
            },
            "styles": {
              "font": [
                {
                  "variation": "DejaVu Sans:n4",
                  "size": "14",
                  "offsets": [
                    {
                      "start": 0,
                      "end": 21
                    }
                  ]
                }
              ]
            }
          }
        },
        {
          "nodeType": "list-item",
          "content": {
            "text": "24. Third list item.",
            "nodeStyles": {
              "textAlign": "left"
            },
            "styles": {
              "font": [
                {
                  "variation": "DejaVu Sans:n4",
                  "size": "14",
                  "offsets": [
                    {
                      "start": 0,
                      "end": 20
                    }
                  ]
                }
              ]
            }
          }
        }
      ]
    })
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
      getTestParagraphModel(),
      getTestListModel()
    ];

    keyHandler = new KeyHandler(document);

    doc = new Document(keyHandler, documentModel);

    doc.render(fakeEditorContainer);
  });

  afterEach(() => {
    dispose(doc);
    removeChildren(fakeEditorContainer);
  });

  describe('graphemes', () => {
    function placeCaret(text, offset) {
      const font = {variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: Array.from(text).length}]};
      const node = doc.nodeFromModel({nodeType: 'paragraph', content: {text, styles: {font: [font]}}});
      doc.insertNodeAt(node, 0);
      const caret = node.getRangeOffsetForOffset(offset);
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      return node;
    }

    it('removes one mark at a time with Backspace', () => {
      for (const [text, base] of [
        ['ב\u05bc\u05b7', 'ב\u05bc'], ['ك\u064e', 'ك'], ['і\u0308', 'і'], ['e\u0301', 'e'], ['1\u0308', '1'],
      ]) {
        const node = placeCaret(text + '!', text.length);
        new RemoveCommand(true).execute(doc);
        expect(node.getContent().getText()).toBe(base + '!');
      }
    });

    it('removes an emoji sequence in one Backspace', () => {
      for (const emoji of ['🇺🇦', '👍🏽', '👨‍👩‍👧‍👦', '1\u20e3']) {
        const node = placeCaret('a' + emoji + 'b', 1 + Array.from(emoji).length);
        new RemoveCommand(true).execute(doc);
        expect(node.getContent().getText()).toBe('ab');
      }
    });

    it('deletes the entire following grapheme without losing the caret position on undo or redo', () => {
      const node = placeCaret('aі\u0308👩🏽‍💻b', 1);
      const command = new RemoveCommand();
      command.execute(doc);
      expect(node.getContent().getText()).toBe('a👩🏽‍💻b');
      command.undo(doc);
      expect(doc.getNodeAt(0).getContent().getText()).toBe('aі\u0308👩🏽‍💻b');
      command.redo(doc);
      expect(doc.getNodeAt(0).getContent().getText()).toBe('a👩🏽‍💻b');
      new RemoveCommand().execute(doc);
      expect(doc.getNodeAt(0).getContent().getText()).toBe('ab');
    });

    it('uses the list item offset for the grapheme and the list offset for removal', () => {
      const list = doc.getNodeAt(1);
      const item = list.getChildNodeAt(1).getChildNodeAt(0);
      const text = item.getContent().getText();
      const offset = list.getChildNodeAt(0).getLength() + 1;
      item.insertContentAt(new Content('🇺🇦', {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 2}]}],
      }), 0);
      const caret = list.getRangeOffsetForOffset(offset);
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      new RemoveCommand().execute(doc);
      expect(item.getContent().getText()).toBe(text);
    });

    it('backspaces over a flag at a wrap without turning the list item into a paragraph', () => {
      const list = doc.getNodeAt(1);
      const item = list.getChildNodeAt(0);
      const flags = '🇺🇦'.repeat(100);
      const text = item.getContent().getText();
      item.insertContentAt(new Content(flags, {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 200}]}],
      }), 0);
      const caret = list.getRangeOffsetForOffset(item.getChildAt(0).getContent().getLength());
      expect(caret.getNodeOffsetInfo().getLineIndex()).toBe(1);
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      new RemoveCommand(true).execute(doc);
      expect(doc.getNodeAt(1)).toBe(list);
      expect(item.getContent().getText()).toBe('🇺🇦'.repeat(99) + text);
    });
  });

  describe('removing selected list items', () => {
    function model(text, nodeType = 'paragraph') {
      if (Array.isArray(text)) {
        return {nodeType: 'list', childNodes: text.map(item => model(item, 'list-item'))};
      }
      const font = {variation: 'Liberation Sans:n4', size: 12};
      if (!text) {
        return {nodeType, content: {text, styles: {}, defaultStyles: {font}}};
      }
      font.offsets = [{start: 0, end: text.length}];
      return {nodeType, content: {text, styles: {font: [font]}}};
    }

    function selectItems(items, from, to) {
      const list = doc.nodeFromModel(model(items));
      doc.replaceNode(doc.getNodeAt(1), list);
      doc.getSelection().setAndUpdateSelection(
          new Range(list.getRangeOffsetForOffset(from), list.getRangeOffsetForOffset(to)));
    }

    function text(node) {
      return node.childNodes ? node.childNodes.map(text) : node.content.text;
    }

    async function checkAcrossNodes(command, first, from, last, to, expected) {
      const top = doc.nodeFromModel(model(first));
      const bottom = doc.nodeFromModel(model(last));
      doc.replaceNode(doc.getNodeAt(0), top);
      doc.replaceNode(doc.getNodeAt(1), bottom);
      const start = top.getRangeOffsetForOffset(from);
      const end = bottom.getRangeOffsetForOffset(to);
      doc.getSelection().setAndUpdateSelection(new Range(start, end));
      const models = () => Array.from({length: doc.getNodeCount()}, (_, i) => doc.getNodeAt(i).toModel());
      const before = models();
      const commands = doc.getCommandManager();
      commands.executeCommand(command);
      await waitFor(() => !commands.executionInProgress());
      const after = models();
      expect(after.map(text)).toEqual(expected);
      commands.undo();
      await waitFor(() => !commands.executionInProgress());
      expect(models()).toEqual(before);
      commands.redo();
      await waitFor(() => !commands.executionInProgress());
      expect(models()).toEqual(after);
    }

    it.each([
      ['a paragraph into a list', 'Top', 0, ['A', 'B', 'C'], 3, ['X', ['C']]],
      ['a list into a paragraph', ['A', 'B'], 2, 'End', 3, [['A', 'X']]],
      ['a list into part of a paragraph', ['A', 'B'], 2, 'End', 1, [['A', 'Xnd']]],
      ['a whole item into part of another list', ['A', 'B'], 2, ['CD', 'E'], 1, [['A', 'XD', 'E']]],
      ['part of an item into another list', ['AB'], 1, ['C', 'E'], 1, [['AX', 'E']]],
    ])('replaces text from %s without joining adjacent items', (_, first, from, last, to, expected) =>
      checkAcrossNodes(new InsertTextCommand('X'), first, from, last, to, expected));

    it.each([
      ['a paragraph into a list', 'Top', 1, ['A', 'B', 'C'], 3, ['T', ['C']]],
      ['a list into part of a paragraph', ['A', 'B'], 2, 'End', 1, [['A', 'nd']]],
      ['whole items in two lists', ['A', 'B'], 2, ['C', 'D'], 1, [['A', 'D']]],
      ['the end of the first list', ['A', 'B'], 2, ['CD', 'E'], 1, [['A', 'D', 'E']]],
      ['the start of the second list', ['AB'], 1, ['C', 'E'], 1, [['A', 'E']]],
      ['the entire second list', ['A', 'B'], 2, ['C'], 1, [['A']]],
      ['parts of both items', ['AB'], 1, ['CD'], 1, [['AD']]],
    ])('deletes across %s without taking neighbouring text', (_, first, from, last, to, expected) =>
      checkAcrossNodes(new RemoveCommand(), first, from, last, to, expected));

    it.each([
      ['a paragraph into a list', 'Top', 1, ['A', 'B', 'C'], 3, ['T', '', ['C']]],
      ['a list into part of a paragraph', ['A', 'B'], 2, 'End', 1, [['A', '', 'nd']]],
      ['a list through a whole paragraph', ['A', 'B'], 2, 'End', 3, [['A', '', '']]],
      ['one list into another', ['A', 'B'], 2, ['C', 'D'], 1, [['A', '', '', 'D']]],
    ])('inserts a break across %s without taking neighbouring text', (_, first, from, last, to, expected) =>
      checkAcrossNodes(new ReturnCommand(), first, from, last, to, expected));

    it.each([
      ['Backspace', 3, 3, true],
      ['Delete', 2, 2, false],
      ['Delete over a selection', 2, 3, false],
      ['Backspace over a backward selection', 3, 2, true],
    ])('%s leaves the caret in the cleared nested item', (_, from, to, backspace) => {
      selectItems(['A', ['B'], 'C'], from, to);
      const before = doc.getNodeAt(1).toModel();
      const command = new RemoveCommand(backspace);
      const check = () => {
        const list = doc.getNodeAt(1);
        expect(text(list.toModel())).toEqual(['A', [''], 'C']);
        const range = doc.getSelection().getSelectionRange();
        expect(range.isCollapsed()).toBe(true);
        const caret = range.getStartRangeOffset().getNodeOffsetInfo();
        expect(caret.getNode()).toBe(list.getChildNodeAt(1).getChildNodeAt(0));
        expect(caret.getNodeOffset()).toBe(0);
      };
      command.execute(doc);
      check();
      command.undo(doc);
      expect(doc.getNodeAt(1).toModel()).toEqual(before);
      command.redo(doc);
      check();
    });

    it.each([
      ['the only item in a sublist', ['A', [''], 'C'], 2, ['A', 'C']],
      ['the last of two nested items', ['A', ['B', ''], 'C'], 4, ['A', ['B'], 'C']],
      ['an item before a sublist', ['A', '', ['C']], 2, ['A', ['C']]],
    ])('deletes %s when empty without changing the depth of the next item', (_, items, offset, expected) => {
      selectItems(items, offset, offset);
      new RemoveCommand().execute(doc);
      expect(text(doc.getNodeAt(1).toModel())).toEqual(expected);
    });

    it('keeps the last empty item ready for typing after deleting the empty sublist above it', () => {
      selectItems(['A', [''], ''], 2, 2);
      const before = doc.getNodeAt(1).toModel();
      const command = new RemoveCommand();
      command.execute(doc);
      const after = doc.getNodeAt(1).toModel();
      expect(text(after)).toEqual(['A', '']);
      command.undo(doc);
      expect(doc.getNodeAt(1).toModel()).toEqual(before);
      command.redo(doc);
      expect(doc.getNodeAt(1).toModel()).toEqual(after);

      new InsertTextCommand('X').execute(doc);
      expect(text(doc.getNodeAt(1).toModel())).toEqual(['A', 'X']);
    });

    it('keeps the first item nested when replacing through part of a later item', () => {
      selectItems(['A', ['B'], 'CD'], 2, 5);
      RemoveCommand.forReplacement().execute(doc);
      const list = doc.getNodeAt(1);
      expect(list.getChildCount()).toBe(2);
      expect(list.getChildNodeAt(1)).toBeInstanceOf(List);
      expect(list.getChildNodeAt(1).toPlainText()).toBe('D');
    });

    it.each([
      ['in the middle', ['A', 'B', 'C', 'D'], 2, 5, ['A', '', 'D']],
      ['backward at the end', ['A', 'B', 'C'], 5, 2, ['A', '']],
      ['up to a partial item', ['A', 'B', 'CD'], 2, 5, ['A', 'D']],
    ])('leaves the insertion point for a replacement %s', (_, items, from, to, expected) => {
      selectItems(items, from, to);
      const before = doc.getNodeAt(1).toModel();
      const command = RemoveCommand.forReplacement();
      const check = () => {
        const list = doc.getNodeAt(1);
        expect(list.toModel().childNodes.map(item => item.content.text)).toEqual(expected);
        const caret = doc.getSelection().getSelectionRange().getStartRangeOffset().getNodeOffsetInfo();
        expect(caret.getNode()).toBe(list.getChildNodeAt(1));
        expect(caret.getNodeOffset()).toBe(0);
      };
      command.execute(doc);
      check();
      command.undo(doc);
      expect(doc.getNodeAt(1).toModel()).toEqual(before);
      command.redo(doc);
      check();
    });

    it('keeps the first item at its depth when replacing a whole nested list', () => {
      const list = doc.getNodeAt(1);
      const nested = list.getChildNodeAt(1);
      const start = list.getChildNodeAt(0).getLength() + 1;
      const end = start + nested.getLength();
      doc.getSelection().setAndUpdateSelection(
          new Range(list.getRangeOffsetForOffset(start), list.getRangeOffsetForOffset(end)));
      RemoveCommand.forReplacement().execute(doc);
      expect(list.getChildNodeAt(1)).toBeInstanceOf(List);
      expect(nested.getChildCount()).toBe(1);
      expect(nested.getLength()).toBe(0);
    });

    it('removes the items themselves when there is no replacement', () => {
      selectItems(['A', 'B', 'C', 'D'], 2, 5);
      new RemoveCommand().execute(doc);
      expect(doc.getNodeAt(1).toModel().childNodes.map(item => item.content.text)).toEqual(['A', 'D']);
    });

    it('keeps the empty item on redo after a cancelled composition', () => {
      selectItems(['A', 'B', 'C', 'D'], 2, 5);
      const command = RemoveCommand.forReplacement();
      command.execute(doc);
      command.finishReplacement(false);
      command.undo(doc);
      command.redo(doc);
      expect(doc.getNodeAt(1).toModel().childNodes.map(item => item.content.text)).toEqual(['A', '', 'D']);
    });
  });

  describe('test execute', () => {
    it('should split list node and extract first item', async () => {
      const commandManager = doc.getCommandManager();
      const list = doc.getNodeAt(1);
      const startRangeOffset = /** @type {!RangeOffset} */(list.getRangeOffsetForOffset(20));
      const endRangeOffset = /** @type {!RangeOffset} */(list.getRangeOffsetForOffset(20));
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new RemoveCommand(true));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      const secondNode = doc.getNodeAt(1);
      const thirdNode = doc.getNodeAt(2);
      const fourthNode = doc.getNodeAt(3);

      expect(secondNode instanceof List).toBe(true);
      expect(thirdNode instanceof Paragraph).toBe(true);
      expect(fourthNode instanceof List).toBe(true);
      expect(secondNode.getLength()).toEqual(19);
    });

    it('should merge active node to node above', async () => {
      const commandManager = doc.getCommandManager();
      const secondNode = doc.nodeFromModel(getTestParagraphModel());
      doc.insertNodeAt(secondNode, 1);

      const startRangeOffset = /** @type {!RangeOffset} */(secondNode.getRangeOffsetForOffset(0));
      const endRangeOffset = /** @type {!RangeOffset} */(secondNode.getRangeOffsetForOffset(0));
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new RemoveCommand(true));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      const firstNode = doc.getNodeAt(0);
      expect(firstNode.getLength()).toEqual(2416);
      expect(doc.getNodeAt(1) instanceof List).toBe(true);
    });

    it('should remove one content item back', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0);
      const startRangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(10));
      const endRangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(10));
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new RemoveCommand(true));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(firstNode.getLength()).toEqual(1207);
      expect(firstNode.getContent().getText().startsWith('Lorem ipsm')).toBe(true);
    });

    it('should merge active node to node below', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0);
      const secondNode = doc.nodeFromModel(getTestParagraphModel());
      doc.insertNodeAt(secondNode, 1);

      const startRangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(1208));
      const endRangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(1208));
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new RemoveCommand());

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(firstNode.getLength()).toEqual(2416);
      expect(secondNode.isInDocument()).toBe(false);
      expect(doc.getNodeAt(1) instanceof List).toBe(true);
    });

    it('restores a list only once after Delete joins its first item to the preceding paragraph', () => {
      const models = () => Array.from({length: doc.getNodeCount()}, (_, i) => doc.getNodeAt(i).toModel());
      const before = models();
      const paragraph = doc.getNodeAt(0);
      const end = paragraph.getRangeOffsetForOffset(paragraph.getLength());
      doc.getSelection().setAndUpdateSelection(new Range(end, end));
      const command = new RemoveCommand();

      command.execute(doc);
      expect(paragraph.getContent().getText()).toMatch(/1\. First list item\.$/);
      const joined = models();
      command.undo(doc);
      expect(models()).toEqual(before);
      command.redo(doc);
      expect(models()).toEqual(joined);
      command.undo(doc);
      expect(models()).toEqual(before);
    });

    it('should remove one content item forward', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0);
      const startRangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(10));
      const endRangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(10));
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new RemoveCommand());

      await waitFor(() => !commandManager.executionInProgress());
      expect(firstNode.getLength()).toEqual(1207);
      expect(firstNode.getContent().getText().startsWith('Lorem ipsu dolor')).toBe(true);
    });

    it('removes the whole range even if the caret moves before redo', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0);
      const secondNode = doc.nodeFromModel(getTestParagraphModel());
      const thirdNode = doc.nodeFromModel(getTestParagraphModel());
      doc.insertNodeAt(secondNode, 1);
      doc.insertNodeAt(thirdNode, 2);
      const startRangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(700));
      const endRangeOffset = /** @type {!RangeOffset} */(thirdNode.getRangeOffsetForOffset(100));
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new RemoveCommand());

      await waitFor(() => !commandManager.executionInProgress());
      expect(firstNode.getLength()).toEqual(1808);
      expect(secondNode.isInDocument()).toBe(false);
      expect(doc.getNodeAt(1) instanceof List).toBe(true);

      commandManager.undo();
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeCount()).toBe(4);

      const caret = doc.getNodeAt(0).getRangeOffsetForOffset(0);
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      commandManager.redo();
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeCount()).toBe(2);
      expect(doc.getNodeAt(0).getLength()).toBe(1808);
      expect(doc.getNodeAt(1) instanceof List).toBe(true);
    });
  });

  describe('test undo', () => {
    it('should restore removed content', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0);
      const secondNode = doc.getNodeAt(1);
      const startRangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(0));
      const endRangeOffset = /** @type {!RangeOffset} */(secondNode.getRangeOffsetForOffset(secondNode.getLength()));
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new RemoveCommand());
      commandManager.undo();

      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getDocumentContent().getNodeCount()).toEqual(2);
      expect(doc.getNodeAt(0).getLength()).toEqual(1208);
      expect(doc.getNodeAt(1).getLength()).toEqual(799);
    });
  });

  describe('test redo', () => {
    it('should redo content removal', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0);
      const secondNode = doc.getNodeAt(1);
      const startRangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(0));
      const endRangeOffset = /** @type {!RangeOffset} */(secondNode.getRangeOffsetForOffset(secondNode.getLength()));
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new RemoveCommand());
      commandManager.undo();
      commandManager.redo();

      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getDocumentContent().getNodeCount()).toEqual(1);
      expect(doc.getNodeAt(0).getLength()).toEqual(0);
    });
  });
});

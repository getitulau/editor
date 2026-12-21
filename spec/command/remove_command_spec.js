// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/remove_command.js.
 */
import {BranchNodeModel, DocumentModel, NodeModel} from '../../src/typedefs.ts';
import {Content} from '../../src/content/content.ts';
import {Document} from '../../src/document/document.js';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {List} from '../../src/content/list.ts';
import {Paragraph} from '../../src/content/paragraph.ts';
import {Range} from '../../src/range/range.ts';
import {RemoveCommand} from '../../src/command/remove_command.js';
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

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/return_command.ts.
 */
import {BranchNodeModel, DocumentModel, NodeModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {ListItem} from '../../src/content/list_item.ts';
import {List} from '../../src/content/list.ts';
import {Paragraph} from '../../src/content/paragraph.ts';
import {Range} from '../../src/range/range.ts';
import {ReturnCommand} from '../../src/command/return_command.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.js';
import {KeyHandler} from '../../src/events/key_handler.ts';

describe('ReturnCommand', () => {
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

  describe('test execute', () => {
    it('should execute RemoveCommand', async () => {
      const commandManager = doc.getCommandManager();
      const leadNode = doc.getNodeAt(0);
      const startRangeOffset = /** @type {!RangeOffset} */(leadNode.getRangeOffsetForOffset(100));
      const endRangeOffset = /** @type {!RangeOffset} */(leadNode.getRangeOffsetForOffset(500));
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new ReturnCommand());

      await waitFor(() => !commandManager.executionInProgress());
      const firstNode = doc.getNodeAt(0);
      const secondNode = doc.getNodeAt(1);
      expect(firstNode.getLength()).toEqual(100);
      expect(secondNode.getLength()).toEqual(708);
    });

    it('should split leaf node', async () => {
      const commandManager = doc.getCommandManager();
      const leadNode = doc.getNodeAt(0);
      const startRangeOffset = /** @type {!RangeOffset} */(leadNode.getRangeOffsetForOffset(500));
      const endRangeOffset = /** @type {!RangeOffset} */(leadNode.getRangeOffsetForOffset(500));
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new ReturnCommand());

      await waitFor(() => !commandManager.executionInProgress());
      const firstNode = doc.getNodeAt(0);
      const secondNode = doc.getNodeAt(1);
      expect(firstNode.getLength()).toEqual(500);
      expect(secondNode.getLength()).toEqual(708);
    });

    it('should split current list item', async () => {
      const selection = doc.getSelection();
      const commandManager = doc.getCommandManager();
      const branchNode = doc.getNodeAt(1);
      const startRangeOffset = /** @type {!RangeOffset} */(branchNode.getRangeOffsetForOffset(500));
      const endRangeOffset = /** @type {!RangeOffset} */(branchNode.getRangeOffsetForOffset(500));
      const originLine = startRangeOffset.getNodeOffsetInfo().getLine();
      selection.setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new ReturnCommand());

      await waitFor(() => !commandManager.executionInProgress());
      expect(branchNode.getLength()).toEqual(800);
      expect(selection.getSelectionRange().getStartRangeOffset().getNodeOffsetInfo().getLine()).not.toEqual(originLine);
    });

    it('splits a fully selected nested item at its own depth, including on redo', async () => {
      const commands = doc.getCommandManager();
      const list = doc.getNodeAt(1);
      const before = list.toModel();
      const sublist = list.getChildNodeAt(1);
      const start = list.getChildNodeAt(0).getLength() + 1;
      const end = start + sublist.getChildNodeAt(0).getLength();
      const selection = doc.getSelection();
      selection.setAndUpdateSelection(
          new Range(list.getRangeOffsetForOffset(end), list.getRangeOffsetForOffset(start)));

      const check = () => {
        const nested = doc.getNodeAt(1).getChildNodeAt(1);
        expect(nested).toBeInstanceOf(List);
        expect(nested.getChildNodeAt(0).getLength()).toBe(0);
        expect(nested.getChildNodeAt(1).getLength()).toBe(0);
        const caret = selection.getSelectionRange().getStartRangeOffset().getNodeOffsetInfo();
        expect(caret.getNode()).toBe(nested.getChildNodeAt(1));
      };
      commands.executeCommand(new ReturnCommand());
      await waitFor(() => !commands.executionInProgress());
      check();
      commands.undo();
      await waitFor(() => !commands.executionInProgress());
      expect(doc.getNodeAt(1).toModel()).toEqual(before);
      commands.redo();
      await waitFor(() => !commands.executionInProgress());
      check();
    });

    function placeCaretInEmptyNestedItem() {
      const list = doc.getNodeAt(1);
      list.getChildNodeAt(1).getChildNodeAt(0).removeAt(0);
      const caret = list.getRangeOffsetForOffset(list.getChildNodeAt(0).getLength() + 1);
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      return list;
    }

    it('moves an already empty item out one level', async () => {
      const commandManager = doc.getCommandManager();
      const list = placeCaretInEmptyNestedItem();

      commandManager.executeCommand(new ReturnCommand());

      await waitFor(() => !commandManager.executionInProgress());
      const updatedListItem = doc.getSelection().getSelectionRange().getStartRangeOffset().getNode();

      expect(updatedListItem instanceof ListItem).toBe(true);
      expect(updatedListItem.getParent()).toBe(list);
    });

    it('leaves the list on the next Enter in the empty item', async () => {
      const commandManager = doc.getCommandManager();
      const list = placeCaretInEmptyNestedItem();

      commandManager.executeCommand(new ReturnCommand());
      commandManager.executeCommand(new ReturnCommand());

      await waitFor(() => !commandManager.executionInProgress());
      const extractedNode = doc.getNodeAt(2);
      const extractedList = doc.getNodeAt(3);
      expect(list.getLength()).toEqual(19);
      expect(extractedNode instanceof Paragraph).toBe(true);
      expect(extractedNode.getLength()).toEqual(0);
      expect(extractedList instanceof List).toBe(true);
      expect(extractedList.getLength()).toEqual(759);
    });
  });

  describe('test undo', () => {
    it('should revert leaf node split', async () => {
      const commandManager = doc.getCommandManager();
      const leadNode = doc.getNodeAt(0);
      const startRangeOffset = /** @type {!RangeOffset} */(leadNode.getRangeOffsetForOffset(500));
      const endRangeOffset = /** @type {!RangeOffset} */(leadNode.getRangeOffsetForOffset(500));
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new ReturnCommand());
      commandManager.undo();

      await waitFor(() => !commandManager.executionInProgress());
      const firstNode = doc.getNodeAt(0);
      const secondNode = doc.getNodeAt(1);
      expect(firstNode.getLength()).toEqual(1208);
      expect(secondNode instanceof List).toBe(true);
    });
  });

  describe('test redo', () => {
    it('should redo leaf node split', async () => {
      const commandManager = doc.getCommandManager();
      const leadNode = doc.getNodeAt(0);
      const startRangeOffset = /** @type {!RangeOffset} */(leadNode.getRangeOffsetForOffset(500));
      const endRangeOffset = /** @type {!RangeOffset} */(leadNode.getRangeOffsetForOffset(500));
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new ReturnCommand());
      commandManager.undo();
      commandManager.redo();

      await waitFor(() => !commandManager.executionInProgress());
      const firstNode = doc.getNodeAt(0);
      const secondNode = doc.getNodeAt(1);
      expect(firstNode.getLength()).toEqual(500);
      expect(secondNode.getLength()).toEqual(708);
    });
  });
});

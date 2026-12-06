// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/document/document.js: a document rendered into
 * the editor's scroll container.
 */
import {createElement} from '../src/utils/dom.js';
import {setStyle} from '../src/utils/style.js';
import {unsafeClone} from '../src/utils/object.js';
import {dispose} from '../src/utils/disposable.js';
import {DocumentModel, NodeModel} from '../src/typedefs.js';
import {Document} from '../src/document/document.js';
import {EditorRenderer} from '../src/editor_renderer.js';
import {Range} from '../src/range/range.js';
import {KeyHandler} from '../src/events/key_handler.js';


describe('Document', () => {
  const contentJson =
      /** @type {!NodeModel} */
      (Object.assign(new NodeModel, {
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
          }
        }
      }));
  const documentModel = new DocumentModel();
  documentModel.content = [
      unsafeClone(contentJson),
      unsafeClone(contentJson),
  ];
  let fakeEditorContainer = createElement('div');
  /** @type {!Document} */
  let doc;

  /** @type {!KeyHandler} */
  let keyHandler;

  beforeEach(() => {
    keyHandler = new KeyHandler(document);
    doc = new Document(keyHandler, documentModel);
    let documentDefaultStylesheets = {
      'width': '500px'
    };

    setStyle(fakeEditorContainer, documentDefaultStylesheets);
    fakeEditorContainer.id = EditorRenderer.EDITOR_CONTENT_ID;

    document.body.appendChild(fakeEditorContainer);
    doc.render(fakeEditorContainer);
  });

  afterEach(() => {
    dispose(doc);
  });

  afterAll(() => {
    document.body.removeChild(fakeEditorContainer);
  });

  describe('Document initialization', () => {
    it('should initialize', () => {
      expect(doc.isInDocument()).toBeTruthy();
    });
  });
});

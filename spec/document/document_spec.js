// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/document/document.js: a document rendered into
 * the editor's scroll container.
 */
import {createElement} from '../../src/utils/dom.ts';
import {setStyle} from '../../src/utils/style.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {DocumentModel, NodeModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.js';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';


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
  documentModel.content = [contentJson, contentJson];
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

    it('releases the document and selection on disposal and follows the next document', () => {
      const styles = doc.getRuntimeTextStylesConfiguration();
      expect(styles.getDocument()).toBe(doc);
      expect(styles.getSelection()).toBe(doc.getSelection());
      expect(styles.getDocumentSettings()).toBe(doc.getDocumentSettings());

      dispose(doc);
      expect(styles.getDocument()).toBeNull();
      expect(styles.getSelection()).toBeNull();
      expect(styles.getDocumentSettings()).toBeUndefined();

      doc = new Document(new KeyHandler(document));
      doc.render(fakeEditorContainer);
      expect(styles.getDocument()).toBe(doc);
      expect(styles.getSelection()).toBe(doc.getSelection());
      expect(styles.getDocumentSettings()).toBe(doc.getDocumentSettings());
    });
  });

  describe('Models', () => {
    it('keeps the styles of a list and its empty item independent of the model', () => {
      const defaultStyles = {font: {variation: 'Liberation Sans:n4', size: 12}};
      const item = {nodeType: 'list-item', content: {text: '', styles: {}, nodeStyles: {}, defaultStyles}};
      const model = {nodeType: 'list', nodeStyles: {}, childNodes: [item]};
      const original = structuredClone(model);
      const list = doc.nodeFromModel(model);
      doc.appendNode(list);
      const content = list.getChildNodeAt(0).getContent();
      content.addTextStyle('underline', {});

      expect(content.getDefaultStyles().underline).toEqual({});
      expect(model).toEqual(original);
    });

    it('should save a nested list\'s indent of 0, so the list loads with it again', () => {
      const item = (text) => ({
        'nodeType': 'list-item',
        'content': {
          'text': text,
          'styles': {
            'font': [{'variation': 'Liberation Sans:n4', 'size': 12, 'offsets': [{'start': 0, 'end': text.length}]}],
          },
        },
      });
      const load = (listModel) => {
        dispose(doc);
        keyHandler = new KeyHandler(document);
        doc = new Document(keyHandler, Object.assign(new DocumentModel(), {'content': [listModel]}));
        doc.render(fakeEditorContainer);
        return doc.getNodeAt(0);
      };

      const saved = load({
        'nodeType': 'list',
        'childNodes': [
          item('Lorem'),
          {'nodeType': 'list', 'nodeStyles': {'indent': 0}, 'childNodes': [item('ipsum')]},
        ],
      }).toModel();

      expect(saved.childNodes[1].nodeStyles).toEqual({'indent': 0});
      expect(load(saved).getChildNodeAt(1).getBranchNodeStyles().indent).toBe(0);
    });
  });
});

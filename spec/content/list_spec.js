// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/content/list.js and src/content/list_item.js.
 */
import {Content} from '../../src/content/content.js';
import {ListItemWrapper} from '../fixtures/list_item_wrapper.js';
import {ListItem} from '../../src/content/list_item.js';
import {ListWrapper} from '../fixtures/list_wrapper.js';
import {List} from '../../src/content/list.js';
import {Paragraph} from '../../src/content/paragraph.js';
import {Range} from '../../src/range/range.js';
import {setStyle} from '../../src/utils/style.js';
import {unsafeClone} from '../../src/utils/object.js';
import {dispose} from '../../src/utils/disposable.js';
import {Component} from '../../src/ui/component.js';


describe('List', () => {
  const fakeParentComponent = new Component();
  const shortText = '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.';
  const longText =
      'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' +
      'Integer in urna pharetra, ultrices justo quis, molestie massa. ' +
      'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum augue ' +
      'convallis. Etiam et feugiat ante. Vestibulum ante ipsum primis in ' +
      'faucibus orci luctus et ultrices posuere cubilia Curae; Morbi ' +
      'consequat viverra neque, vel varius neque pharetra at. Fusce leo ' +
      'nunc. Cras aliquet eros ligula, id mattis velit eleifend eget.';
  const shortTextStyles = {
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
  const longTextStyles = {
    backgroundColor: [{
      color: '#FF4000',
      offsets: [{start: 0, end: 441}]
    }],
    font: [{
      'variation': 'liberation sans:n4',
      'size': '14',
      offsets: [{start: 0, end: 441}]
    }]
  };

  function getShortTextContent() {
    return new Content(shortText, unsafeClone(shortTextStyles));
  }

  function getLongTextContent() {
    return new Content(longText, unsafeClone(longTextStyles));
  }

  function getEmptyContent() {
    return new Content('', {});
  }

  beforeAll(() => {
    fakeParentComponent.render(document.body);
    const fakeParentElement = fakeParentComponent.getElement();

    let documentDefaultStylesheets = {
      'width': '500px'
    };
    setStyle(fakeParentElement, documentDefaultStylesheets);
  });

  afterAll(() => {
    document.body.removeChild(fakeParentComponent.getElement());
    dispose(fakeParentComponent);
  });

  describe('Create component', () => {
    it('should instantiate empty', () => {
      const list = new ListWrapper();
      fakeParentComponent.addChild(list, true);

      expect(list.isSingleChildNode()).toBe(false);
      expect(list.isInDocument()).toBe(true);
      expect(list.getElement().parentElement).toEqual(fakeParentComponent.getElement());

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });

    it('should create with single list item', () => {
      const list = new ListWrapper([
          new ListItemWrapper(getShortTextContent())
      ]);
      fakeParentComponent.addChild(list, true);

      expect(list.isSingleChildNode()).toBe(true);
      expect(list.isInDocument()).toBe(true);
      expect(list.getElement().parentElement).toEqual(fakeParentComponent.getElement());

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });

    it('should create with several list items', () => {
      const list = new ListWrapper([
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getLongTextContent()),
      ]);
      fakeParentComponent.addChild(list, true);

      expect(list.isSingleChildNode()).toBe(false);
      expect(list.getChildCount()).toEqual(4);
      expect(list.getChildAt(3).getChildCount() > 1).toBe(true);
      expect(list.isInDocument()).toBe(true);
      expect(list.getElement().parentElement).toEqual(fakeParentComponent.getElement());

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });
  });

  describe('New line', () => {
    it('should create new line by splitting line content', () => {
      const list = new ListWrapper([
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent())
      ]);
      fakeParentComponent.addChild(list, true);
      list.newLine(list.getRangeOffsetForOffset(15).getNodeOffsetInfo());

      expect(list.getChildCount()).toEqual(4);
      expect(list.getChildAt(0).getLength()).toEqual(15);
      expect(list.getChildAt(1).getLength()).toEqual(15);

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });

    it('should create new empty line below', () => {
      const list = new ListWrapper([
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent())
      ]);
      fakeParentComponent.addChild(list, true);
      list.newLine(list.getRangeOffsetForOffset(30).getNodeOffsetInfo());

      expect(list.getChildCount()).toEqual(4);
      expect(list.getChildAt(0).getLength()).toEqual(30);
      expect(list.getChildAt(1).getLength()).toEqual(0);

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });
  });

  describe('Remove at', () => {
    it('should remove content inside single line', () => {
      const list = new ListWrapper([
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getLongTextContent()),
      ]);
      fakeParentComponent.addChild(list, true);

      const currentSelection =
          new Range(list.getRangeOffsetForOffset(20, true), list.getRangeOffsetForOffset(25, true));
      list.removeAt(20, 25, currentSelection);

      expect(list.getChildAt(0).getLength()).toEqual(25);
      expect(list.getChildAt(1).getLength()).toEqual(30);
      expect(list.getChildCount()).toEqual(4);

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });

    it('should remove content and merge two lines', () => {
      const list = new ListWrapper([
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getLongTextContent()),
      ]);
      fakeParentComponent.addChild(list, true);

      const currentSelection =
          new Range(list.getRangeOffsetForOffset(15, true), list.getRangeOffsetForOffset(45, true));
      list.removeAt(15, 45, currentSelection);

      expect(list.getChildAt(0).getLength()).toEqual(31);
      expect(list.getChildAt(0).getContent().getText()).toEqual('𐐀Lorem 𝌆iPsum DDOLOR 𝌆sit amet.');
      expect(list.getChildCount()).toEqual(3);

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });

    it('should delete only item content if only one of the list item is selected', () => {
      const list = new ListWrapper([
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getLongTextContent()),
      ]);
      fakeParentComponent.addChild(list, true);

      const currentSelection =
          new Range(list.getRangeOffsetForOffset(31, true), list.getRangeOffsetForOffset(61, true));
      list.removeAt(31, 61, currentSelection);

      expect(list.getChildAt(0).getLength()).toEqual(30);
      expect(list.getChildAt(1).getLength()).toEqual(0);
      expect(list.getChildCount()).toEqual(4);

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });

    it('should remove few lines in the selection', () => {
      const list = new ListWrapper([
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getLongTextContent()),
      ]);
      fakeParentComponent.addChild(list, true);

      const currentSelection =
          new Range(list.getRangeOffsetForOffset(15, true), list.getRangeOffsetForOffset(75, true));
      list.removeAt(15, 75, currentSelection);

      expect(list.getChildNodeAt(0).getContent().getText()).toEqual('𐐀Lorem 𝌆iPsum D DOLOR 𝌆sit amet.');
      expect(list.getChildCount()).toEqual(2);

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });
  });

  describe('Increase indentation', () => {
    it('should increase indent for 2 and 3 list items', () => {
      const list = new ListWrapper([
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getLongTextContent()),
      ]);
      fakeParentComponent.addChild(list, true);

      expect(list.increaseIndent(31, 65)).toEqual(true);
      expect(list.getChildCount()).toEqual(3);
      expect(list.getChildNodeAt(1) instanceof List).toBeTruthy();
      expect(list.getChildNodeAt(1).getChildCount()).toEqual(2);

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });

    it('should increase indent if selection started not from the line start', () => {
      const list = new ListWrapper([
        new ListWrapper([
          new ListItemWrapper(getShortTextContent()),
          new ListItemWrapper(getShortTextContent()),
          new ListItemWrapper(getShortTextContent()),
          new ListItemWrapper(getLongTextContent()),
        ])
      ]);
      fakeParentComponent.addChild(list, true);

      expect(list.increaseIndent(32, 65)).toEqual(true);
      expect(list.getChildNodeAt(0).getChildCount()).toEqual(3);

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });

    it('should merge two lists if list item updated between', () => {
      const list = new ListWrapper([
        new ListWrapper([
            new ListItemWrapper(getShortTextContent())
        ]),
        new ListItemWrapper(getShortTextContent()),
        new ListWrapper([
            new ListItemWrapper(getShortTextContent())
        ]),
        new ListItemWrapper(getShortTextContent()),
      ]);
      fakeParentComponent.addChild(list, true);

      expect(list.increaseIndent(31, 31)).toEqual(true);
      expect(list.getChildCount()).toEqual(2);
      expect(list.getChildNodeAt(0).getChildCount()).toEqual(3);

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });

    it('should move list item to the node below of item', () => {
      const list = new ListWrapper([
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListWrapper([
          new ListItemWrapper(getShortTextContent())
        ]),
        new ListItemWrapper(getShortTextContent()),
      ]);
      fakeParentComponent.addChild(list, true);

      expect(list.increaseIndent(31, 31)).toEqual(true);
      expect(list.getChildCount()).toEqual(3);
      expect(list.getChildNodeAt(1).getChildCount()).toEqual(2);

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });
  });

  describe('Decrease indentation', () => {
    it('should move item before parent', () => {
      const list = new ListWrapper([
        new ListWrapper([
          new ListItemWrapper(getShortTextContent()),
          new ListItemWrapper(getShortTextContent()),
          new ListItemWrapper(getShortTextContent()),
          new ListItemWrapper(getLongTextContent())
        ])
      ]);

      fakeParentComponent.addChild(list, true);
      list.decreaseIndent(0, 0);

      expect(list.getChildCount()).toEqual(2);
      expect(list.getChildNodeAt(0) instanceof ListItem).toBeTruthy();
      expect(list.getChildNodeAt(1) instanceof List).toBeTruthy();

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });

    it('should move item after parent', () => {
      const list = new ListWrapper([
        new ListWrapper([
          new ListItemWrapper(getShortTextContent()),
          new ListItemWrapper(getShortTextContent()),
          new ListItemWrapper(getShortTextContent()),
          new ListItemWrapper(getLongTextContent())
        ])
      ]);

      fakeParentComponent.addChild(list, true);
      list.decreaseIndent(95, 95);

      expect(list.getChildCount()).toEqual(2);
      expect(list.getChildNodeAt(0) instanceof List).toBeTruthy();
      expect(list.getChildNodeAt(1) instanceof ListItem).toBeTruthy();

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });

    it('should split parent list', () => {
      const list = new ListWrapper([
        new ListWrapper([
          new ListItemWrapper(getShortTextContent()),
          new ListItemWrapper(getShortTextContent()),
          new ListItemWrapper(getShortTextContent()),
          new ListItemWrapper(getLongTextContent())
        ])
      ]);

      fakeParentComponent.addChild(list, true);
      list.decreaseIndent(31, 70);

      expect(list.getChildCount()).toEqual(4);
      expect(list.getChildNodeAt(0) instanceof List).toBeTruthy();
      expect(list.getChildNodeAt(1) instanceof ListItem).toBeTruthy();
      expect(list.getChildNodeAt(2) instanceof ListItem).toBeTruthy();
      expect(list.getChildNodeAt(3) instanceof List).toBeTruthy();

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });
  });

  describe('Split', () => {
    it('should split list', () => {
      const list = new ListWrapper([
        new ListWrapper([
          new ListItemWrapper(getShortTextContent()),
          new ListItemWrapper(getShortTextContent()),
          new ListItemWrapper(getShortTextContent()),
          new ListItemWrapper(getLongTextContent())
        ])
      ]);
      fakeParentComponent.addChild(list, true);

      const rangeOffsetInfo = list.getRangeOffsetForOffset(62);
      const splittedNode = /** @type {!List} */ (list.split(rangeOffsetInfo.getNodeOffsetInfo()));
      const innerList = splittedNode.getChildNodeAt(0);

      expect(splittedNode instanceof List).toBeTruthy();
      expect(splittedNode.getChildCount()).toEqual(1);
      expect(innerList.getChildCount()).toEqual(2);
      expect(innerList.getChildNodeAt(0).getContent().getText()).toEqual(shortText);
      expect(innerList.getChildNodeAt(1).getContent().getText()).toEqual(longText);

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });
  });

  describe('Shift line', () => {
    it('should shift the first line', () => {
      const firstListItem = new ListItemWrapper(getShortTextContent());
      const list = new ListWrapper([
        firstListItem,
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getLongTextContent())
      ]);
      fakeParentComponent.addChild(list, true);
      const lineItem = list.shiftLine();

      expect(list.getChildCount()).toEqual(3);
      expect(lineItem).toEqual(firstListItem);

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });
  });

  describe('Remove parent empty list', () => {
    it('should remove empty list', () => {
      const innerList = new ListWrapper([
        new ListItemWrapper(getShortTextContent())
      ]);
      const list = new ListWrapper([
        new ListItemWrapper(getShortTextContent()),
        innerList,
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent())
      ]);
      fakeParentComponent.addChild(list, true);

      expect(innerList.isInDocument()).toBe(true);
      list.decreaseIndent(31, 31);
      expect(innerList.isInDocument()).toBe(false);
      expect(list.getChildNodeAt(1) instanceof ListItem).toBe(true);

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });
  });

  describe('Append text', () => {
    it('should append text to the last list item', () => {
      const list = new ListWrapper([
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent())
      ]);
      fakeParentComponent.addChild(list, true);

      list.appendText(getShortTextContent());

      expect(list.getChildNodeAt(2).getContent().getText()).toEqual(shortText + shortText);

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });
  });

  describe('Extract list items in range', () => {
    it('should extract list items in the beginning of the list', () => {
      const list = new ListWrapper([
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
      ]);
      fakeParentComponent.addChild(list, true);

      const extractedItems = list.extractListItemsInRange(0, 80);

      expect(extractedItems.length).toEqual(4);
      expect(extractedItems[0] instanceof Paragraph).toBe(true);
      expect(extractedItems[1] instanceof Paragraph).toBe(true);
      expect(extractedItems[2] instanceof Paragraph).toBe(true);
      expect(extractedItems[3] instanceof List).toBe(true);
      expect(extractedItems[0].getContent().getText()).toEqual(shortText);
      expect(extractedItems[1].getContent().getText()).toEqual(shortText);
      expect(extractedItems[2].getContent().getText()).toEqual(shortText);
      expect(extractedItems[3].getChildCount()).toEqual(3);
      expect(extractedItems[3].getContent().getText()).toEqual(shortText + shortText + shortText);

      dispose(list);
    });

    it('should extract items in the middle of the list', () => {
      const list = new ListWrapper([
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
      ]);
      fakeParentComponent.addChild(list, true);

      const extractedItems = list.extractListItemsInRange(66, 130);

      expect(extractedItems.length).toEqual(4);
      expect(list.getChildCount()).toEqual(2);
      expect(extractedItems[0] instanceof Paragraph).toBe(true);
      expect(extractedItems[1] instanceof Paragraph).toBe(true);
      expect(extractedItems[2] instanceof Paragraph).toBe(true);
      expect(extractedItems[3] instanceof List).toBe(true);
      expect(extractedItems[3].getChildCount()).toEqual(2);

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });

    it('should extract items in the end of the list', () => {
      const list = new ListWrapper([
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
        new ListItemWrapper(getShortTextContent()),
      ]);
      fakeParentComponent.addChild(list, true);

      const extractedItems = list.extractListItemsInRange(130);

      expect(extractedItems.length).toEqual(3);
      expect(list.getChildCount()).toEqual(4);
      expect(extractedItems[0] instanceof Paragraph).toBe(true);
      expect(extractedItems[1] instanceof Paragraph).toBe(true);

      fakeParentComponent.removeChild(list, true);
      dispose(list);
    });

    it('should extract single item', () => {
      const list = new ListWrapper([
        new ListItemWrapper(getShortTextContent()),
      ]);
      fakeParentComponent.addChild(list, true);

      const extractedItems = list.extractListItemsInRange(0);

      expect(extractedItems.length).toEqual(1);
      expect(list.getChildCount()).toEqual(0);
      expect(extractedItems[0] instanceof Paragraph).toBe(true);

      dispose(list);
    });
  });
});

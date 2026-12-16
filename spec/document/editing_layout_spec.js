// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Random edits, from a fixed seed, on documents of each paper size and in the flow layout. After
 * every edit the lines must stand where a document freshly built from the same models puts them: any change the
 * layout misses shows up as a line out of place. A failure names the seed and the edits that led to it.
 */
import '../helpers.js';
import {BackspaceCommand} from '../../src/command/backspace_command.js';
import {Document} from '../../src/document/document.js';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {FontDetails} from '../../src/fonts/font_details.ts';
import {FontStylesCommand} from '../../src/command/font_styles_command.ts';
import {FontsManager} from '../../src/fonts/fonts_manager.ts';
import {IndentCommand} from '../../src/command/indent_command.ts';
import {InsertContentCommand} from '../../src/command/insert_content_command.js';
import {InsertTextCommand} from '../../src/command/insert_text_command.ts';
import {JustifyCommand} from '../../src/command/justify_command.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {ListCommand} from '../../src/command/list_command.ts';
import {OutdentCommand} from '../../src/command/outdent_command.ts';
import {Range} from '../../src/range/range.ts';
import {setActiveDocumentSettings} from '../../src/document/document_settings.ts';
import {RemoveCommand} from '../../src/command/remove_command.js';
import {ReturnCommand} from '../../src/command/return_command.js';
import {RuntimeTextStylesConfiguration} from '../../src/text/runtime_text_styles_configuration.js';
import {TextAlign} from '../../src/typedefs.ts';
import {dispose} from '../../src/utils/disposable.ts';

const WORDS = ('lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore ' +
    'et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea ' +
    'commodo consequat café naïve 😀 𐐀 supercalifragilisticexpialidocious').split(' ');
const STEPS = 40;
const SEEDS = [1, 2, 3, 4, 5];

/** @return {function(): number} A pseudo-random number generator (mulberry32) from a seed. */
function randomFrom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** @return {!Object} Model of text set in Liberation Sans. */
function sansText(text, size = 12) {
  const length = [...text].length;
  return {
    text,
    nodeStyles: {textAlign: 'left'},
    styles: length ? {font: [{variation: 'Liberation Sans:n4', size, offsets: [{start: 0, end: length}]}]} : {},
    defaultStyles: {font: {variation: 'Liberation Sans:n4', size}},
  };
}

/**
 * @return {!Array<string>} The leaf nodes of a model whose font doesn't cover each character of their text once:
 *     text with no font can't be measured.
 */
function fontGaps(model, path = '') {
  if (model.childNodes) {
    return model.childNodes.flatMap((child, i) => fontGaps(child, `${path}/${i}`));
  }
  const {text, styles} = model.content;
  const covered = new Array([...text].length).fill(0);
  for (const configuration of styles.font ?? []) {
    for (const {start, end} of configuration.offsets) {
      for (let i = start; i < end; i++) {
        covered[i]++;
      }
    }
  }
  const at = covered.findIndex((count) => count !== 1);
  return at < 0 ? [] : [`${path} "${text}" at ${at}: ${JSON.stringify(styles.font)}`];
}

describe('Layout after editing', () => {
  /** @type {!HTMLElement} */
  let container;
  /** @type {!Document} */
  let doc;

  beforeAll(async () => {
    await new Promise((resolve) => FontsManager.getInstance().preloadFonts(resolve));
  });

  afterEach(() => {
    dispose(doc);
    container.remove();
  });

  /** @return {{doc: !Document, container: !HTMLElement}} A document rendered into a new scroll container. */
  function create(settings, content) {
    const element = document.createElement('div');
    element.id = EditorRenderer.EDITOR_CONTENT_ID;
    document.body.appendChild(element);
    const created = new Document(new KeyHandler(document), {title: 'Edits', settings, content});
    created.render(element);
    return {doc: created, container: element};
  }

  /**
   * @return {!Array<string>} Where the column places each line, with its page and text, in order. Lines in the
   *     DOM must also render there.
   */
  function layoutOf(target) {
    const column = target.getNodeAt(0).getParent();
    const columnTop = column.columnElement.getBoundingClientRect().top;
    const lines = [];
    for (let i = 0; i < target.getNodeCount(); i++) {
      // The column's members are private to TypeScript only.
      for (const [line, top] of column.linesInColumn(i)) {
        const placed = column.placements.get(line);
        const text = line.getContent().getText();
        if (!placed) {
          lines.push(`unplaced ${text}`);
          continue;
        }
        lines.push(`${Math.round(top * 2) / 2} p${placed.page} ${text}`);
        const element = line.getElement();
        if (element.isConnected) {
          const rendered = element.getBoundingClientRect().top - columnTop;
          if (Math.abs(rendered - top) > 0.5) {
            lines.push(`renders at ${rendered}, not ${top}: ${text}`);
          }
        }
      }
    }
    return lines;
  }

  /** @return {!Array<string>} The layout of a fresh document built from the models of the current one. */
  function freshLayout(settings) {
    const models = [];
    for (let i = 0; i < doc.getNodeCount(); i++) {
      models.push(doc.getNodeAt(i).toModel());
    }
    // The engine finds its scroll container by id: hide the current one while the fresh document renders.
    container.id = '';
    // The comparison document needs its own styles so that edits still apply to the original selection.
    const styles = vi.spyOn(RuntimeTextStylesConfiguration, 'getInstance')
        .mockReturnValue(new RuntimeTextStylesConfiguration());
    const fresh = create(settings, JSON.parse(JSON.stringify(models)));
    const layout = layoutOf(fresh.doc);
    const pages = fresh.doc.getDocumentContent().getPageCount?.();
    dispose(fresh.doc);
    fresh.container.remove();
    styles.mockRestore();
    container.id = EditorRenderer.EDITOR_CONTENT_ID;
    // A document sets the settings every node reads; put the current one's back.
    setActiveDocumentSettings(doc.getDocumentSettings());
    return {layout, pages};
  }

  /** @return {!RangeOffset} The range offset at an offset of a top-level node, both kept within the document. */
  function offsetAt([index, offset]) {
    const node = doc.getNodeAt(Math.min(index, doc.getNodeCount() - 1));
    return node.getRangeOffsetForOffset(Math.min(offset, node.getLength()));
  }

  /** Selects from one place to another, each a top-level node and an offset in it. */
  function select(from, to = from) {
    doc.getSelection().setAndUpdateSelection(new Range(offsetAt(from), offsetAt(to)));
  }

  /** Runs an edit the way the keyboard and the toolbar do. */
  function run(edit) {
    const commands = doc.getCommandManager();
    const size = (value) => new FontStylesCommand(new FontDetails(null, String(value)));
    if (edit.at) {
      select(edit.at);
    } else if (edit.from) {
      select(edit.from, edit.to);
    }
    switch (edit.do) {
      case 'type': return commands.executeCommand(new InsertTextCommand(edit.text));
      case 'enter': return commands.executeCommand(new ReturnCommand());
      case 'backspace': return commands.executeCommand(new BackspaceCommand());
      case 'delete': return commands.executeCommand(new RemoveCommand());
      case 'list': return commands.executeCommand(new ListCommand());
      case 'indent': return commands.executeCommand(new IndentCommand());
      case 'outdent': return commands.executeCommand(new OutdentCommand());
      case 'size': return commands.executeCommand(size(edit.size));
      case 'align': return commands.executeCommand(new JustifyCommand(edit.align));
      case 'paste': return commands.executeCommand(new InsertContentCommand(JSON.parse(edit.models)));
      case 'undo': return commands.undo();
      case 'redo': return commands.redo();
      case 'leave list':
        // Enter at the end of a list item, then again on the empty item, which leaves the list.
        commands.executeCommand(new ReturnCommand());
        return commands.executeCommand(new ReturnCommand());
      case 'empty size':
        // A new empty paragraph whose size changes before anything is typed in it, and after.
        commands.executeCommand(new ReturnCommand());
        commands.executeCommand(size(edit.size));
        if (edit.text) {
          commands.executeCommand(new InsertTextCommand(edit.text));
          commands.executeCommand(size(edit.then));
        }
        return;
    }
    throw new Error(`Unknown edit ${edit.do}`);
  }

  /** @return {function(): !Object} A source of random edits on the document, from a seed. */
  function randomEdits(seed, content) {
    const random = randomFrom(seed);
    const pick = (array) => array[Math.floor(random() * array.length)];
    const text = (words) => Array.from({length: Math.max(1, Math.floor(words))}, () => pick(WORDS)).join(' ');
    /** @return {!Array<number>} A random place: half the time the start or the end of a node. */
    const place = () => {
      const index = Math.floor(random() * doc.getNodeCount());
      const length = doc.getNodeAt(index).getLength();
      return [index, random() < 0.5 ? (random() < 0.5 ? 0 : length) : Math.floor(random() * (length + 1))];
    };
    // A selection over up to four nodes, so that removing it leaves most of the document.
    const span = () => {
      const from = place();
      const index = Math.min(from[0] + Math.floor(random() * 4), doc.getNodeCount() - 1);
      return {from, to: [index, Math.floor(random() * (doc.getNodeAt(index).getLength() + 1))]};
    };
    /** @return {?Array<number>} The end of a random list item, as a place in its list. */
    const endOfListItem = () => {
      const ends = [];
      for (let i = 0; i < doc.getNodeCount(); i++) {
        const node = doc.getNodeAt(i);
        // A list addresses its items by offsets of its own.
        for (let offset = 0; node.getNodeType() === 'list' && offset <= node.getLength(); offset++) {
          const info = node.getRangeOffsetForOffset(offset).getNodeOffsetInfo();
          if (info.getNodeOffset() === info.getNode().getLength()) {
            ends.push([i, offset]);
          }
        }
      }
      return ends.length ? pick(ends) : null;
    };
    const edits = [
      () => ({do: 'type', at: place(), text: text(1 + random() * 12)}),
      () => ({do: 'enter', at: place()}),
      () => ({do: 'backspace', at: place()}),
      () => ({do: 'delete', at: place()}),
      // Where the last edit left the caret, as typing goes on.
      () => ({do: 'type', text: text(1 + random() * 4)}),
      () => ({do: 'enter'}),
      () => ({do: 'backspace'}),
      () => ({do: 'backspace', ...span()}),
      () => ({do: 'list', ...span()}),
      () => ({do: 'indent', ...span()}),
      () => ({do: 'outdent', ...span()}),
      () => ({do: 'size', ...span(), size: pick([9, 14, 24, 36])}),
      () => ({do: 'size', at: place(), size: pick([9, 24, 48])}),
      () => ({do: 'align', ...span(), align: pick(Object.values(TextAlign))}),
      () => ({do: 'paste', at: place(), models: JSON.stringify([doc.getNodeAt(place()[0]).toModel()])}),
      () => {
        const at = endOfListItem();
        return at ? {do: 'leave list', at} : {do: 'enter', at: place()};
      },
      () => {
        const [index] = place();
        const at = [index, doc.getNodeAt(index).getLength()];
        return random() < 0.5 ? {do: 'empty size', at, size: pick([8, 30, 48])} :
          {do: 'empty size', at, size: pick([8, 30, 48]), text: text(2), then: pick([10, 36])};
      },
      () => ({do: 'undo'}),
      () => ({do: 'redo'}),
    ];
    return () => {
      // Keep the document long enough to have pages.
      if (doc.getNodeCount() < 12) {
        return {do: 'paste', at: place(), models: JSON.stringify(content.slice(0, 8))};
      }
      return pick(edits)();
    };
  }

  /**
   * Renders a document and runs edits on it, checking after each that every leaf node's font covers its text and
   * that the lines stand where a fresh document puts them. A failure lists the edits, which replay() runs again.
   */
  async function check(settings, content, nextEdit, steps) {
    ({doc, container} = create(settings, content));
    const done = [];
    for (let step = 0; step < steps; step++) {
      const edit = nextEdit();
      done.push(edit);
      const message = () => `edits: ${JSON.stringify(done)}`;
      let fresh;
      try {
        run(edit);
        // The column lays out a change once it is done.
        await Promise.resolve();
        const gaps = [];
        for (let i = 0; i < doc.getNodeCount(); i++) {
          gaps.push(...fontGaps(doc.getNodeAt(i).toModel(), String(i)));
        }
        expect(gaps.length, `${gaps.join(' | ')} -- ${message()}`).toBe(0);
        fresh = freshLayout(settings);
        expect(RuntimeTextStylesConfiguration.getInstance().getSelection()).toBe(doc.getSelection());
      } catch (e) {
        throw new Error(`${e.message} -- ${message()}`);
      }
      const current = layoutOf(doc);
      const at = current.findIndex((line, i) => line !== fresh.layout[i]);
      expect(at < 0 ? '' : `line ${at}: ${current[at]} | fresh: ${fresh.layout[at]} | before: ${current[at - 1]}`,
          message()).toBe('');
      expect(doc.getDocumentContent().getPageCount?.(), message()).toBe(fresh.pages);
    }
  }

  /** @return {!Array<!Object>} The document the random edits start from. */
  function randomDocument(seed) {
    const random = randomFrom(seed + 1000);
    const pick = (array) => array[Math.floor(random() * array.length)];
    const text = (words) => Array.from({length: words}, () => pick(WORDS)).join(' ');
    return Array.from({length: 24}, (_, i) => i % 7 === 3 ?
      {nodeType: 'list', childNodes: [0, 1, 2].map(() => ({nodeType: 'list-item', content: sansText(text(8))}))} :
      {nodeType: 'paragraph', content: sansText(text(5 + Math.floor(random() * 60)), i % 5 === 0 ? 20 : 12)});
  }

  /** Runs random edits from a seed. */
  async function edit(settings, seed) {
    const content = randomDocument(seed);
    let next;
    await check(settings, content, () => (next ??= randomEdits(seed, content))(), STEPS);
  }

  for (const paperSize of ['Letter', 'A4', 'Legal', 'Pocket Book']) {
    for (const seed of SEEDS) {
      it(`keeps the layout of ${paperSize} pages through random edits, seed ${seed}`, async () => {
        await edit({type: 'pages', paperSize}, seed);
      });
    }
  }

  for (const seed of SEEDS) {
    it(`keeps the flow layout through random edits, seed ${seed}`, async () => {
      await edit({type: 'pageless'}, seed);
    });
  }
});

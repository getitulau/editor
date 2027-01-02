// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Random edits, from a fixed seed, on documents of each paper size and in the flow layout. After
 * every edit the lines must stand where a document freshly built from the same models puts them: any change the
 * layout misses shows up as a line out of place. A failure names the seed and the edits that led to it.
 */
import {BackspaceCommand} from '../../src/command/backspace_command.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {FontDetails} from '../../src/fonts/font_details.ts';
import {FontStylesCommand} from '../../src/command/font_styles_command.ts';
import {IndentCommand} from '../../src/command/indent_command.ts';
import {InsertContentCommand} from '../../src/command/insert_content_command.ts';
import {InsertTextCommand} from '../../src/command/insert_text_command.ts';
import {DirectionCommand, JustifyCommand} from '../../src/command/paragraph_style_command.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {ListCommand} from '../../src/command/list_command.ts';
import {OutdentCommand} from '../../src/command/outdent_command.ts';
import {PageSettingsCommand} from '../../src/command/page_settings_command.ts';
import {Range} from '../../src/range/range.ts';
import {setActiveDocumentSettings} from '../../src/document/document_settings.ts';
import {RemoveCommand} from '../../src/command/remove_command.ts';
import {ReturnCommand} from '../../src/command/return_command.ts';
import {RuntimeTextStylesConfiguration} from '../../src/text/runtime_text_styles_configuration.ts';
import {ParagraphDirection, TextAlign} from '../../src/typedefs.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {randomFrom, sansText} from '../fixtures/editing.ts';
import type {BranchNodeModel, LeafNodeModel, DocumentModel, DocumentSettingsModel} from '../../src/typedefs.ts';
import type {DocumentColumn} from '../../src/document/document_column.ts';

type Position = [node: number, offset: number];
type Edit = {at?: Position, from?: Position, to?: Position} & (
  {do: 'type', text: string} |
  {do: 'enter' | 'backspace' | 'delete' | 'list' | 'indent' | 'outdent' | 'undo' | 'redo' | 'leave list'} |
  {do: 'size', size: number} |
  {do: 'align', align: TextAlign} |
  {do: 'rtl'} |
  {do: 'page', settings: Partial<DocumentSettingsModel>} |
  {do: 'paste', models: string} |
  {do: 'empty size', size: number, text?: undefined} |
  {do: 'empty size', size: number, text: string, then: number}
);

const WORDS = ('lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore ' +
    'et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea ' +
    'commodo consequat café naïve 😀 𐐀 supercalifragilisticexpialidocious').split(' ');
const STEPS = 40;
const SEEDS = [1, 2, 3, 4, 5];

/**
 * The leaf nodes of a model whose font doesn't cover each character of their text once:
 *     text with no font can't be measured.
 */
function fontGaps(model: BranchNodeModel | LeafNodeModel, path = ''): string[] {
  if (model.nodeType === 'list') {
    return model.childNodes.flatMap((child, i) => fontGaps(child, `${path}/${i}`));
  }
  const {text, styles} = model.content;
  const covered = new Array<number>([...text].length).fill(0);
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

/** A flow layout has no pages. */
function pageCount(doc: Document): number | undefined {
  const layout = doc.getDocumentContent();
  return doc.getDocumentSettings().getDocumentType() === 'pages' ? layout.getPageCount() : undefined;
}

describe('Layout after editing', () => {
  let container: HTMLElement;
  let doc: Document;

  afterEach(() => {
    dispose(doc);
    container.remove();
  });

  /** Renders a document in a new scroll container. */
  function create(settings: DocumentSettingsModel, content: DocumentModel['content']) {
    const element = document.createElement('div');
    element.id = EditorRenderer.EDITOR_CONTENT_ID;
    document.body.appendChild(element);
    const created = new Document(new KeyHandler(document), {title: 'Edits', settings, content});
    created.render(element);
    return {doc: created, container: element};
  }

  /**
   * Where the column places each line, with its page and text, in order. Lines in the
   *     DOM must also render there.
   */
  function layoutOf(target: Document) {
    const column = target.getNodeAt(0)!.getParent() as DocumentColumn;
    const columnTop = column['columnElement']!.getBoundingClientRect().top;
    const lines: string[] = [];
    for (let i = 0; i < target.getNodeCount(); i++) {
      // The column's members are private to TypeScript only.
      for (const [line, top] of column['linesInColumn'](i)) {
        const placed = column['placements'].get(line);
        const text = line.getContent().getText();
        if (!placed) {
          lines.push(`unplaced ${text}`);
          continue;
        }
        lines.push(`${Math.round(top * 2) / 2} ${line.getContent().getDirection()} p${placed.page} ${text}`);
        const element = line.getElementStrict();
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

  /** The layout of a fresh document built from the models of the current one. */
  function freshLayout(settings: DocumentSettingsModel) {
    const models: Array<BranchNodeModel | LeafNodeModel> = [];
    for (let i = 0; i < doc.getNodeCount(); i++) {
      models.push(doc.getNodeAt(i)!.toModel());
    }
    // The engine finds its scroll container by id: hide the current one while the fresh document renders.
    container.id = '';
    // The comparison document needs its own styles so that edits still apply to the original selection.
    const styles = vi.spyOn(RuntimeTextStylesConfiguration, 'getInstance')
        .mockReturnValue(new RuntimeTextStylesConfiguration());
    const fresh = create(settings, JSON.parse(JSON.stringify(models)));
    const layout = layoutOf(fresh.doc);
    const pages = pageCount(fresh.doc);
    dispose(fresh.doc);
    fresh.container.remove();
    styles.mockRestore();
    container.id = EditorRenderer.EDITOR_CONTENT_ID;
    // A document sets the settings every node reads; put the current one's back.
    setActiveDocumentSettings(doc.getDocumentSettings());
    return {layout, pages};
  }

  /** The range offset at an offset of a top-level node, both kept within the document. */
  function offsetAt([index, offset]: Position) {
    const node = doc.getNodeAt(Math.min(index, doc.getNodeCount() - 1))!;
    return node.getRangeOffsetForOffset(Math.min(offset, node.getLength()));
  }

  /** Selects from one place to another, each a top-level node and an offset in it. */
  function select(from: Position, to = from) {
    doc.getSelection().setAndUpdateSelection(new Range(offsetAt(from)!, offsetAt(to)!));
  }

  /** Runs an edit the way the keyboard and the toolbar do. */
  function run(edit: Edit) {
    const commands = doc.getCommandManager();
    const size = (value: number) => new FontStylesCommand(new FontDetails(null, String(value)));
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
      case 'rtl': return commands.executeCommand(new DirectionCommand(ParagraphDirection.RTL));
      case 'page': return commands.executeCommand(new PageSettingsCommand(edit.settings));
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
    throw new Error(`Unknown edit ${JSON.stringify(edit)}`);
  }

  /** A source of random edits on the document, from a seed. */
  function randomEdits(seed: number, content: DocumentModel['content']): () => Edit {
    const random = randomFrom(seed);
    const pick = <T>(array: T[]) => array[Math.floor(random() * array.length)];
    const text = (words: number) => Array.from({length: Math.max(1, Math.floor(words))}, () => pick(WORDS)).join(' ');
    /** A random place: half the time the start or the end of a node. */
    const place = (): Position => {
      const index = Math.floor(random() * doc.getNodeCount());
      const length = doc.getNodeAt(index)!.getLength();
      return [index, random() < 0.5 ? (random() < 0.5 ? 0 : length) : Math.floor(random() * (length + 1))];
    };
    // A selection over up to four nodes, so that removing it leaves most of the document.
    const span = (): {from: Position, to: Position} => {
      const from = place();
      const index = Math.min(from[0] + Math.floor(random() * 4), doc.getNodeCount() - 1);
      return {from, to: [index, Math.floor(random() * (doc.getNodeAt(index)!.getLength() + 1))]};
    };
    /** The end of a random list item, as a place in its list. */
    const endOfListItem = () => {
      const ends: Position[] = [];
      for (let i = 0; i < doc.getNodeCount(); i++) {
        const node = doc.getNodeAt(i)!;
        // A list addresses its items by offsets of its own.
        for (let offset = 0; node.getNodeType() === 'list' && offset <= node.getLength(); offset++) {
          const info = node.getRangeOffsetForOffset(offset)!.getNodeOffsetInfo();
          if (info.getNodeOffset() === info.getNode().getLength()) {
            ends.push([i, offset]);
          }
        }
      }
      return ends.length ? pick(ends) : null;
    };
    const edits: Array<() => Edit> = [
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
      () => ({do: 'paste', at: place(), models: JSON.stringify([doc.getNodeAt(place()[0])!.toModel()])}),
      () => {
        const at = endOfListItem();
        return at ? {do: 'leave list', at} : {do: 'enter', at: place()};
      },
      () => {
        const [index] = place();
        const at: Position = [index, doc.getNodeAt(index)!.getLength()];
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
  async function check(settings: DocumentSettingsModel, content: DocumentModel['content'],
      nextEdit: () => Edit, steps: number) {
    ({doc, container} = create(settings, content));
    const done: Edit[] = [];
    for (let step = 0; step < steps; step++) {
      const edit = nextEdit();
      done.push(edit);
      const message = () => `edits: ${JSON.stringify(done)}`;
      let fresh;
      try {
        run(edit);
        // The column lays out a change once it is done.
        await new Promise<void>(resolve => doc.getCommandManager().whenIdle(resolve));
        const gaps: string[] = [];
        for (let i = 0; i < doc.getNodeCount(); i++) {
          gaps.push(...fontGaps(doc.getNodeAt(i)!.toModel(), String(i)));
        }
        expect(gaps.length, `${gaps.join(' | ')} -- ${message()}`).toBe(0);
        fresh = freshLayout(doc.getDocumentSettings().toModel());
        expect(RuntimeTextStylesConfiguration.getInstance()['selection']).toBe(doc.getSelection());
      } catch (e) {
        throw new Error(`${e instanceof Error ? e.message : String(e)} -- ${message()}`);
      }
      const current = layoutOf(doc);
      expect(current.length, message()).toBe(fresh.layout.length);
      const at = current.findIndex((line, i) => line !== fresh.layout[i]);
      expect(at < 0 ? '' : `line ${at}: ${current[at]} | fresh: ${fresh.layout[at]} | before: ${current[at - 1]}`,
          message()).toBe('');
      expect(pageCount(doc), message()).toBe(fresh.pages);
    }
  }

  /** The document the random edits start from. */
  function randomDocument(seed: number): DocumentModel['content'] {
    const random = randomFrom(seed + 1000);
    const pick = <T>(array: T[]) => array[Math.floor(random() * array.length)];
    const text = (words: number) => Array.from({length: words}, () => pick(WORDS)).join(' ');
    return Array.from({length: 24}, (_, i) => i % 7 === 3 ?
      {nodeType: 'list' as const, childNodes: [0, 1, 2].map(
          () => ({nodeType: 'list-item' as const, content: sansText(text(8))}))} :
      {nodeType: 'paragraph' as const, content: sansText(text(5 + Math.floor(random() * 60)), i % 5 === 0 ? 20 : 12)});
  }

  /** Runs random edits from a seed. */
  async function edit(settings: DocumentSettingsModel, seed: number) {
    const content = randomDocument(seed);
    let next: (() => Edit) | undefined;
    await check(settings, content, () => (next ??= randomEdits(seed, content))(), STEPS);
  }

  it('matches a freshly opened document through page changes mixed with random edits', async () => {
    const content = randomDocument(3);
    const changes: Partial<DocumentSettingsModel>[] = [
      {paperSize: 'A5'}, {margins: {top: 0.25}}, {type: 'pageless'}, {paperSize: 'A3'},
      {type: 'pages', paperSize: {width: 6, height: 4}}, {margins: {left: 1.5, right: 0.5}},
      {paperSize: 'Letter', margins: {bottom: 0}}, {paperSize: 'Pocket Book'},
    ];
    let step = 0;
    let next: (() => Edit) | undefined;
    await check({type: 'pages'}, content, () => {
      if (++step % 5 === 0) {
        return {do: 'page', settings: changes[step / 5 - 1]};
      }
      return (next ??= randomEdits(3, content))();
    }, changes.length * 5);
  });

  it('keeps the direction of wrapped and offscreen lines through edits and history', async () => {
    const content = randomDocument(1);
    const edits: Edit[] = [
      {do: 'rtl', from: [0, 1], to: [22, 2]},
      {do: 'type', at: [3, 2], text: 'אב 12!'},
      {do: 'enter', at: [16, 1]},
      {do: 'undo'}, {do: 'undo'}, {do: 'undo'},
      {do: 'redo'}, {do: 'redo'}, {do: 'redo'},
    ];
    await check({type: 'pages', paperSize: 'Pocket Book'}, content, () => edits.shift()!, edits.length);
  });

  for (const paperSize of ['Letter', 'A4', 'Legal', 'Pocket Book', 'A3', 'A5']) {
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

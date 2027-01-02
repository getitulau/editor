// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The menu bar: Edit, View, Format and Help. Each menu lists only what the editor can do, with its
 * keyboard shortcut. Toggles and choices show their state with a check mark.
 */
import {Button, Menu, MenuSection, MenuTrigger, Popover, Separator, SubmenuTrigger} from 'react-aria-components';
import type {Key, Selection} from 'react-aria-components';
import {useState} from 'react';
import {flushSync} from 'react-dom';
import type {ReactNode} from 'react';
import {DocumentType, Identifiers} from '../index.ts';
import {englishControls} from './control_locale.tsx';
import {paperChoices, paperSetting} from './paper_sizes.ts';
import {PageSetupDialog} from './page_setup_dialog.tsx';
import type {Alignment} from './editor_session.ts';
import {useDocumentInfo, useEditorSession, useFocusAfterMenu, useFormat} from './hooks.ts';
import {CommandItem} from './command_item.tsx';
import {useLayerClass} from './theme.ts';
import {MENU, MENU_SEPARATOR, PAGE_MENU, POPOVER} from './classes.ts';

interface MenuBarProps {
  readonly onShowShortcuts: () => void;
}

type Toggle = 'bold' | 'italic' | 'underline' | 'strikethrough' | 'subscript' | 'superscript';

const TOGGLES: readonly {id: Toggle, label: string, shortcut: Identifiers}[] = [
  {id: 'bold', label: 'Bold', shortcut: Identifiers.BOLD},
  {id: 'italic', label: 'Italic', shortcut: Identifiers.ITALIC},
  {id: 'underline', label: 'Underline', shortcut: Identifiers.UNDERLINE},
  {id: 'strikethrough', label: 'Strikethrough', shortcut: Identifiers.STRIKETHROUGH},
  {id: 'subscript', label: 'Subscript', shortcut: Identifiers.SUBSCRIPT},
  {id: 'superscript', label: 'Superscript', shortcut: Identifiers.SUPERSCRIPT},
];

const ALIGNMENTS: readonly {id: Alignment, label: string}[] = [
  {id: 'left', label: 'Align left'},
  {id: 'center', label: 'Center'},
  {id: 'right', label: 'Align right'},
  {id: 'justify', label: 'Justify'},
];

/** Where View and Page size fit side by side only from the edge of the window. */
const SMALL_WINDOW = '(width < 480px) or (height < 420px)';

/** The editor menus and their keyboard shortcuts. */
export function MenuBar({onShowShortcuts}: MenuBarProps) {
  const session = useEditorSession();
  const [setupOpen, setSetupOpen] = useState(false);
  const format = useFormat('ready', 'canUndo', 'canRedo', 'bold', 'italic', 'underline', 'strikethrough',
      'superscript', 'subscript', 'align', 'list');
  const info = useDocumentInfo();
  const {pageless, paperName} = info;
  const papers = paperChoices(info);
  const popoverClass = useLayerClass(POPOVER);

  const toggles: Record<Toggle, () => void> = {
    bold: () => session.toggleBold(),
    italic: () => session.toggleItalic(),
    underline: () => session.toggleUnderline(),
    strikethrough: () => session.toggleStrikethrough(),
    superscript: () => session.toggleSuperscript(),
    subscript: () => session.toggleSubscript(),
  };
  const selectedToggles = new Set<Key>(TOGGLES.filter(({id}) => format[id] === true).map(({id}) => id));
  if (format.list === true) {
    selectedToggles.add('list');
  }

  /** Runs the toggle whose check mark the user flipped. */
  const changeToggles = (keys: Selection) => {
    const next = keys === 'all' ? new Set<Key>([...TOGGLES.map(({id}) => id), 'list']) : keys;
    for (const key of [...TOGGLES.map(({id}) => id), 'list'] as const) {
      if (next.has(key) !== selectedToggles.has(key)) {
        if (key === 'list') {
          session.toggleList();
        } else {
          toggles[key]();
        }
      }
    }
  };

  const formatKeys = [...TOGGLES.map(({id}) => id), ...ALIGNMENTS.map(({id}) => id), 'list', 'indent', 'outdent'];

  return englishControls(
    <nav lang="en" aria-label="Menu" className={'iu:flex iu:gap-0.5 iu:border-0 iu:border-b iu:border-solid ' +
        'iu:border-hairline iu:px-3 iu:py-1'}>
      <BarMenu label="Edit" disabledKeys={[...(format.canUndo ? [] : ['undo']), ...(format.canRedo ? [] : ['redo'])]}
          onAction={(key) => key === 'undo' ? session.undo() : key === 'redo' ? session.redo() : undefined}>
        <CommandItem id="undo" label="Undo" shortcut={Identifiers.UNDO}/>
        <CommandItem id="redo" label="Redo" shortcut={Identifiers.REDO}/>
      </BarMenu>

      <BarMenu label="View" hasSubmenu onAction={() => session.focus()}>
        <MenuSection aria-label="Layout" selectionMode="single" disallowEmptySelection shouldCloseOnSelect
            selectedKeys={[pageless ? 'flow' : 'pages']}
            onSelectionChange={keys => {
              if (keys !== 'all') {
                void session.setPageSettings({type: keys.has('flow') ? DocumentType.PAGELESS : DocumentType.PAGES});
              }
            }}>
          <CommandItem id="pages" label="Pages" isDisabled={!format.ready}/>
          <CommandItem id="flow" label="Flow" isDisabled={!format.ready}/>
        </MenuSection>
        <Separator className={`${MENU_SEPARATOR} iu:[@media(height<420px)]:my-0`}/>
        <SubmenuTrigger>
          <CommandItem id="page-size" label="Page size" isDisabled={!format.ready}/>
          <Popover lang="en" className={popoverClass} offset={4}>
            <Menu className={PAGE_MENU} onAction={key => {
              if (key === 'setup') {
                setSetupOpen(true);
              } else {
                void session.setPageSettings({paperSize: paperSetting(String(key), papers.landscape)});
                session.focus();
              }
            }}>
              <MenuSection selectionMode="single" shouldCloseOnSelect selectedKeys={[paperName]}>
                {papers.names.map(name => (
                  <CommandItem key={name} id={name} label={name} isDisabled={papers.disabled.includes(name)}/>
                ))}
              </MenuSection>
              <Separator className={MENU_SEPARATOR}/>
              <CommandItem id="setup" label="Page setup…" inset/>
            </Menu>
          </Popover>
        </SubmenuTrigger>
      </BarMenu>

      <BarMenu label="Format" disabledKeys={format.ready ? [] : formatKeys}
          onAction={(key) => key === 'indent' ? session.indent() : key === 'outdent' ? session.outdent() : undefined}>
        <MenuSection selectionMode="multiple" shouldCloseOnSelect selectedKeys={selectedToggles}
            onSelectionChange={changeToggles}>
          {TOGGLES.map(({id, label, shortcut}) => <CommandItem key={id} id={id} label={label} shortcut={shortcut}/>)}
        </MenuSection>
        <Separator className={MENU_SEPARATOR}/>
        <MenuSection selectionMode="single" selectedKeys={format.align ? [format.align] : []}
            onSelectionChange={(keys) => {
              const [alignment] = keys === 'all' ? [] : [...keys];
              if (alignment) {
                session.setAlignment(alignment as Alignment);
              }
            }}>
          {ALIGNMENTS.map(({id, label}) => <CommandItem key={id} id={id} label={label}/>)}
        </MenuSection>
        <Separator className={MENU_SEPARATOR}/>
        <MenuSection selectionMode="multiple" shouldCloseOnSelect selectedKeys={selectedToggles}
            onSelectionChange={changeToggles}>
          <CommandItem id="list" label="Bulleted list"/>
        </MenuSection>
        <MenuSection>
          <CommandItem id="indent" label="Increase indent" shortcut={Identifiers.INCREASE_INDENT} inset/>
          <CommandItem id="outdent" label="Decrease indent" shortcut={Identifiers.DECREASE_INDENT} inset/>
        </MenuSection>
      </BarMenu>

      <BarMenu label="Help" onAction={() => onShowShortcuts()}>
        <CommandItem id="shortcuts" label="Keyboard shortcuts"/>
      </BarMenu>
      {setupOpen && <PageSetupDialog onClose={() => {
        // After an asynchronous Apply the dialog can still trap focus on the next frame in Firefox.
        flushSync(() => setSetupOpen(false));
        session.focus();
      }}/>}
    </nav>
  );
}

interface BarMenuProps {
  readonly label: string;
  readonly children: ReactNode;
  readonly hasSubmenu?: boolean;
  readonly disabledKeys?: Iterable<Key>;
  readonly onAction?: (key: Key) => void;
}

/** Positions a menu and leaves room beside it for a submenu in a small window. */
function BarMenu({label, children, hasSubmenu, disabledKeys, onAction}: BarMenuProps) {
  const popoverClass = useLayerClass(hasSubmenu ? `${POPOVER} iu:[@media(height<420px)]:py-0.5` : POPOVER);
  const [smallWindow, setSmallWindow] = useState(false);
  const {onPressStart, onOpenChange} = useFocusAfterMenu();
  const crowded = hasSubmenu && smallWindow;
  return (
    <MenuTrigger onOpenChange={open => {
      if (open && hasSubmenu) {
        setSmallWindow(window.matchMedia(SMALL_WINDOW).matches);
      }
      onOpenChange(open);
    }}>
      <Button onPressStart={onPressStart}
          className={'iu:focus-ring iu:h-8 iu:cursor-pointer iu:rounded-md iu:border-0 iu:bg-transparent ' +
              'iu:px-2.5 iu:data-hovered:bg-hover iu:data-pressed:bg-selected iu:aria-expanded:bg-selected'}>
        {label}
      </Button>
      {/* Above the button, the path to the top of a tall submenu stays clear of the other choices. */}
      <Popover lang="en" className={popoverClass} placement={crowded ? 'top' : 'bottom start'} offset={4}
          containerPadding={crowded ? 4 : undefined}>
        <Menu className={hasSubmenu ? PAGE_MENU : MENU} aria-label={label} disabledKeys={disabledKeys}
            onAction={onAction}>
          {children}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

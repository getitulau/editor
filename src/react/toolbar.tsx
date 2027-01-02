// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The formatting toolbar: undo and redo, the font, bold, italic, underline and strikethrough, subscript
 * and superscript, text and highlight colors, alignment, paragraph direction, lists and indent.
 * When it's too narrow for one row, alignment gets a menu. Directions, scripts and indents go into a
 * More menu. It's a toolbar in the ARIA sense, so the arrow keys move between its controls. Controls keep the keyboard
 * in the document, and the session gives it back after each action.
 */
import {Button, Menu, MenuSection, MenuTrigger, Popover, Separator, ToggleButton, Toolbar as AriaToolbar, Tooltip,
  TooltipTrigger} from 'react-aria-components';
import type {Key, PressEvent, Selection} from 'react-aria-components';
import {useCallback, useMemo, useRef} from 'react';
import type {ReactNode} from 'react';
import {Identifiers, ParagraphDirection, getReadableShortcut} from '../index.ts';
import {englishControls} from './control_locale.tsx';
import type {Alignment} from './editor_session.ts';
import {ColorPicker} from './color_picker.tsx';
import {CommandItem} from './command_item.tsx';
import {FontFamilyPicker, FontSizeField, FontWeightPicker} from './font_controls.tsx';
import {useEditorSession, useFormat} from './hooks.ts';
import {AlignCenterIcon, AlignJustifyIcon, AlignLeftIcon, AlignRightIcon, BoldIcon, BulletedListIcon, ChevronDownIcon,
  IndentIcon, ItalicIcon, MoreIcon, OutdentIcon, ParagraphDirectionIcon, RedoIcon, StrikethroughIcon,
  SubscriptIcon, SuperscriptIcon, UnderlineIcon, UndoIcon} from './icons.tsx';
import {useLayerClass} from './theme.ts';
import {MENU, MENU_SEPARATOR, MENU_TOOL, POPOVER, SEPARATOR, TOOL, WIDE_MENU_TOOL} from './classes.ts';

const ALIGNMENTS: readonly {value: Alignment, label: string, icon: ReactNode}[] = [
  {value: 'left', label: 'Align left', icon: <AlignLeftIcon/>},
  {value: 'center', label: 'Center', icon: <AlignCenterIcon/>},
  {value: 'right', label: 'Align right', icon: <AlignRightIcon/>},
  {value: 'justify', label: 'Justify', icon: <AlignJustifyIcon/>},
];

const DIRECTIONS: readonly {value: ParagraphDirection, label: string, icon: ReactNode}[] = [
  {value: ParagraphDirection.LTR, label: 'Left-to-right paragraph', icon: <ParagraphDirectionIcon rtl={false}/>},
  {value: ParagraphDirection.RTL, label: 'Right-to-left paragraph', icon: <ParagraphDirectionIcon rtl/>},
];

// 1123px is the width all the controls need on one row, inside the toolbar's padding. The toolbar is a size
// container, so it folds by the width it's given rather than by the window's. Tailwind finds classes by their text,
// so the width is written out in both.
/** Hides a control when the toolbar is too narrow for all of them. */
const WIDE_ONLY = 'iu:@max-[1123px]:hidden';
/** Hides a control when the toolbar is wide enough for all of them. */
const NARROW_ONLY = 'iu:@min-[1123px]:hidden';

const POINTERS: readonly PressEvent['pointerType'][] = ['mouse', 'pen', 'touch'];

/** Edits text styles, paragraph layout and list structure for the current selection. */
export function Toolbar() {
  const session = useEditorSession();
  const {ready, canUndo, canRedo, bold, italic, underline, strikethrough, superscript, subscript, align, direction,
    list} = useFormat('ready', 'canUndo', 'canRedo', 'bold', 'italic', 'underline', 'strikethrough', 'superscript',
        'subscript', 'align', 'direction', 'list');

  return englishControls(
    <AriaToolbar lang="en" aria-label="Formatting"
        className="iu:@container iu:flex iu:flex-wrap iu:items-center iu:gap-0.5 iu:px-3 iu:py-1.5">
      <ToolButton label="Undo" shortcut={Identifiers.UNDO} isDisabled={!canUndo} onPress={() => session.undo()}>
        <UndoIcon/>
      </ToolButton>
      <ToolButton label="Redo" shortcut={Identifiers.REDO} isDisabled={!canRedo} onPress={() => session.redo()}>
        <RedoIcon/>
      </ToolButton>
      <Separator orientation="vertical" className={SEPARATOR}/>
      <FontFamilyPicker/>
      <FontWeightPicker/>
      <FontSizeField/>
      <Separator orientation="vertical" className={SEPARATOR}/>
      <ToolToggle label="Bold" shortcut={Identifiers.BOLD} isSelected={bold === true} isDisabled={!ready}
          onChange={() => session.toggleBold()}>
        <BoldIcon/>
      </ToolToggle>
      <ToolToggle label="Italic" shortcut={Identifiers.ITALIC} isSelected={italic === true} isDisabled={!ready}
          onChange={() => session.toggleItalic()}>
        <ItalicIcon/>
      </ToolToggle>
      <ToolToggle label="Underline" shortcut={Identifiers.UNDERLINE} isSelected={underline} isDisabled={!ready}
          onChange={() => session.toggleUnderline()}>
        <UnderlineIcon/>
      </ToolToggle>
      <ToolToggle label="Strikethrough" shortcut={Identifiers.STRIKETHROUGH} isSelected={strikethrough}
          isDisabled={!ready} onChange={() => session.toggleStrikethrough()}>
        <StrikethroughIcon/>
      </ToolToggle>
      <Separator orientation="vertical" className={`${SEPARATOR} ${WIDE_ONLY}`}/>
      <ToolToggle label="Subscript" shortcut={Identifiers.SUBSCRIPT} isSelected={subscript} isDisabled={!ready}
          className={WIDE_ONLY} onChange={() => session.toggleSubscript()}>
        <SubscriptIcon/>
      </ToolToggle>
      <ToolToggle label="Superscript" shortcut={Identifiers.SUPERSCRIPT} isSelected={superscript} isDisabled={!ready}
          className={WIDE_ONLY} onChange={() => session.toggleSuperscript()}>
        <SuperscriptIcon/>
      </ToolToggle>
      <Separator orientation="vertical" className={SEPARATOR}/>
      <ColorPicker kind="text"/>
      <ColorPicker kind="highlight"/>
      <Separator orientation="vertical" className={SEPARATOR}/>
      {ALIGNMENTS.map(({value, label, icon}) => (
        <ToolToggle key={value} label={label} isSelected={align === value} isDisabled={!ready} className={WIDE_ONLY}
            onChange={() => session.setAlignment(value)}>
          {icon}
        </ToolToggle>
      ))}
      <AlignmentMenu/>
      <Separator orientation="vertical" className={`${SEPARATOR} ${WIDE_ONLY}`}/>
      {DIRECTIONS.map(({value, label, icon}) => (
        <ToolToggle key={value} label={label} isSelected={direction === value} isDisabled={!ready} className={WIDE_ONLY}
            onChange={() => session.setDirection(value)}>
          {icon}
        </ToolToggle>
      ))}
      <Separator orientation="vertical" className={SEPARATOR}/>
      <ToolToggle label="Bulleted list" isSelected={list === true} isDisabled={!ready}
          onChange={() => session.toggleList()}>
        <BulletedListIcon/>
      </ToolToggle>
      <Separator orientation="vertical" className={SEPARATOR}/>
      <ToolButton label="Decrease indent" isDisabled={!ready} className={WIDE_ONLY} onPress={() => session.outdent()}>
        <OutdentIcon/>
      </ToolButton>
      <ToolButton label="Increase indent" isDisabled={!ready} className={WIDE_ONLY} onPress={() => session.indent()}>
        <IndentIcon/>
      </ToolButton>
      <MoreMenu/>
    </AriaToolbar>
  );
}

interface ToolProps {
  readonly label: string;
  /** The shortcut's identifier, shown in the tooltip. */
  readonly shortcut?: Identifiers;
  readonly isDisabled: boolean;
  /** Classes added to the button's own. */
  readonly className?: string;
  readonly children: ReactNode;
}

function ToolButton({label, shortcut, isDisabled, className = '', onPress, children}:
    ToolProps & {readonly onPress: () => void}) {
  return (
    <TooltipTrigger delay={600}>
      <Button aria-label={label} className={`${TOOL} ${className}`} isDisabled={isDisabled} preventFocusOnPress
          onPress={onPress}>
        {children}
      </Button>
      <ToolTip label={label} shortcut={shortcut}/>
    </TooltipTrigger>
  );
}

function ToolToggle({label, shortcut, isDisabled, isSelected, className = '', onChange, children}:
    ToolProps & {readonly isSelected: boolean, readonly onChange: () => void}) {
  return (
    <TooltipTrigger delay={600}>
      <ToggleButton aria-label={label} className={`${TOOL} ${className}`} isDisabled={isDisabled}
          isSelected={isSelected} preventFocusOnPress onChange={onChange}>
        {children}
      </ToggleButton>
      <ToolTip label={label} shortcut={shortcut}/>
    </TooltipTrigger>
  );
}

/** The alignments as one menu, in place of their buttons. The button shows the selection's alignment. */
function AlignmentMenu() {
  const session = useEditorSession();
  const {ready, align} = useFormat('ready', 'align');
  const popoverClass = useLayerClass(POPOVER);
  const [buttonProps, onOpenChange] = useFocusAfterMenu();
  const current = ALIGNMENTS.find(({value}) => value === align);
  return (
    <MenuTrigger onOpenChange={onOpenChange}>
      <TooltipTrigger delay={600}>
        <Button {...buttonProps} aria-label={current ? `Alignment: ${current.value}` : 'Alignment'}
            className={`${WIDE_MENU_TOOL} ${NARROW_ONLY}`} isDisabled={!ready} preventFocusOnPress>
          {(current ?? ALIGNMENTS[0]).icon}
          <ChevronDownIcon size={14}/>
        </Button>
        <ToolTip label="Alignment"/>
      </TooltipTrigger>
      <Popover lang="en" className={popoverClass} placement="bottom start" offset={4}>
        <Menu className={MENU} aria-label="Alignment" selectionMode="single" selectedKeys={align ? [align] : []}
            onAction={(key) => key === align ? session.focus() : session.setAlignment(key as Alignment)}>
          {ALIGNMENTS.map(({value, label, icon}) => <CommandItem key={value} id={value} label={label} icon={icon}/>)}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

/** Offers scripts, paragraph direction and indentation in a narrow toolbar. */
function MoreMenu() {
  const session = useEditorSession();
  const {ready, subscript, superscript, direction} = useFormat('ready', 'subscript', 'superscript', 'direction');
  const popoverClass = useLayerClass(POPOVER);
  const [buttonProps, onOpenChange] = useFocusAfterMenu();
  const scripts = new Set<Key>([...(subscript ? ['subscript'] : []), ...(superscript ? ['superscript'] : [])]);

  /** Runs the toggle whose check mark the user flipped. */
  const changeScripts = (keys: Selection) => {
    const next = keys === 'all' ? new Set<Key>(['subscript', 'superscript']) : keys;
    if (next.has('subscript') !== subscript) {
      session.toggleSubscript();
    } else if (next.has('superscript') !== superscript) {
      session.toggleSuperscript();
    }
  };

  return (
    <MenuTrigger onOpenChange={onOpenChange}>
      <TooltipTrigger delay={600}>
        <Button {...buttonProps} aria-label="More formatting" className={`${MENU_TOOL} ${NARROW_ONLY}`}
            isDisabled={!ready} preventFocusOnPress>
          <MoreIcon/>
        </Button>
        <ToolTip label="More formatting"/>
      </TooltipTrigger>
      <Popover lang="en" className={popoverClass} placement="bottom end" offset={4}>
        <Menu className={MENU} aria-label="More formatting" onAction={key => {
          if (key === 'indent') {
            session.indent();
          } else if (key === 'outdent') {
            session.outdent();
          } else if (key === ParagraphDirection.LTR || key === ParagraphDirection.RTL) {
            session.setDirection(key);
          }
        }}>
          <MenuSection selectionMode="multiple" shouldCloseOnSelect selectedKeys={scripts}
              onSelectionChange={changeScripts}>
            <CommandItem id="subscript" label="Subscript" shortcut={Identifiers.SUBSCRIPT} icon={<SubscriptIcon/>}/>
            <CommandItem id="superscript" label="Superscript" shortcut={Identifiers.SUPERSCRIPT}
                icon={<SuperscriptIcon/>}/>
          </MenuSection>
          <Separator className={MENU_SEPARATOR}/>
          <MenuSection selectionMode="single" selectedKeys={direction ? [direction] : []}>
            {DIRECTIONS.map(({value, label, icon}) => (
              <CommandItem key={value} id={value} label={label} icon={icon}/>
            ))}
          </MenuSection>
          <Separator className={MENU_SEPARATOR}/>
          <MenuSection>
            <CommandItem id="outdent" label="Decrease indent" shortcut={Identifiers.DECREASE_INDENT}
                icon={<OutdentIcon/>}/>
            <CommandItem id="indent" label="Increase indent" shortcut={Identifiers.INCREASE_INDENT}
                icon={<IndentIcon/>}/>
          </MenuSection>
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

/**
 * Gives the keyboard back to the document when a menu that a pointer opened closes without a choice, as the
 * toolbar's other popovers do. A menu opened from the keyboard gives the focus back to its button.
 * @return Props for the menu's button, and the handler for the menu's open state.
 */
function useFocusAfterMenu(): [{onPressStart: (event: PressEvent) => void}, (isOpen: boolean) => void] {
  const session = useEditorSession();
  const openedByPointer = useRef(false);
  const buttonProps = useMemo(() => ({
    onPressStart: (event: PressEvent) => {
      openedByPointer.current = POINTERS.includes(event.pointerType);
    },
  }), []);
  const onOpenChange = useCallback((isOpen: boolean) => {
    if (!isOpen) {
      if (openedByPointer.current) {
        session.focus();
      }
      openedByPointer.current = false;
    }
  }, [session]);
  return [buttonProps, onOpenChange];
}

function ToolTip({label, shortcut}: {readonly label: string, readonly shortcut?: Identifiers}) {
  const className = useLayerClass('iu:rounded-md iu:bg-tooltip iu:px-2.5 iu:py-1.5 iu:text-[13px] iu:text-on-tooltip');
  return (
    <Tooltip lang="en" className={className} offset={8}>
      {label}
      {shortcut && <kbd className="iu:ml-2 iu:font-mono iu:opacity-80">{getReadableShortcut(shortcut)}</kbd>}
    </Tooltip>
  );
}

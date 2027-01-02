// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The font controls of the toolbar: pickers for the selection's font family and weight, and a field for
 * its size in points, with presets. Each shows the selection's value, or a placeholder when the selection mixes
 * several, and gives the keyboard back to the document once a value is picked.
 */
import {Button, ComboBox, Input, ListBox, ListBoxItem, Popover, Select, SelectValue} from 'react-aria-components';
import type {PressEvent} from 'react-aria-components';
import {useCallback, useMemo, useRef, useState, useSyncExternalStore} from 'react';
import type {RefObject} from 'react';
import {englishControls} from './control_locale.tsx';
import {FONT_SIZES, describeWeight, previewStyle} from './fonts.ts';
import {MAX_FONT_SIZE, MIN_FONT_SIZE} from './editor_session.ts';
import type {EditorSession} from './editor_session.ts';
import {useEditorSession, useFocusAfterMenu, useFormat} from './hooks.ts';
import {CheckIcon, ChevronDownIcon} from './icons.tsx';
import {useLayerClass} from './theme.ts';
import {CHECK, CURRENT_CHECK, LISTBOX, OPTION, OPTION_LABEL, POPOVER, SELECT_BUTTON, SELECT_VALUE}
  from './classes.ts';

const NO_WEIGHTS: readonly number[] = [];
const SIZE_ITEMS = FONT_SIZES.map((id) => ({id}));

/** Lists the available families and shows the font of the current selection. */
export function FontFamilyPicker() {
  const session = useEditorSession();
  const {ready, fontFamily} = useFormat('ready', 'fontFamily');
  const {families, family} = useFontChoices(fontFamily);
  const [listRef, revealSelected] = useRevealSelected();
  const {onPressStart, onOpenChange} = useFocusAfterMenu();
  const popoverClass = useLayerClass(POPOVER);
  const optionProps = focusOnReselect(session);
  return englishControls(
    <Select lang="en" className="iu:inline-flex iu:[&>button]:w-[160px]" aria-label="Font"
        placeholder={fontFamily ?? 'Mixed fonts'} isDisabled={!ready} value={family?.name ?? null}
        onChange={(key) => key != null && session.setFontFamily(String(key))}
        onOpenChange={open => {
          revealSelected(open);
          onOpenChange(open);
        }}>
      <Button className={SELECT_BUTTON} preventFocusOnPress onPressStart={onPressStart}>
        <SelectValue className={SELECT_VALUE}/>
        <ChevronDownIcon size={16}/>
      </Button>
      <Popover lang="en" className={popoverClass} placement="bottom start" offset={4}>
        <ListBox className={LISTBOX} items={families} ref={listRef}>
          {(family) => (
            <ListBoxItem id={family.name} textValue={family.name} className={OPTION} {...optionProps}>
              <span className={OPTION_LABEL} style={previewStyle(family.name, 400)}>{family.name}</span>
              <span className={CHECK}><CheckIcon size={16}/></span>
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </Select>
  );
}

/** The weights of the selection's font family. Italic stays with the Italic button. */
export function FontWeightPicker() {
  const session = useEditorSession();
  const {ready, fontFamily, fontWeight} = useFormat('ready', 'fontFamily', 'fontWeight');
  const {family} = useFontChoices(fontFamily);
  const weights = family?.weights ?? NO_WEIGHTS;
  const items = useMemo(() => weights.map((weight) => ({id: String(weight), weight})), [weights]);
  const selected = fontWeight != null && weights.includes(fontWeight) ? String(fontWeight) : null;
  const [listRef, revealSelected] = useRevealSelected();
  const {onPressStart, onOpenChange} = useFocusAfterMenu();
  const popoverClass = useLayerClass(POPOVER);
  const optionProps = focusOnReselect(session);
  // A weight the family lacks, such as one kept from another family, is named but not listed.
  return englishControls(
    <Select lang="en" className="iu:ml-1.5 iu:inline-flex iu:[&>button]:w-[120px]" aria-label="Weight"
        placeholder={fontWeight == null ? 'Mixed' : describeWeight(fontWeight)} isDisabled={!ready || !family}
        value={selected} onChange={(key) => key != null && session.setFontWeight(Number(key))}
        onOpenChange={open => {
          revealSelected(open);
          onOpenChange(open);
        }}>
      <Button className={SELECT_BUTTON} preventFocusOnPress onPressStart={onPressStart}>
        <SelectValue className={SELECT_VALUE}/>
        <ChevronDownIcon size={16}/>
      </Button>
      <Popover lang="en" className={popoverClass} placement="bottom start" offset={4}>
        <ListBox className={LISTBOX} items={items} ref={listRef}>
          {({id, weight}) => (
            <ListBoxItem id={id} textValue={describeWeight(weight)} className={OPTION} {...optionProps}>
              <span className={OPTION_LABEL} style={family ? previewStyle(family.name, weight) : undefined}>
                {describeWeight(weight)}
              </span>
              <span className={CHECK}><CheckIcon size={16}/></span>
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </Select>
  );
}

/** The font size in points: a preset from the list, or any size typed in and confirmed with Enter. */
export function FontSizeField() {
  const session = useEditorSession();
  const {ready, fontSize} = useFormat('ready', 'fontSize');
  // Start the draft on focus so a change to the document selection can't
  // deselect the digits the user is about to replace.
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? fontSize ?? '';
  const [listRef, onOpenChange] = useRevealSelected();
  const popoverClass = useLayerClass(POPOVER);

  // The field leaves its list without a selection: a selected preset would put its text back over what is typed
  // in place of it. The list marks the current size itself.
  // Leaving the field without Enter or a preset drops what was typed, so a click elsewhere never resizes text.
  const commit = (value: string) => {
    const size = Number(value.trim().replace(',', '.'));
    if (value.trim() && size >= MIN_FONT_SIZE && size <= MAX_FONT_SIZE && String(size) !== fontSize) {
      session.setFontSize(size);
    } else {
      session.focus();
    }
  };

  return englishControls(
    <ComboBox lang="en" className="iu:ml-1.5 iu:inline-flex" aria-label="Font size" allowsCustomValue
        isDisabled={!ready} items={SIZE_ITEMS} inputValue={text} onInputChange={setDraft} value={null}
        onChange={(key) => key != null && commit(String(key))} onOpenChange={onOpenChange}>
      <div className={'iu:inline-flex iu:h-[34px] iu:items-center iu:rounded-lg iu:border iu:border-solid ' +
          'iu:border-control iu:bg-surface iu:focus-within:border-muted'}>
        <Input className={'iu:h-full iu:w-[3em] iu:rounded-l-lg iu:border-0 iu:bg-transparent iu:py-0 iu:pr-0 ' +
            'iu:pl-3 iu:tabular-nums iu:outline-none'} placeholder="–" inputMode="decimal"
            onFocus={() => setDraft(text)}
            onBlur={() => setDraft(null)}
            onKeyDownCapture={(e) => {
              // React Aria commits a highlighted preset itself; a typed size is committed here.
              if (e.key === 'Enter' && !e.currentTarget.hasAttribute('aria-activedescendant')) {
                // Focus returns during this keydown. Don't insert a paragraph in the document.
                e.preventDefault();
                commit(text);
              }
            }}/>
        <Button className={'iu:focus-ring iu:inline-flex iu:h-full iu:w-7 iu:cursor-pointer iu:items-center ' +
            'iu:justify-center iu:rounded-r-lg iu:border-0 iu:bg-transparent iu:p-0 iu:text-muted'}
            aria-label="Font sizes"><ChevronDownIcon size={16}/></Button>
      </div>
      <Popover lang="en" className={popoverClass} placement="bottom start" offset={4}>
        <ListBox className={LISTBOX} ref={listRef}>
          {(item: {id: string}) => (
            <ListBoxItem id={item.id} textValue={item.id} className={OPTION}>
              <span className={OPTION_LABEL} data-current={item.id === fontSize || undefined}>{item.id}</span>
              <span className={item.id === fontSize ? CURRENT_CHECK : CHECK}><CheckIcon size={16}/></span>
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </ComboBox>
  );
}

/**
 * React Aria closes the list without a selection change when the current option is chosen again.
 * It commits on key down or pointer release. Escape leaves focus on a button that the keyboard pressed.
 */
function focusOnReselect(session: EditorSession) {
  const onPress = (event: PressEvent) => {
    const confirmed = event.pointerType === 'keyboard' ? event.type === 'pressstart' : event.type === 'pressup';
    if (confirmed && event.target.hasAttribute('data-selected')) {
      session.focus();
    }
  };
  return {onPressStart: onPress, onPressUp: onPress};
}

/** A document can use a family outside the menu or spell its name with different capitalization. */
function useFontChoices(name: string | null) {
  const session = useEditorSession();
  const families = useSyncExternalStore(session.subscribe, session.getFontFamilies);
  const key = name?.toLowerCase();
  return {families, family: families.find((item) => item.name.toLowerCase() === key)};
}

/**
 * Scrolls the selected option of a list into the middle as the list opens. React Aria focuses that option but
 * leaves the list scrolled to the top.
 * @return The list's ref, and the handler for its picker's open state.
 */
function useRevealSelected(): [RefObject<HTMLDivElement | null>, (isOpen: boolean) => void] {
  const listRef = useRef<HTMLDivElement>(null);
  const onOpenChange = useCallback((isOpen: boolean) => {
    if (isOpen) {
      requestAnimationFrame(() => {
        const list = listRef.current;
        const option = list?.querySelector<HTMLElement>('[data-selected]') ??
            list?.querySelector<HTMLElement>('[data-current]')?.closest<HTMLElement>('[role="option"]');
        if (list && option) {
          list.scrollTop = option.offsetTop - (list.clientHeight - option.offsetHeight) / 2;
        }
      });
    }
  }, []);
  return [listRef, onOpenChange];
}

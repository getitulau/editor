// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Text color and highlight pickers: a palette, the colors picked in this session, and the platform's
 * color picker for any other color. A highlight can also be removed.
 */
import {Button, ColorSwatch, ColorSwatchPicker, ColorSwatchPickerItem, Dialog, DialogTrigger, Popover, Tooltip,
  TooltipTrigger} from 'react-aria-components';
import type {Color} from 'react-aria-components';
import {useEffect, useRef, useState} from 'react';
import {toHex} from '../utils/color.ts';
import {englishControls} from './control_locale.tsx';
import {useEditorSession, useFormat} from './hooks.ts';
import {HighlightIcon, NoColorIcon, TextColorIcon} from './icons.tsx';
import {useLayerClass} from './theme.ts';
import {POPOVER, SWATCH, SWATCH_COLOR, TOOL} from './classes.ts';

const PALETTE: readonly string[] = [
  '#000000', '#434343', '#666666', '#999999', '#b7b7b7', '#d9d9d9', '#efefef', '#ffffff',
  '#980000', '#ff0000', '#ff9900', '#ffff00', '#00ff00', '#00ffff', '#4a86e8', '#9900ff',
  '#e6b8af', '#f4cccc', '#fce5cd', '#fff2cc', '#d9ead3', '#d0e0e3', '#c9daf8', '#d9d2e9',
  '#cc4125', '#e06666', '#f6b26b', '#ffd966', '#93c47d', '#76a5af', '#6d9eeb', '#8e7cc3',
  '#a61c00', '#cc0000', '#e69138', '#f1c232', '#6aa84f', '#45818e', '#3c78d8', '#674ea7',
  '#5b0f00', '#660000', '#783f04', '#7f6000', '#274e13', '#0c343d', '#1c4587', '#20124d',
];

/** Where the platform's color picker starts without a color to start from. */
const DEFAULT_PICKER_COLOR = '#000000';

/** A value that matches no swatch, for a selection without one color. */
const NO_SWATCH = '#0000';

/** Offers a palette and the system picker for text or highlighting. */
export function ColorPicker({kind}: {readonly kind: 'text' | 'highlight'}) {
  const session = useEditorSession();
  const format = useFormat('color', 'highlight', 'ready');
  const [isOpen, setOpen] = useState(false);
  const [custom, setCustom] = useState<readonly string[]>([]);
  const popoverClass = useLayerClass(POPOVER);
  const tooltipClass = useLayerClass('iu:rounded-md iu:bg-tooltip iu:px-2.5 iu:py-1.5 iu:text-[13px] ' +
      'iu:text-on-tooltip');
  const value = kind === 'text' ? format.color : format.highlight;
  const label = kind === 'text' ? 'Text color' : 'Highlight color';
  // Text without a color of its own is set in the document's text color, which the theme can change.
  const shown = kind === 'text' ? value ?? 'var(--itulau-text-color)' : value;

  const apply = (color: string | null) => {
    setOpen(false);
    if (kind === 'highlight') {
      session.setHighlight(color);
    } else if (color) {
      session.setColor(color);
    }
  };
  const applySwatch = (color: Color) => apply(toHex(color.toString('hex')));
  const addCustom = (color: string) => {
    setCustom((colors) => colors.includes(color) ? colors : [...colors, color]);
    apply(color);
  };

  return englishControls(
    <DialogTrigger isOpen={isOpen} onOpenChange={setOpen}>
      <TooltipTrigger delay={600}>
        <Button lang="en" aria-label={label} className={`${TOOL} iu:flex-col iu:gap-0.5`} isDisabled={!format.ready}
            preventFocusOnPress>
          {kind === 'text' ? <TextColorIcon size={16}/> : <HighlightIcon size={16}/>}
          <span className={'iu:h-1 iu:w-[18px] iu:rounded-xs ' +
              'iu:data-empty:shadow-[inset_0_0_0_1px_var(--itulau-ui-control-border)]'} data-empty={!shown || undefined}
              style={shown ? {backgroundColor: shown} : undefined}/>
        </Button>
        <Tooltip lang="en" className={tooltipClass} offset={8}>{label}</Tooltip>
      </TooltipTrigger>
      <Popover lang="en" className={popoverClass} placement="bottom start" offset={4}>
        <Dialog className="iu:flex iu:flex-col iu:gap-2.5 iu:p-2 iu:outline-none" aria-label={label}>
          {kind === 'highlight' && (
            <Button className={'iu:focus-ring iu:inline-flex iu:cursor-pointer iu:items-center iu:gap-2 ' +
                'iu:rounded-md iu:border-0 iu:bg-transparent iu:px-2 iu:py-1.5 iu:data-hovered:bg-hover'}
                onPress={() => apply(null)}>
              <NoColorIcon size={16}/>No highlight
            </Button>
          )}
          <ColorSwatchPicker className={'iu:grid iu:grid-cols-[repeat(8,24px)] iu:gap-1'}
              aria-label={`${label} palette`} value={value ?? NO_SWATCH}
              onChange={applySwatch}>
            {PALETTE.map((color) => (
              <ColorSwatchPickerItem key={color} color={color} className={SWATCH}>
                <ColorSwatch className={SWATCH_COLOR}/>
              </ColorSwatchPickerItem>
            ))}
          </ColorSwatchPicker>
          <div className={'iu:flex iu:flex-col iu:gap-2 iu:border-0 iu:border-t iu:border-solid iu:border-hairline ' +
              'iu:pt-2'}>
            {custom.length > 0 && (
              <ColorSwatchPicker className="iu:flex iu:flex-wrap iu:gap-1"
                  aria-label={`Recent ${label.toLowerCase()}s`} value={value ?? NO_SWATCH} onChange={applySwatch}>
                {custom.map((color) => (
                  <ColorSwatchPickerItem key={color} color={color} className={SWATCH}>
                    <ColorSwatch className={SWATCH_COLOR}/>
                  </ColorSwatchPickerItem>
                ))}
              </ColorSwatchPicker>
            )}
            <NativeColorInput initial={value ?? custom[custom.length - 1] ?? DEFAULT_PICKER_COLOR} onPick={addCustom}/>
          </div>
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

/**
 * The platform's color picker. It reports a color once, when the picker closes, rather than on every move while it
 * is open, so moving through colors doesn't fill the undo history.
 */
function NativeColorInput({initial, onPick}: {readonly initial: string, readonly onPick: (color: string) => void}) {
  const ref = useRef<HTMLInputElement>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  useEffect(() => {
    const input = ref.current;
    if (!input) {
      return;
    }
    const handleChange = () => {
      const color = toHex(input.value);
      if (color) {
        onPickRef.current(color);
      }
    };
    input.addEventListener('change', handleChange);
    return () => input.removeEventListener('change', handleChange);
  }, []);

  return (
    <label className={'iu:inline-flex iu:cursor-pointer iu:items-center iu:gap-2 iu:rounded-md iu:px-2 iu:py-1.5 ' +
        'iu:hover:bg-hover'}>
      <input ref={ref} type="color" className={'iu:focus-ring iu:size-6 iu:rounded iu:border iu:border-solid ' +
          'iu:border-control iu:bg-transparent iu:p-0'} defaultValue={initial}/>
      Any color…
    </label>
  );
}

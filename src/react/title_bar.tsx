// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The title bar: the host's brand, the document's title, and the switch between the light and dark
 * themes. In the dark theme it notes that pages stay light.
 */
import {ToggleButton, ToggleButtonGroup} from 'react-aria-components';
import {useId} from 'react';
import type {ReactNode} from 'react';
import {useDocumentInfo} from './hooks.ts';
import {MoonIcon, SunIcon} from './icons.tsx';
import type {Theme} from './theme.ts';

interface TitleBarProps {
  /** Shown before the title, such as the host's logo. */
  readonly brand?: ReactNode;
  readonly theme: Theme;
  readonly onThemeChange: (theme: Theme) => void;
}

export function TitleBar({brand, theme, onThemeChange}: TitleBarProps) {
  const {title} = useDocumentInfo();
  const pagesNoteId = useId();
  return (
    <header className={'iu:flex iu:min-h-14 iu:items-center iu:gap-3 iu:border-0 iu:border-b iu:border-solid ' +
        'iu:border-hairline iu:px-5'}>
      {brand}
      <h1 className="iu:m-0 iu:truncate iu:text-lg iu:font-bold">{title}</h1>
      <div className="iu:ml-auto iu:flex iu:flex-none iu:items-center iu:gap-3">
        {/* Screen readers hear this as the description of the dark theme button. */}
        {theme === 'dark' && <span aria-hidden="true" className="iu:text-[13px] iu:text-muted">Pages stay light</span>}
        <ToggleButtonGroup aria-label="Theme" className={'iu:inline-flex iu:gap-0.5 iu:rounded-full iu:border ' +
            'iu:border-solid iu:border-hairline iu:p-[3px]'} selectionMode="single" disallowEmptySelection
            selectedKeys={[theme]} onSelectionChange={(keys) => onThemeChange(keys.has('dark') ? 'dark' : 'light')}>
          <ToggleButton id="light" aria-label="Light theme" className={'iu:focus-ring iu:inline-flex iu:h-[30px] ' +
              'iu:w-9 iu:cursor-pointer iu:items-center iu:justify-center iu:rounded-full iu:border-0 ' +
              'iu:bg-transparent iu:text-muted iu:data-hovered:text-text iu:data-selected:bg-selected ' +
              'iu:data-selected:text-accent'}>
            <SunIcon/>
          </ToggleButton>
          <ToggleButton id="dark" aria-label="Dark theme" aria-describedby={pagesNoteId}
              className={'iu:focus-ring iu:inline-flex iu:h-[30px] iu:w-9 iu:cursor-pointer iu:items-center ' +
              'iu:justify-center iu:rounded-full iu:border-0 iu:bg-transparent iu:text-muted ' +
              'iu:data-hovered:text-text iu:data-selected:bg-selected iu:data-selected:text-accent'}>
            <MoonIcon/>
          </ToggleButton>
        </ToggleButtonGroup>
        <span id={pagesNoteId} className="iu:sr-only">Pages stay light in dark mode.</span>
      </div>
    </header>
  );
}

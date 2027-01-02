// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The title bar: the host's brand, the document's title, and the switch between the light and dark
 * themes.
 */
import {ToggleButton, ToggleButtonGroup} from 'react-aria-components';
import type {ReactNode} from 'react';
import {englishControls} from './control_locale.tsx';
import {useDocumentInfo} from './hooks.ts';
import {MoonIcon, SunIcon} from './icons.tsx';
import type {Theme} from './theme.ts';

interface TitleBarProps {
  /** Shown before the title, such as the host's logo. */
  readonly brand?: ReactNode;
  readonly theme: Theme;
  readonly onThemeChange: (theme: Theme) => void;
}

/** Shows the title and lets the reader choose a theme. */
export function TitleBar({brand, theme, onThemeChange}: TitleBarProps) {
  const {title} = useDocumentInfo();
  return (
    <header className={'iu:flex iu:min-h-14 iu:items-center iu:gap-3 iu:border-0 iu:border-b iu:border-solid ' +
        'iu:border-hairline iu:px-5'}>
      {brand}
      <h1 className="iu:m-0 iu:truncate iu:text-lg iu:font-bold">{title}</h1>
      {englishControls(
        <ToggleButtonGroup lang="en" aria-label="Theme"
            className={'iu:ml-auto iu:inline-flex iu:flex-none iu:gap-0.5 ' +
            'iu:rounded-full iu:border iu:border-solid iu:border-hairline iu:p-[3px]'} selectionMode="single"
            disallowEmptySelection selectedKeys={[theme]}
            onSelectionChange={(keys) => onThemeChange(keys.has('dark') ? 'dark' : 'light')}>
          <ToggleButton id="light" aria-label="Light theme" className={'iu:focus-ring iu:inline-flex iu:h-[30px] ' +
              'iu:w-9 iu:cursor-pointer iu:items-center iu:justify-center iu:rounded-full iu:border-0 ' +
              'iu:bg-transparent iu:text-muted iu:data-hovered:text-text iu:data-selected:bg-selected ' +
              'iu:data-selected:text-accent'}>
            <SunIcon/>
          </ToggleButton>
          <ToggleButton id="dark" aria-label="Dark theme" className={'iu:focus-ring iu:inline-flex iu:h-[30px] ' +
              'iu:w-9 iu:cursor-pointer iu:items-center iu:justify-center iu:rounded-full iu:border-0 ' +
              'iu:bg-transparent iu:text-muted iu:data-hovered:text-text iu:data-selected:bg-selected ' +
              'iu:data-selected:text-accent'}>
            <MoonIcon/>
          </ToggleButton>
        </ToggleButtonGroup>
      )}
    </header>
  );
}

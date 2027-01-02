// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview An item of a menu that runs a command: its label, with an icon if given and the command's keyboard
 * shortcut if it has one. In a section that selects, a check mark shows the items that are on.
 */
import {Keyboard, MenuItem, Text} from 'react-aria-components';
import type {ReactNode} from 'react';
import {getReadableShortcut} from '../index.ts';
import type {Identifiers} from '../index.ts';
import {CheckIcon, ChevronDownIcon} from './icons.tsx';

interface CommandItemProps {
  readonly id: string;
  readonly label: string;
  /** The shortcut's identifier. */
  readonly shortcut?: Identifiers;
  readonly icon?: ReactNode;
  readonly isDisabled?: boolean;
  /** Lines up a plain command with the choices in the same menu. */
  readonly inset?: boolean;
}

/** Shows the choice, shortcut or submenu arrow for one command. */
export function CommandItem({id, label, shortcut, icon, isDisabled, inset}: CommandItemProps) {
  return (
    <MenuItem id={id} textValue={label} isDisabled={isDisabled}
        className={'iu:flex iu:min-h-8 iu:cursor-default iu:items-center iu:gap-2.5 ' +
        'iu:rounded-md iu:py-0.5 iu:pr-3 iu:pl-2 iu:outline-none iu:data-focused:bg-hover ' +
        'iu:data-open:bg-hover iu:data-disabled:opacity-50'}>
      {({hasSubmenu, isSelected, selectionMode}) => (
        <>
          {/* Reserve the check mark's space to line up labels across sections. */}
          {(selectionMode !== 'none' || icon || hasSubmenu || inset) && (
            <span className="iu:inline-flex iu:w-5 iu:flex-none iu:text-accent">{isSelected && <CheckIcon/>}</span>
          )}
          {icon && <span className="iu:inline-flex iu:flex-none">{icon}</span>}
          <Text slot="label" className="iu:flex-1">{label}</Text>
          {shortcut && <Keyboard className={'iu:font-mono iu:text-[13px] iu:text-muted'}
              >{getReadableShortcut(shortcut)}</Keyboard>}
          {hasSubmenu && (
            <span className="iu:inline-flex iu:-rotate-90 iu:text-muted">
              <ChevronDownIcon size={16}/>
            </span>
          )}
        </>
      )}
    </MenuItem>
  );
}

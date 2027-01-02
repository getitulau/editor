// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The Tailwind classes that several components share, such as a toolbar button, a select and a list
 * option. Their utilities have the `iu:` prefix (see styles/ui.css), and states come from React Aria's `data-*`
 * attributes. There is no reset, so classes set borders, margins and list styles themselves.
 */

/** The look and states of a toolbar button, without its size. */
const TOOL_LOOK = 'iu:focus-ring iu:inline-flex iu:flex-none iu:cursor-pointer iu:items-center iu:justify-center ' +
    'iu:rounded-md iu:border-0 iu:bg-transparent iu:p-0 iu:data-hovered:bg-hover iu:data-pressed:bg-selected ' +
    'iu:data-selected:bg-selected iu:data-selected:text-accent iu:data-disabled:cursor-default ' +
    'iu:data-disabled:bg-transparent iu:data-disabled:opacity-40';

/** A square icon button of the toolbar; it shows a pressed or selected state. */
export const TOOL = `${TOOL_LOOK} iu:size-[34px]`;

/** A toolbar button that opens a menu: square for an icon, or wider for an icon and a chevron. */
export const MENU_TOOL = `${TOOL_LOOK} iu:size-[34px] iu:aria-expanded:bg-selected`;
export const WIDE_MENU_TOOL = `${TOOL_LOOK} iu:h-[34px] iu:w-[52px] iu:gap-0.5 iu:aria-expanded:bg-selected`;

export const SEPARATOR = 'iu:mx-0.5 iu:h-[22px] iu:w-px iu:flex-none iu:border-0 iu:bg-hairline';

/** The button of a select, with its value and a chevron. Give it a width. */
export const SELECT_BUTTON = 'iu:focus-ring iu:inline-flex iu:h-[34px] iu:cursor-pointer iu:items-center iu:gap-2 ' +
    'iu:rounded-lg iu:border iu:border-solid iu:border-control iu:bg-surface iu:py-0 iu:pr-2 iu:pl-3 ' +
    'iu:data-hovered:border-muted iu:data-disabled:cursor-default iu:data-disabled:opacity-50 ' +
    'iu:[&>svg]:flex-none iu:[&>svg]:text-muted';

/** A select that reads as text until it's hovered, such as the side panel's page size. */
export const QUIET_SELECT_BUTTON = 'iu:focus-ring iu:inline-flex iu:cursor-pointer iu:items-center iu:gap-1 ' +
    'iu:rounded-md iu:border iu:border-solid iu:border-transparent iu:bg-transparent iu:py-0.5 iu:pr-0.5 ' +
    'iu:pl-2 iu:data-hovered:border-control iu:data-disabled:cursor-default iu:[&>svg]:text-muted';

export const SELECT_VALUE = 'iu:min-w-0 iu:flex-1 iu:truncate iu:text-left iu:data-placeholder:text-muted';

/** Keep the ring inside a scrolling area so its neighbors can't clip it. */
export const INSET_FOCUS_RING = 'iu:focus-ring iu:focus-visible:-outline-offset-3 iu:focus-visible:shadow-none';

/** Centers a dialog over the dimmed page. */
export const DIALOG_OVERLAY = 'iu:fixed iu:inset-0 iu:z-100 iu:grid iu:place-items-center iu:bg-[rgb(14_26_36/0.45)]';

/** Menus and lists shrink to the available height. A taller dialog scrolls inside its popover. */
export const POPOVER = 'iu:flex iu:min-w-(--trigger-width) iu:flex-col iu:overflow-auto iu:rounded-[10px] ' +
    'iu:border iu:border-solid iu:border-hairline iu:bg-surface iu:p-1 iu:text-text iu:shadow-popover iu:outline-none';

const MENU_BASE = 'iu:max-h-[min(640px,80vh)] iu:overflow-auto iu:outline-none';

/** A menu in a popover. */
export const MENU = `${MENU_BASE} iu:min-w-60`;

/** Fit View and Page size side by side, with shorter rows to fit above the View button at 400% zoom. */
export const PAGE_MENU = `${MENU_BASE} iu:min-w-[min(40vw,180px)] ` +
    'iu:[@media(height<420px)]:[&_[role^=menuitem]]:min-h-5';

/** A line between the sections of a menu. */
export const MENU_SEPARATOR = 'iu:mx-0 iu:my-1 iu:h-px iu:border-0 iu:bg-hairline';

export const LISTBOX = 'iu:max-h-[min(360px,60vh)] iu:overflow-auto iu:outline-none';

/** An option of a list. Put the check mark in a CHECK span: it shows on the selected option. */
export const OPTION = 'iu:group iu:flex iu:min-h-8 iu:cursor-default iu:items-center iu:gap-2.5 ' +
    'iu:rounded-md iu:px-2.5 iu:py-0.5 iu:outline-none iu:data-focused:bg-hover iu:data-disabled:opacity-60';

export const OPTION_LABEL = 'iu:min-w-0 iu:truncate';

/** Reserve the mark's width in the list. The closed button reuses the option but only needs its label. */
export const CHECK = 'iu:invisible iu:ml-auto iu:inline-flex iu:flex-none iu:text-accent ' +
    'iu:group-data-selected:visible iu:in-[button]:hidden';

/** The check mark of an option that a list marks as current itself, rather than by selecting it. */
export const CURRENT_CHECK = 'iu:ml-auto iu:inline-flex iu:flex-none iu:text-accent';

/** A heading of the side panel. */
export const PANEL_TITLE = 'iu:m-0 iu:mb-3 iu:text-base iu:font-bold';

/** A color swatch of the color pickers. */
export const SWATCH = 'iu:size-6 iu:cursor-pointer iu:rounded iu:outline-none iu:data-selected:selected-ring ' +
    'iu:data-focus-visible:swatch-focus-ring';

/** The color inside a swatch, with a faint edge so that white shows on white. */
export const SWATCH_COLOR = 'iu:size-full iu:rounded iu:shadow-[inset_0_0_0_1px_rgb(14_26_36/0.15)]';

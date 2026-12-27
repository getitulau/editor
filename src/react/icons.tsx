// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The interface's icons, drawn in the current text color, 18 pixels square unless sized. The paths
 * are Lucide's (ISC License, see LICENSES/Lucide-ISC.txt). Icons are decorative: the control that holds one names
 * itself.
 */
import type {ReactNode} from 'react';

function Icon({children, size = 18}: {children: ReactNode, size?: number}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

interface IconProps {
  /** In pixels; 18 by default. */
  readonly size?: number;
}

export function UndoIcon() {
  return <Icon><path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></Icon>;
}

export function RedoIcon() {
  return <Icon><path d="m15 14 5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/></Icon>;
}

export function BoldIcon() {
  return <Icon><path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8"/></Icon>;
}

export function ItalicIcon() {
  return (
    <Icon>
      <line x1="19" x2="10" y1="4" y2="4"/><line x1="14" x2="5" y1="20" y2="20"/><line x1="15" x2="9" y1="4" y2="20"/>
    </Icon>
  );
}

/** A paragraph mark with an arrow pointing in the reading direction. */
export function ParagraphDirectionIcon({rtl}: {rtl: boolean}) {
  return (
    <Icon>
      <path d="M19 3H9a5 5 0 0 0 0 10h2M11 3v11M16 3v11"/>
      <path d={rtl ? 'M20 19H4m3-3-3 3 3 3' : 'M4 19h16m-3-3 3 3-3 3'}/>
    </Icon>
  );
}

export function BulletedListIcon() {
  return (
    <Icon>
      <path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/>
      <path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>
    </Icon>
  );
}

export function CheckIcon({size}: IconProps) {
  return <Icon size={size}><path d="M20 6 9 17l-5-5"/></Icon>;
}

export function ChevronDownIcon({size}: IconProps) {
  return <Icon size={size}><path d="m6 9 6 6 6-6"/></Icon>;
}

export function UnderlineIcon() {
  return <Icon><path d="M6 4v6a6 6 0 0 0 12 0V4"/><line x1="4" x2="20" y1="20" y2="20"/></Icon>;
}

export function StrikethroughIcon() {
  return (
    <Icon>
      <path d="M16 4H9a3 3 0 0 0-2.83 4"/><path d="M14 12a4 4 0 0 1 0 8H6"/><line x1="4" x2="20" y1="12" y2="12"/>
    </Icon>
  );
}

export function SuperscriptIcon() {
  return (
    <Icon>
      <path d="m4 19 8-8"/><path d="m12 19-8-8"/>
      <path d={'M20 12h-4c0-1.5.442-2 1.5-2.5S20 8.334 20 7.002c0-.472-.17-.93-.484-1.29a2.105 2.105 0 0 0-2.617' +
          '-.436c-.42.239-.738.614-.899 1.06'}/>
    </Icon>
  );
}

export function SubscriptIcon() {
  return (
    <Icon>
      <path d="m4 5 8 8"/><path d="m12 5-8 8"/>
      <path d={'M20 19h-4c0-1.5.44-2 1.5-2.5S20 15.33 20 14c0-.47-.17-.93-.48-1.29a2.11 2.11 0 0 0-2.62-.44c-.42.24' +
          '-.74.62-.9 1.07'}/>
    </Icon>
  );
}

export function AlignLeftIcon() {
  return <Icon><path d="M15 12H3"/><path d="M17 18H3"/><path d="M21 6H3"/></Icon>;
}

export function AlignCenterIcon() {
  return <Icon><path d="M17 12H7"/><path d="M19 18H5"/><path d="M21 6H3"/></Icon>;
}

export function AlignRightIcon() {
  return <Icon><path d="M21 12H9"/><path d="M21 18H7"/><path d="M21 6H3"/></Icon>;
}

export function AlignJustifyIcon() {
  return <Icon><path d="M3 12h18"/><path d="M3 18h18"/><path d="M3 6h18"/></Icon>;
}

export function MoreIcon() {
  return <Icon><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></Icon>;
}

export function IndentIcon() {
  return <Icon><path d="M21 12H11"/><path d="M21 18H11"/><path d="M21 6H11"/><path d="m3 8 4 4-4 4"/></Icon>;
}

export function OutdentIcon() {
  return <Icon><path d="M21 12H11"/><path d="M21 18H11"/><path d="M21 6H11"/><path d="m7 8-4 4 4 4"/></Icon>;
}

export function TextColorIcon({size}: IconProps) {
  return <Icon size={size}><path d="M4 20h16"/><path d="m6 16 6-12 6 12"/><path d="M8 12h8"/></Icon>;
}

export function HighlightIcon({size}: IconProps) {
  return (
    <Icon size={size}>
      <path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>
    </Icon>
  );
}

export function NoColorIcon({size}: IconProps) {
  return <Icon size={size}><circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/></Icon>;
}

export function SunIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/>
      <path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/>
      <path d="m19.07 4.93-1.41 1.41"/>
    </Icon>
  );
}

export function MoonIcon() {
  return <Icon><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></Icon>;
}

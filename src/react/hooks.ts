// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview React access to an editor session, its snapshots and keyboard focus. Wrap components in
 * `EditorSessionContext.Provider`. DocumentEditor does that for its own.
 */
import {createContext, useContext, useRef, useSyncExternalStore} from 'react';
import type {PressEvent} from 'react-aria-components';
import type {DocumentInfo, EditorSession, Format, Outline} from './editor_session.ts';

export const EditorSessionContext = createContext<EditorSession | null>(null);

/** Returns the session provided by the enclosing editor layout. */
export function useEditorSession(): EditorSession {
  const session = useContext(EditorSessionContext);
  if (!session) {
    throw new Error('useEditorSession() needs an EditorSessionContext provider.');
  }
  return session;
}

/**
 * Picks fields of the selection's formatting. The component re-renders only when one of them changes: typing
 * moves the caret on every key, and a component that re-rendered on every move would slow typing down.
 */
export function useFormat<K extends keyof Format>(...keys: [K, ...K[]]): Pick<Format, K> {
  const session = useEditorSession();
  const picked = useRef<Pick<Format, K> | null>(null);
  const getSnapshot = (): Pick<Format, K> => {
    const format = session.getFormat();
    const current = picked.current;
    if (current && keys.every((key) => current[key] === format[key])) {
      return current;
    }
    const next = {} as Pick<Format, K>;
    for (const key of keys) {
      next[key] = format[key];
    }
    picked.current = next;
    return next;
  };
  return useSyncExternalStore(session.subscribe, getSnapshot);
}

/** The document's top-level nodes and counts. Re-renders when they change. */
export function useOutline(): Outline {
  const session = useEditorSession();
  return useSyncExternalStore(session.subscribe, session.getOutline);
}

/** Facts about the document, such as its layout. Re-renders when they change. */
export function useDocumentInfo(): DocumentInfo {
  const session = useEditorSession();
  return useSyncExternalStore(session.subscribe, session.getInfo);
}

/** Return to the text when a menu or list closes, but only if a mouse, pen or touch opened it. */
export function useFocusAfterMenu() {
  const session = useEditorSession();
  const openedByPointer = useRef(false);
  const onPressStart = ({pointerType}: PressEvent) => {
    openedByPointer.current = pointerType === 'mouse' || pointerType === 'touch' || pointerType === 'pen';
  };
  const onOpenChange = (open: boolean) => {
    if (!open && openedByPointer.current) {
      openedByPointer.current = false;
      session.focus();
    }
  };
  return {onPressStart, onOpenChange};
}

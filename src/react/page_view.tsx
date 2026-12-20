// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The page view: the scroll container the editor needs (`itulau-viewport`), and the element the
 * session renders the document into.
 */
import {useLayoutEffect, useRef} from 'react';
import {EditorRenderer} from '../index.ts';
import {useEditorSession, useFormat} from './hooks.ts';

export function PageView() {
  const session = useEditorSession();
  const {ready, loadFailed} = useFormat('ready', 'loadFailed');
  const mountRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (mountRef.current) {
      session.mount(mountRef.current);
    }
  }, [session]);

  return (
    <main className="iu:flex iu:min-w-0 iu:flex-1" aria-label="Document" aria-busy={!ready && !loadFailed}>
      <div id={EditorRenderer.EDITOR_CONTENT_ID} className="iu:min-w-0 iu:flex-1">
        <div className="iu:px-2 iu:pt-7 iu:pb-10" ref={mountRef}/>
      </div>
    </main>
  );
}

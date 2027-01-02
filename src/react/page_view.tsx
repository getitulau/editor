// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The page view: the scroll container the editor needs (`itulau-viewport`), and the element the
 * session renders the document into.
 */
import {useLayoutEffect, useRef} from 'react';
import {EditorRenderer} from '../index.ts';
import {INSET_FOCUS_RING} from './classes.ts';
import {useEditorSession, useFormat} from './hooks.ts';

/** Mounts the editing surface and offers a retry if a font fails to load. */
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
      <div id={EditorRenderer.EDITOR_CONTENT_ID} className={`iu:min-w-0 iu:flex-1 ${INSET_FOCUS_RING}`}>
        <div className="iu:px-2 iu:pt-7 iu:pb-10 iu:compact:pt-0">
          <div ref={mountRef}/>
          {loadFailed && session.getFontLoadError() && (
            <button lang="en" type="button" onClick={() => session.retryFontLoad()}
                className={'iu:focus-ring iu:mt-3 iu:cursor-pointer iu:rounded-lg iu:border iu:border-solid ' +
                    'iu:border-control iu:bg-surface iu:px-3 iu:py-2 iu:text-text iu:hover:bg-hover'}>
              Try again
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

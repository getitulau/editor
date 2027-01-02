// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The ready-made editor: a title bar, a menu bar, a toolbar, a side panel with the document's layout
 * and pages, the pages, and a status bar, in a light or dark theme.
 *
 * Render `<DocumentEditor model={documentModel}/>` in an element with a height. Load styles/page.css,
 * styles/editor.css, styles/ui-fonts.css and styles/ui.css with it. To build a different layout, use the parts
 * (TitleBar, MenuBar, Toolbar, SidePanel, PageView, StatusBar) inside an `EditorSessionContext.Provider`.
 */
import {useEffect, useState} from 'react';
import type {ReactNode} from 'react';
import type {DocumentModel} from '../index.ts';
import {EditorSession} from './editor_session.ts';
import {EditorSessionContext} from './hooks.ts';
import {ChevronDownIcon} from './icons.tsx';
import {MenuBar} from './menu_bar.tsx';
import {PageView} from './page_view.tsx';
import {ShortcutsDialog} from './shortcuts_dialog.tsx';
import {SidePanel} from './side_panel.tsx';
import {StatusBar} from './status_bar.tsx';
import {TitleBar} from './title_bar.tsx';
import {Toolbar} from './toolbar.tsx';
import {ThemeContext} from './theme.ts';
import type {Theme} from './theme.ts';

export interface DocumentEditorProps {
  /** The document, in the JSON format. A new model starts a new session. */
  readonly model: DocumentModel;
  /** The theme to start with. The title bar's switch changes it. */
  readonly defaultTheme?: Theme;
  /** Called when the title bar's switch changes the theme. */
  readonly onThemeChange?: (theme: Theme) => void;
  /** Shown before the document's title, such as the host's logo. */
  readonly brand?: ReactNode;
}

/** Keeps the document mounted while a compact editor folds its controls into one panel. */
export function DocumentEditor({model, defaultTheme = 'light', onThemeChange, brand}: DocumentEditorProps) {
  // The session is created in an effect, so React's strict mode, which mounts twice, disposes the first one.
  const [session, setSession] = useState<EditorSession | null>(null);
  const [theme, setTheme] = useState<Theme>(defaultTheme);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    const next = new EditorSession(model);
    setSession(next);
    return () => next.dispose();
  }, [model]);

  /** Applies a theme and lets the host save the choice. */
  const changeTheme = (next: Theme) => {
    setTheme(next);
    onThemeChange?.(next);
  };

  return (
    <div className={`itulau-ui itulau-ui--${theme} iu:relative iu:h-full iu:[container:itulau/size] iu:bg-ground`}>
      {session && (
        <ThemeContext.Provider value={theme}>
          <EditorSessionContext.Provider value={session}>
            {/* WebKit can skip native buttons during Tab navigation without an explicit tab index. */}
            <button lang="en" type="button" tabIndex={0} className={'iu:focus-ring iu:absolute iu:top-2 iu:left-2 ' +
                'iu:z-10 iu:-translate-y-[200%] iu:rounded-lg iu:border-0 iu:bg-accent iu:px-3.5 iu:py-2 ' +
                'iu:font-bold iu:text-on-accent iu:focus:translate-y-0'} onClick={() => session.focus()}>
              Skip to the document
            </button>
            {/* In compact views the tools share the document's grid row so opening them keeps the page in place. */}
            <div className={'iu:grid iu:h-full iu:grid-cols-[auto_minmax(0,1fr)] ' +
                'iu:grid-rows-[auto_minmax(0,1fr)_auto] iu:compact:grid-rows-[auto_minmax(0,1fr)]'}>
              <button lang="en" type="button" tabIndex={0} aria-expanded={toolsOpen} aria-controls="itulau-tools"
                  className={'iu:focus-ring iu:hidden iu:compact:flex iu:cursor-pointer iu:items-center iu:gap-1 ' +
                      'iu:border-0 iu:bg-surface iu:px-3 iu:font-bold iu:text-accent ' +
                      'iu:focus-visible:-outline-offset-4 iu:aria-expanded:[&>svg]:rotate-180'}
                  onClick={() => setToolsOpen(!toolsOpen)}>
                Tools <ChevronDownIcon size={16}/>
              </button>
              <div id="itulau-tools" className={'iu:contents iu:compact:col-span-full iu:compact:row-start-2 ' +
                  'iu:compact:z-1 iu:compact:self-start iu:compact:max-h-(--itulau-tools-height) ' +
                  'iu:compact:[--itulau-tools-height:60cqh] iu:compact:overflow-y-auto ' +
                  'iu:compact:bg-surface iu:compact:shadow-popover ' +
                  (toolsOpen ? 'iu:compact:block' : 'iu:compact:hidden')}>
                <div className={'iu:col-span-full iu:border-0 iu:border-b iu:border-solid ' +
                    'iu:border-hairline iu:bg-surface'}>
                  <TitleBar brand={brand} theme={theme} onThemeChange={changeTheme}/>
                  <MenuBar onShowShortcuts={() => setShortcutsOpen(true)}/>
                  <Toolbar/>
                </div>
                <SidePanel/>
              </div>
              <div className="iu:flex iu:min-h-0 iu:min-w-0 iu:compact:col-span-full iu:compact:row-start-2"
                  onFocus={() => setToolsOpen(false)}>
                <PageView/>
              </div>
              <div className="iu:col-span-full iu:compact:col-start-2 iu:compact:row-start-1">
                <StatusBar/>
              </div>
            </div>
            <ShortcutsDialog isOpen={shortcutsOpen} onOpenChange={open => {
              setShortcutsOpen(open);
              session.focus();
            }}/>
          </EditorSessionContext.Provider>
        </ThemeContext.Provider>
      )}
    </div>
  );
}

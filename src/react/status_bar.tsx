// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The status bar shows the page, word count and paper size and opens the document reader.
 */
import {useDocumentInfo, useFormat, useOutline} from './hooks.ts';
import {ReadDocumentButton} from './read_document_button.tsx';

/** Digits and separators in the language of the words around them. */
const numbers = new Intl.NumberFormat('en-US');

/** Offers reading once the document is ready. */
export function StatusBar() {
  const {ready, loadFailed, page, pageCount} = useFormat('ready', 'loadFailed', 'page', 'pageCount');
  const {words} = useOutline();
  const {pageless, paperName} = useDocumentInfo();
  const status = loadFailed ? 'Document unavailable' : 'Opening the document…';
  const parts = [];
  if (page != null && pageCount != null) {
    parts.push(`Page ${numbers.format(page)} of ${numbers.format(pageCount)}`);
  }
  parts.push(`${numbers.format(words)} ${words === 1 ? 'word' : 'words'}`);
  parts.push(pageless ? 'Flow' : paperName);

  return (
    <footer lang="en" className={'iu:flex iu:flex-none iu:flex-wrap iu:items-center iu:justify-between iu:gap-x-4 ' +
        'iu:border-0 iu:border-t iu:border-solid iu:border-hairline iu:bg-surface iu:px-5 iu:py-2 ' +
        'iu:compact:px-2 iu:compact:py-1'}>
      <p className={'iu:m-0 iu:text-sm iu:text-muted iu:tabular-nums'}
          >{ready ? parts.join(' · ') : status}</p>
      {ready && <ReadDocumentButton/>}
    </footer>
  );
}

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The status bar: the page of the caret, the number of words and the paper, as in
 * "Page 1 of 4 · 612 words · Letter".
 */
import {useDocumentInfo, useFormat, useOutline} from './hooks.ts';

const numbers = new Intl.NumberFormat();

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
    <footer className={'iu:flex-none iu:border-0 iu:border-t iu:border-solid iu:border-hairline iu:bg-surface ' +
        'iu:px-5 iu:py-2'}>
      <p className={'iu:m-0 iu:text-sm iu:text-muted iu:tabular-nums'}
          >{ready ? parts.join(' · ') : status}</p>
    </footer>
  );
}

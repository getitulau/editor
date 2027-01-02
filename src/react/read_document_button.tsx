// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Opens the whole document for continuous reading, including text outside the visible pages.
 */
import {useLayoutEffect, useRef, useState} from 'react';
import {Button, Dialog, DialogTrigger, Heading, Modal, ModalOverlay} from 'react-aria-components';
import {DIALOG_OVERLAY} from './classes.ts';
import {englishControls} from './control_locale.tsx';
import type {ReadingBlock} from './editor_session.ts';
import {useDocumentInfo, useEditorSession} from './hooks.ts';
import {useLayerClass} from './theme.ts';

/** Opens the reader and gives the keyboard back to the editing selection on close. */
export function ReadDocumentButton() {
  const session = useEditorSession();
  const overlayClass = useLayerClass(DIALOG_OVERLAY);
  return englishControls(
    <DialogTrigger onOpenChange={open => {
      if (!open) {
        session.focus();
      }
    }}>
      <Button lang="en" className={'iu:focus-ring iu:cursor-pointer iu:rounded-sm iu:border-0 iu:bg-transparent ' +
          'iu:p-0 iu:text-sm iu:text-accent iu:underline iu:underline-offset-2'}>Read document</Button>
      <ModalOverlay lang="en" className={overlayClass} isDismissable>
        <Modal className={'iu:w-[min(720px,90vw)] iu:overflow-hidden iu:rounded-[14px] ' +
            'iu:bg-surface iu:text-text iu:shadow-popover'}>
          <ReadingDialog/>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}

/** Takes a snapshot on open and starts reading at the document title. */
function ReadingDialog() {
  const session = useEditorSession();
  const {title} = useDocumentInfo();
  const [blocks] = useState(() => session.readingText());
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    heading.current!.focus();
  }, []);
  return (
    <Dialog className="iu:flex iu:max-h-[85vh] iu:flex-col iu:outline-none">
      {/* Use the page's language for the document, independently of the dialog's controls. */}
      <article lang={document.documentElement.lang} tabIndex={0}
          className={'iu:min-h-0 iu:overflow-auto iu:rounded-t-[14px] iu:px-6 iu:pt-6 ' +
          'iu:text-base iu:leading-relaxed iu:wrap-anywhere iu:whitespace-pre-wrap ' +
          'iu:focus-ring iu:focus-visible:-outline-offset-3 iu:focus-visible:shadow-none'}>
        <Heading slot="title" level={2} ref={heading} tabIndex={-1}
            className="iu:m-0 iu:text-xl iu:font-bold iu:outline-none">{title}</Heading>
        {blocks.map((block, i) => !Array.isArray(block) ?
          <p key={i} dir={block.direction}>{block.text}</p> : <ReadingList key={i} items={block}/>)}
      </article>
      <div className="iu:border-0 iu:border-t iu:border-solid iu:border-hairline iu:px-6 iu:py-3 iu:text-end">
        <Button slot="close" className={'iu:focus-ring iu:cursor-pointer iu:rounded-lg iu:border-0 iu:bg-accent ' +
            'iu:px-4 iu:py-2 iu:font-bold iu:text-on-accent'}>Back to editing</Button>
      </div>
    </Dialog>
  );
}

/** A nested list follows its parent in the model and belongs inside that item's HTML. */
function ReadingList({items}: {items: ReadingBlock[]}) {
  const rows: {item?: Exclude<ReadingBlock, ReadingBlock[]>, nested: ReadingBlock[][]}[] = [];
  for (const item of items) {
    if (!Array.isArray(item)) {
      rows.push({item, nested: []});
    } else {
      if (!rows.length) {
        rows.push({nested: []});
      }
      rows[rows.length - 1].nested.push(item);
    }
  }
  return (
    <ul className="iu:list-disc iu:p-0">
      {rows.map(({item, nested}, i) => (
        <li key={i} dir={item?.direction} className="iu:ms-6">
          {item?.text}{nested.map((group, j) => <ReadingList key={j} items={group}/>)}
        </li>
      ))}
    </ul>
  );
}

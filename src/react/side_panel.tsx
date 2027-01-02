// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The side panel: the document's layout, pages or flow, its paper size, orientation and margins, and
 * the pages as thumbnails that move the caret to a page.
 */
import {Button, ListBox, ListBoxItem, Popover, Select, SelectValue, ToggleButton, ToggleButtonGroup}
  from 'react-aria-components';
import {memo, useCallback, useEffect, useRef, useState} from 'react';
import type {PressEvent} from 'react-aria-components';
import {DocumentType} from '../index.ts';
import type {CSSProperties} from 'react';
import {englishControls} from './control_locale.tsx';
import {paperChoices} from './paper_sizes.ts';
import {useDocumentInfo, useEditorSession, useFormat} from './hooks.ts';
import {CheckIcon, ChevronDownIcon} from './icons.tsx';
import {useLayerClass} from './theme.ts';
import type {Margins} from './editor_session.ts';
import {CHECK, LISTBOX, OPTION, OPTION_LABEL, PANEL_TITLE, POPOVER, QUIET_SELECT_BUTTON, SELECT_VALUE}
  from './classes.ts';

/** The width of a page thumbnail, in pixels; its height follows the paper. */
const THUMBNAIL_WIDTH = 56;
/** The space a row of thumbnails takes besides the thumbnails: their numbers and the gap below, in pixels. */
const THUMBNAIL_ROW_EXTRA = 34;
const THUMBNAILS_PER_ROW = 2;
/** Rows drawn above and below the visible ones, so scrolling finds them ready. */
const OVERSCAN_ROWS = 4;

/** Shows the layout, paper size and page navigation for the current document. */
export function SidePanel() {
  const session = useEditorSession();
  const {ready} = useFormat('ready');
  const {pageless, pageWidth, pageHeight, margins} = useDocumentInfo();

  // Keyboard and screen reader users stay on the control they chose.
  const returnToText = ({pointerType}: PressEvent) => {
    if (pointerType === 'mouse' || pointerType === 'touch' || pointerType === 'pen') {
      session.focus();
    }
  };

  return englishControls(
    <aside lang="en" aria-labelledby="itulau-ui-side-title" className={'iu:flex iu:w-52 iu:flex-none iu:flex-col ' +
        'iu:overflow-y-auto iu:border-0 iu:border-r iu:border-solid iu:border-hairline iu:bg-surface iu:px-5 ' +
        'iu:pt-5 iu:compact:w-auto'}>
      <h2 id="itulau-ui-side-title" className={PANEL_TITLE}>Document</h2>
      <ToggleButtonGroup aria-label="Layout" className={'iu:grid iu:grid-cols-2 iu:gap-0.5 iu:rounded-[10px] ' +
          'iu:border iu:border-solid iu:border-control iu:p-[3px]'} selectionMode="single"
          disallowEmptySelection selectedKeys={[pageless ? 'flow' : 'pages']} isDisabled={!ready}
          onSelectionChange={keys => {
            void session.setPageSettings({type: keys.has('flow') ? DocumentType.PAGELESS : DocumentType.PAGES});
          }}>
        <ToggleButton id="pages" onPressUp={returnToText}
            className={'iu:focus-ring iu:h-[34px] iu:cursor-pointer iu:rounded-[7px] ' +
            'iu:border-0 iu:bg-transparent iu:text-muted iu:data-hovered:text-text iu:data-selected:bg-selected ' +
            'iu:data-selected:font-bold iu:data-selected:text-accent'}>Pages</ToggleButton>
        <ToggleButton id="flow" onPressUp={returnToText}
            className={'iu:focus-ring iu:h-[34px] iu:cursor-pointer iu:rounded-[7px] ' +
            'iu:border-0 iu:bg-transparent iu:text-muted iu:data-hovered:text-text iu:data-selected:bg-selected ' +
            'iu:data-selected:font-bold iu:data-selected:text-accent'}>Flow</ToggleButton>
      </ToggleButtonGroup>
      <dl className="iu:mx-0 iu:mt-3 iu:mb-5 iu:border-0 iu:border-b iu:border-solid iu:border-hairline iu:pb-3">
        <div className={'iu:flex iu:min-h-10 iu:items-center iu:justify-between iu:gap-3 iu:[&_dt]:text-muted ' +
            'iu:[&_dd]:m-0 iu:[&_dd]:text-right iu:[&_dd]:tabular-nums'}>
          <dt id="itulau-ui-paper-label">Page size</dt>
          <dd><PaperSizePicker onPressUp={returnToText}/></dd>
        </div>
        <div className={'iu:flex iu:min-h-10 iu:items-center iu:justify-between iu:gap-3 iu:[&_dt]:text-muted ' +
            'iu:[&_dd]:m-0 iu:[&_dd]:text-right iu:[&_dd]:tabular-nums'}>
          <dt>Orientation</dt>
          <dd>{pageWidth > pageHeight ? 'Landscape' : 'Portrait'}</dd>
        </div>
        <div className={'iu:flex iu:min-h-10 iu:items-center iu:justify-between iu:gap-3 iu:[&_dt]:text-muted ' +
            'iu:[&_dd]:m-0 iu:[&_dd]:text-right iu:[&_dd]:tabular-nums'}>
          <dt>Margins</dt>
          <dd>{describeMargins(margins)}</dd>
        </div>
      </dl>
      {!pageless && <PageThumbnails aspect={pageHeight / pageWidth}/>}
    </aside>
  );
}

/** Changes the sheet size in either layout. */
function PaperSizePicker({onPressUp}: {readonly onPressUp: (event: PressEvent) => void}) {
  const session = useEditorSession();
  const {ready} = useFormat('ready');
  const info = useDocumentInfo();
  const {names, disabled} = paperChoices(info);
  const popoverClass = useLayerClass(POPOVER);
  return (
    <Select className="iu:inline-flex" aria-labelledby="itulau-ui-paper-label"
        isDisabled={!ready} value={info.paperName} disabledKeys={disabled}
        onChange={key => {
          if (key != null) {
            void session.setPageSettings({paperSize: String(key)});
          }
        }}>
      <Button className={QUIET_SELECT_BUTTON}>
        <SelectValue className={SELECT_VALUE}/>
        <ChevronDownIcon size={16}/>
      </Button>
      <Popover lang="en" className={popoverClass} placement="bottom end" offset={4}>
        <ListBox className={LISTBOX}>
          {names.map(id => (
            <ListBoxItem key={id} id={id} textValue={id} className={OPTION} onPressUp={onPressUp}>
              <span className={OPTION_LABEL}>{id}</span>
              <span className={CHECK}><CheckIcon size={16}/></span>
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  );
}

/**
 * The pages as thumbnails, two to a row. A long document has hundreds of pages, so only the rows in view are drawn,
 * at offsets that follow from the fixed row height.
 */
function PageThumbnails({aspect}: {readonly aspect: number}) {
  const session = useEditorSession();
  const {page, pageCount} = useFormat('page', 'pageCount');
  const listRef = useRef<HTMLOListElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewHeight, setViewHeight] = useState(400);
  const goToPage = useCallback((index: number) => session.goToPage(index), [session]);
  const count = pageCount ?? 0;
  const thumbnailHeight = Math.round(THUMBNAIL_WIDTH * aspect);
  const rowHeight = thumbnailHeight + THUMBNAIL_ROW_EXTRA;
  const rows = Math.ceil(count / THUMBNAILS_PER_ROW);
  const firstRow = Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN_ROWS);
  const lastRow = Math.min(rows - 1, Math.ceil((scrollTop + viewHeight) / rowHeight) + OVERSCAN_ROWS);

  useEffect(() => {
    const list = listRef.current;
    if (!list) {
      return;
    }
    const observer = new ResizeObserver(() => setViewHeight(list.clientHeight));
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  // Keep the page with the caret in view.
  useEffect(() => {
    const list = listRef.current;
    if (!list || page == null) {
      return;
    }
    const top = Math.floor((page - 1) / THUMBNAILS_PER_ROW) * rowHeight;
    if (top < list.scrollTop) {
      list.scrollTop = top;
    } else if (top + rowHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top + rowHeight - list.clientHeight;
    }
  }, [page, rowHeight]);

  const shown = [];
  const lastShown = Math.min(count, (lastRow + 1) * THUMBNAILS_PER_ROW);
  for (let index = firstRow * THUMBNAILS_PER_ROW; index < lastShown; index++) {
    shown.push(index);
  }
  const style = {'--itulau-ui-thumbnail-height': `${thumbnailHeight}px`} as CSSProperties;

  return (
    <section aria-labelledby="itulau-ui-pages-title" className="iu:flex iu:min-h-36 iu:flex-1 iu:flex-col">
      <h2 id="itulau-ui-pages-title" className={PANEL_TITLE}>Pages</h2>
      {/* A taller thumbnail list can leave the focused page behind the edge of the scrolling tools. */}
      <ol className={'iu:m-0 iu:-mx-2 iu:flex iu:min-h-0 iu:flex-1 iu:list-none iu:flex-wrap iu:content-start ' +
          'iu:overflow-y-auto iu:px-2 iu:pt-1 iu:pb-0 iu:compact:h-(--itulau-tools-height) iu:compact:flex-none'}
          ref={listRef} style={style} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}>
        <li aria-hidden="true" className="iu:w-full iu:flex-none" style={{height: firstRow * rowHeight}}/>
        {shown.map((index) => (
          <Thumbnail key={index} index={index} current={page === index + 1} onSelect={goToPage}/>
        ))}
        <li aria-hidden="true" className="iu:w-full iu:flex-none"
            style={{height: Math.max(0, rows - lastRow - 1) * rowHeight}}/>
      </ol>
    </section>
  );
}

interface ThumbnailProps {
  readonly index: number;
  readonly current: boolean;
  readonly onSelect: (index: number) => void;
}

/** A page's thumbnail. Memoized: the caret moves often, and only the current page's changes. */
const Thumbnail = memo(function Thumbnail({index, current, onSelect}: ThumbnailProps) {
  return (
    <li className="iu:h-[calc(var(--itulau-ui-thumbnail-height)+34px)] iu:w-1/2 iu:flex-none">
      <button type="button" tabIndex={0} className={'iu:focus-ring iu:group iu:flex iu:w-full iu:scroll-my-1 ' +
          'iu:cursor-pointer iu:flex-col iu:items-center iu:gap-1.5 iu:rounded-md iu:border-0 iu:bg-transparent ' +
          'iu:p-0 iu:text-[13px] iu:text-muted iu:aria-[current=page]:font-bold iu:aria-[current=page]:text-text'}
          aria-label={`Page ${index + 1}`}
          aria-current={current ? 'page' : undefined} onMouseDown={(e) => e.preventDefault()}
          // The browser can focus part of a thumbnail while its number is still hidden. Returning to the window
          // focuses it again without a related target and must leave the page in place.
          onFocus={(e) => e.relatedTarget && e.currentTarget.scrollIntoView({block: 'nearest', inline: 'nearest'})}
          onClick={() => onSelect(index)}>
        <span className={'iu:thumbnail-page iu:h-(--itulau-ui-thumbnail-height) iu:w-14 iu:rounded-[3px] ' +
            'iu:shadow-[0_0_0_1px_var(--itulau-ui-hairline)] ' +
            'iu:group-aria-[current=page]:selected-ring'}
            aria-hidden="true"/>
        <span className="iu:tabular-nums" aria-hidden="true">{index + 1}</span>
      </button>
    </li>
  );
});

/** @return The margins as text: one value when all four are the same. */
function describeMargins({top, right, bottom, left}: Margins): string {
  const inches = (value: number) => `${Number(value.toFixed(2))} in`;
  if (top === right && right === bottom && bottom === left) {
    return inches(top);
  }
  return `${inches(top)}, ${inches(right)}, ${inches(bottom)}, ${inches(left)}`;
}

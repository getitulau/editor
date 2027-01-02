// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Page setup edits a draft in the reader's chosen unit. Apply makes one undoable change.
 * Render the dialog while it is open and remove it on close to discard the draft.
 */
import {useId, useRef, useState} from 'react';
import type {SubmitEvent} from 'react';
import {Button, Dialog, Heading, Label, ListBox, ListBoxItem, Modal, ModalOverlay, Popover, Select, SelectValue,
  ToggleButton, ToggleButtonGroup} from 'react-aria-components';
import {CHECK, DIALOG_OVERLAY, LISTBOX, OPTION, OPTION_LABEL, POPOVER, SELECT_VALUE} from './classes.ts';
import {englishControls} from './control_locale.tsx';
import type {PageUnit} from './editor_session.ts';
import {useEditorSession} from './hooks.ts';
import {CheckIcon, ChevronDownIcon} from './icons.tsx';
import {LABELS, convertDraft, dimension, findProblem, measurements} from './page_measurements.ts';
import type {Field, Measurements, PageDraft, Problem} from './page_measurements.ts';
import {PAPERS, orientedPaper, paperSetting} from './paper_sizes.ts';
import {useLayerClass} from './theme.ts';

const PAIR = 'iu:grid iu:grid-cols-2 iu:gap-x-3.5 iu:setup-narrow:gap-x-3 iu:gap-y-3.5 iu:setup-short:gap-y-1.5';
const LABEL = 'iu:mb-1 iu:block iu:text-sm iu:font-bold iu:setup-short:mb-0.5 iu:setup-short:leading-[17px]';
const FIELD = 'iu:focus-ring iu:box-border iu:h-10 iu:w-full iu:rounded-lg iu:border iu:border-solid ' +
    'iu:border-control iu:bg-surface iu:px-2.5 iu:setup-short:h-8';
const ACTION = 'iu:focus-ring iu:cursor-pointer iu:rounded-lg iu:border-0 iu:px-5 iu:py-2.5 iu:font-bold ' +
    'iu:setup-narrow:px-3.5 iu:setup-short:px-3 iu:setup-short:py-2';

interface PageSetupProps {
  readonly onClose: () => void;
}

/** Open a fresh draft. A click outside the dialog leaves it open. */
export function PageSetupDialog({onClose}: PageSetupProps) {
  const overlay = useLayerClass(DIALOG_OVERLAY);
  return englishControls(
    <ModalOverlay lang="en" className={overlay} isOpen onOpenChange={open => !open && onClose()}
        onMouseDown={event => {
          // A click on the backdrop can leave Escape outside the dialog until the next frame.
          if (event.target === event.currentTarget) {
            event.preventDefault();
          }
        }}>
      <Modal className={'iu:w-[min(686px,96vw)] iu:overflow-hidden iu:rounded-[14px] iu:bg-surface iu:text-text ' +
          'iu:shadow-popover iu:setup-narrow:w-[min(410px,96vw)] iu:setup-short:w-screen iu:setup-short:rounded-none'}>
        <Dialog className="iu:outline-none">
          <PageForm onClose={onClose}/>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/**
 * Keep editing text separate from the measurements announced to screen readers. They follow the typing only while
 * an error is being corrected.
 */
function PageForm({onClose}: PageSetupProps) {
  const session = useEditorSession();
  const info = session.getInfo();
  const [unit, setUnit] = useState(info.pageUnit);
  const [paper, setPaper] = useState(info.paperName);
  const [draft, setDraft] = useState<PageDraft>(() => ({
    width: info.pageWidth, height: info.pageHeight, ...info.margins,
  }));
  const [preview, setPreview] = useState(() => measurements(draft, unit));
  const [problem, setProblem] = useState<Problem | null>(null);
  const [failed, setFailed] = useState(false);
  const errorId = useId();
  const noteId = useId();
  const lastEdit = useRef<Field | undefined>(undefined);
  const correcting = useRef(false);
  const current = measurements(draft, unit);
  const landscape = current.width > current.height;

  /** Show new errors on leaving the field. Fix an existing error without moving Apply during a click. */
  function finish(next: PageDraft, nextUnit = unit) {
    const values = measurements(next, nextUnit);
    setDraft(next);
    setPreview(values);
    setProblem(findProblem(values, nextUnit, lastEdit.current));
    correcting.current = false;
    setFailed(false);
  }

  /** Read the last keystroke too when Enter submits a field that still has focus. */
  async function apply(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    // React also passes the event to a form that a host renders around the editor.
    event.stopPropagation();
    const issue = findProblem(current, unit, lastEdit.current);
    if (issue) {
      setPreview(current);
      setProblem(issue);
      const input = event.currentTarget.elements.namedItem(issue.field) as HTMLInputElement;
      input.focus();
      return;
    }
    const {width, height, ...margins} = current;
    const sameSize = info.pageWidth === width && info.pageHeight === height;
    const paperSize = paper === 'Custom' ? {width, height} : paperSetting(paper, landscape);
    if (!await session.setPageSettings(sameSize ? {margins} : {paperSize, margins})) {
      setFailed(true);
      return;
    }
    session.setPageUnit(unit);
    onClose();
  }

  /** A decimal comma and an unfinished number must survive a render while the user is typing. */
  function field(name: Field) {
    const value = draft[name];
    const invalid = problem?.field === name;
    return (
      <label className="iu:min-w-0">
        <span className={LABEL}>{LABELS[name]}</span>
        <span className="iu:relative iu:block">
          <input name={name} type="text" inputMode="decimal" autoComplete="off"
              value={typeof value === 'string' ? value : dimension(value, unit)}
              aria-invalid={invalid} aria-describedby={invalid ? errorId : undefined}
              className={`${FIELD} iu:pr-10 iu:scroll-my-2 iu:tabular-nums ` +
                  'iu:aria-invalid:border-2 iu:aria-invalid:border-error'}
              onChange={event => {
                const next = {...draft, [name]: event.target.value};
                lastEdit.current = name;
                setDraft(next);
                if (name === 'width' || name === 'height') {
                  setPaper('Custom');
                }
                if (problem || correcting.current) {
                  const values = measurements(next, unit);
                  correcting.current = true;
                  setPreview(values);
                  setProblem(findProblem(values, unit, name));
                }
              }}
              onBlur={() => finish(draft)}/>
          <span className={'iu:pointer-events-none iu:absolute iu:inset-y-0 iu:right-2.5 iu:flex iu:items-center ' +
              'iu:text-sm iu:text-muted'}>{unit}</span>
        </span>
      </label>
    );
  }

  return (
    <form noValidate onSubmit={event => void apply(event)}
        className={'iu:grid iu:max-h-[94dvh] iu:grid-cols-[1.32fr_1fr] iu:grid-rows-[auto_minmax(0,1fr)_auto] ' +
        'iu:setup-narrow:grid-cols-[1fr_auto] iu:setup-short:h-dvh iu:setup-short:max-h-dvh'}>
      <div className={'iu:col-span-full iu:flex iu:items-center iu:justify-between iu:px-6 iu:pt-4 iu:pb-3 ' +
          'iu:setup-narrow:px-4 iu:setup-narrow:pt-3 iu:setup-short:py-1'}>
        <Heading slot="title" className="iu:m-0 iu:text-[23px] iu:font-bold iu:setup-narrow:text-xl"
            >Page setup</Heading>
        <Button aria-label="Close" onPress={onClose}
            className={'iu:focus-ring iu:-mr-1.5 iu:size-8 iu:cursor-pointer ' +
                'iu:rounded-md iu:border-0 iu:bg-transparent iu:text-muted iu:data-hovered:bg-hover'}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" className="iu:block">
            <path d="m3 3 12 12M15 3 3 15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </svg>
        </Button>
      </div>
      <div className="iu:flex iu:min-h-0 iu:min-w-0 iu:flex-col iu:setup-narrow:col-span-full">
        <div className="iu:overflow-y-auto iu:px-6 iu:py-1.5 iu:setup-narrow:px-4">
          <div className={PAIR}>
            <Choice label="Page size" names={[...PAPERS, 'Custom']} value={paper} onChange={name => {
              setPaper(name);
              if (name !== 'Custom') {
                finish({...draft, ...orientedPaper(name, landscape)});
              }
            }}/>
            <Choice label="Units" names={['Inches', 'Millimeters']} value={unit === 'in' ? 'Inches' : 'Millimeters'}
                onChange={name => {
                  const next = name === 'Inches' ? 'in' : 'mm';
                  finish(convertDraft(draft, unit), next);
                  setUnit(next);
                }}/>
            {field('width')}
            {field('height')}
          </div>
          <p className={`${LABEL} iu:mt-3 iu:setup-short:mt-1.5`}>Orientation</p>
          <ToggleButtonGroup aria-label="Orientation" selectionMode="single" disallowEmptySelection
              selectedKeys={[landscape ? 'Landscape' : 'Portrait']}
              onSelectionChange={() => finish({...draft, width: draft.height, height: draft.width})}
              className={'iu:grid iu:grid-cols-2 iu:gap-1 iu:rounded-lg iu:border iu:border-solid iu:border-control ' +
                  'iu:p-[3px] iu:setup-short:p-0.5'}>
            {['Portrait', 'Landscape'].map(name => (
              <ToggleButton key={name} id={name} className={'iu:focus-ring iu:flex iu:h-8 iu:cursor-pointer ' +
                  'iu:items-center iu:justify-center iu:gap-2 iu:rounded-md iu:border-0 iu:bg-transparent ' +
                  'iu:text-muted iu:data-hovered:bg-hover iu:data-selected:bg-selected iu:data-selected:font-bold ' +
                  'iu:data-selected:text-accent iu:setup-short:h-[26px]'}>
                <span aria-hidden="true" className={'iu:rounded-[2px] iu:border iu:border-solid iu:border-current ' +
                    (name === 'Portrait' ? 'iu:h-3.5 iu:w-2.5' : 'iu:h-2.5 iu:w-3.5')}/>
                {name}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          <hr className="iu:mt-5 iu:mb-3 iu:h-px iu:border-0 iu:bg-hairline"/>
          <fieldset aria-describedby={info.pageless ? noteId : undefined}
              className="iu:m-0 iu:min-w-0 iu:border-0 iu:p-0">
            <legend className="iu:mb-2 iu:p-0 iu:text-[17px] iu:font-bold iu:setup-short:mb-1 iu:setup-short:leading-5"
                >Margins</legend>
            <div className={PAIR}>
              {field('top')}
              {field('bottom')}
              {field('left')}
              {field('right')}
            </div>
          </fieldset>
          {info.pageless && (
            <p id={noteId} className="iu:mt-2 iu:mb-0 iu:text-sm iu:text-muted">Margins apply in Pages.</p>
          )}
        </div>
        <div role="alert" id={errorId} className={'iu:min-h-10 iu:flex-none iu:px-6 iu:text-sm iu:font-bold ' +
            'iu:text-error iu:setup-narrow:px-4 iu:setup-short:min-h-5 iu:setup-short:leading-[17px]'}>
          {problem?.message ?? (failed ? 'The page settings could not be applied. Try again.' : '')}
        </div>
      </div>
      <Preview values={preview} unit={unit} invalid={!!problem}/>
      <div className={'iu:col-span-full iu:flex iu:items-center iu:justify-end iu:gap-2 iu:border-0 iu:border-t ' +
          'iu:border-solid iu:border-hairline iu:px-6 iu:py-4 iu:setup-narrow:col-span-1 iu:setup-narrow:gap-1 ' +
          'iu:setup-narrow:pr-4 iu:setup-narrow:pl-0 iu:setup-narrow:py-3 iu:setup-short:py-1.5'}>
        <Button className={`${ACTION} iu:bg-transparent iu:text-accent iu:data-hovered:bg-hover`}
            onPress={onClose}>Cancel</Button>
        <Button type="submit" className={`${ACTION} iu:bg-accent iu:text-on-accent iu:data-hovered:underline`}>
          Apply
        </Button>
      </div>
    </form>
  );
}

interface ChoiceProps {
  readonly label: string;
  readonly names: string[];
  readonly value: string;
  readonly onChange: (value: string) => void;
}

/** A named choice with the same list and check mark as the quick paper picker. */
function Choice({label, names, value, onChange}: ChoiceProps) {
  const popover = useLayerClass(POPOVER);
  return (
    <Select value={value} onChange={key => key != null && onChange(String(key))}
        className="iu:min-w-0">
      <Label className={LABEL}>{label}</Label>
      <Button className={`${FIELD} iu:flex iu:cursor-pointer iu:items-center iu:gap-1 iu:data-hovered:border-muted`}>
        <SelectValue className={SELECT_VALUE}/>
        <ChevronDownIcon size={16}/>
      </Button>
      <Popover lang="en" className={popover} offset={4}>
        <ListBox className={LISTBOX}>
          {names.map(name => (
            <ListBoxItem key={name} id={name} textValue={name} className={OPTION}>
              <span className={OPTION_LABEL}>{name}</span>
              <span className={CHECK}><CheckIcon size={16}/></span>
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  );
}

/** A proportionate sheet with the usable rectangle. Only the dimensions are announced. */
function Preview({values, unit, invalid}: {values: Measurements, unit: PageUnit, invalid: boolean}) {
  const {width, height, top, bottom, left, right} = values;
  const w = width - left - right;
  const h = height - top - bottom;
  const complete = Object.values(values).every(Number.isFinite);
  const available = complete && w >= 0 && h >= 0;
  const scale = Math.min(199 / width, 258 / height);
  return (
    <div className={'iu:mr-6 iu:mb-6 iu:flex iu:min-w-0 iu:flex-col iu:items-center iu:justify-center iu:gap-5 ' +
        'iu:rounded-[10px] iu:bg-ground iu:setup-narrow:m-0 iu:setup-narrow:items-start iu:setup-narrow:rounded-none ' +
        'iu:setup-narrow:border-0 iu:setup-narrow:border-t iu:setup-narrow:border-solid ' +
        'iu:setup-narrow:border-hairline iu:setup-narrow:bg-surface iu:setup-narrow:pl-4'}>
      {available && scale > 0 && Number.isFinite(scale) && (
        <div aria-hidden="true" style={{width: width * scale, height: height * scale}}
            className="iu:relative iu:bg-(--itulau-ui-sheet-margin) iu:shadow-md iu:setup-narrow:hidden">
          <div className={'iu:absolute iu:border iu:border-dashed iu:bg-(--itulau-paper) ' +
              (invalid ? 'iu:border-(--itulau-ui-sheet-error)' : 'iu:border-(--itulau-ui-sheet-outline)')}
              style={{top: top * scale, bottom: bottom * scale, left: left * scale, right: right * scale}}/>
        </div>
      )}
      <output aria-label="Text area" className={'iu:text-center iu:text-sm iu:text-muted iu:setup-narrow:text-left ' +
          'iu:setup-short:text-[13px]'}>
        Text area
        <strong className={'iu:block iu:text-[17px] iu:setup-narrow:text-[15px] iu:setup-short:text-sm ' +
            (invalid ? 'iu:text-error' : 'iu:text-text')}>
          {available ? `${dimension(w, unit)} × ${dimension(h, unit)} ${unit}` : complete ? 'No room' : '—'}
        </strong>
      </output>
    </div>
  );
}

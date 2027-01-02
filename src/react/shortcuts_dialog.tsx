// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The keyboard shortcuts dialog, opened from Help. It lists every shortcut the editor knows, with
 * the keys for this platform.
 */
import {Button, Dialog, Heading, Modal, ModalOverlay} from 'react-aria-components';
import {Identifiers, getReadableShortcut} from '../index.ts';
import {DIALOG_OVERLAY} from './classes.ts';
import {englishControls} from './control_locale.tsx';
import {useLayerClass} from './theme.ts';

interface ShortcutsDialogProps {
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
}

/** Lists the keyboard shortcuts for the current platform. */
export function ShortcutsDialog({isOpen, onOpenChange}: ShortcutsDialogProps) {
  const overlayClass = useLayerClass(DIALOG_OVERLAY);
  return englishControls(
    <ModalOverlay lang="en" className={overlayClass} isOpen={isOpen} onOpenChange={onOpenChange} isDismissable>
      <Modal className={'iu:max-h-[85vh] iu:w-[min(520px,90vw)] iu:overflow-auto iu:rounded-[14px] iu:bg-surface ' +
          'iu:p-6 iu:text-text iu:shadow-popover'}>
        <Dialog className="iu:outline-none">
          <Heading slot="title" className="iu:m-0 iu:mb-3 iu:text-xl iu:font-bold">Keyboard shortcuts</Heading>
          <table className={'iu:w-full iu:border-collapse iu:[&_th]:text-left iu:[&_th]:text-[13px] ' +
              'iu:[&_th]:text-muted iu:[&_:is(th,td)]:border-0 iu:[&_:is(th,td)]:border-b ' +
              'iu:[&_:is(th,td)]:border-solid iu:[&_:is(th,td)]:border-hairline iu:[&_:is(th,td)]:px-1 ' +
              'iu:[&_:is(th,td)]:py-2 iu:[&_kbd]:font-mono'}>
            <thead>
              <tr>
                <th scope="col">Action</th>
                <th scope="col">Keys</th>
              </tr>
            </thead>
            <tbody>
              {Object.values(Identifiers).map((identifier) => (
                <tr key={identifier}>
                  <td>{identifier}</td>
                  <td><kbd>{getReadableShortcut(identifier)}</kbd></td>
                </tr>
              ))}
              <tr>
                <td>Move out of the document</td>
                <td><kbd>Esc</kbd>, then <kbd>Tab</kbd> or <kbd>Shift+Tab</kbd></td>
              </tr>
            </tbody>
          </table>
          <Button slot="close" className={'iu:focus-ring iu:mt-4 iu:h-10 iu:cursor-pointer iu:rounded-lg ' +
              'iu:border-0 iu:bg-accent iu:px-5 iu:font-bold iu:text-on-accent'}>Close</Button>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

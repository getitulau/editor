// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/events/event_target.ts.
 */
import {EventTarget} from '../../src/events/event_target.ts';
import type {Event} from '../../src/events/event.ts';

describe('EventTarget', () => {
  describe('dispatchEvent', () => {
    let parent: EventTarget;
    let child: EventTarget;

    beforeEach(() => {
      parent = new EventTarget();
      child = new EventTarget();
      child.setParentEventTarget(parent);
    });

    afterEach(() => {
      child.dispose();
      parent.dispose();
    });

    it('should copy the fields of a plain object without stopping propagation', () => {
      const received: [string, number, boolean][] = [];
      child.listen('change', (e: Event & {index: number}) =>
          received.push(['child', e.index, e.hasPropagationStopped()]));
      parent.listen('change', (e: Event & {index: number}) =>
          received.push(['parent', e.index, e.hasPropagationStopped()]));

      child.dispatchEvent({type: 'change', index: 2, propagationStopped: true});

      expect(received).toEqual([['child', 2, false], ['parent', 2, false]]);
    });

    it('skips the remaining listeners when the first listener disposes the target', () => {
      const listener = vi.fn();
      child.listen('change', () => child.dispose());
      child.listen('change', listener);
      child.listen('save', listener);

      child.dispatchEvent('change');
      child.dispatchEvent('save');

      expect(listener).not.toHaveBeenCalled();
    });

    it('should not reach the parent once a listener stops propagation', () => {
      const parentListener = vi.fn();
      child.listen('change', (e: Event) => e.stopPropagation());
      parent.listen('change', parentListener);

      child.dispatchEvent({type: 'change', index: 2});

      expect(parentListener).not.toHaveBeenCalled();
    });
  });
});

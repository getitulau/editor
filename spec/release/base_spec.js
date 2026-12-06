// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/base.js with DEBUG off, as in production builds.
 */
import {measurePerformance} from '../../src/base.js';

vi.mock('../../src/debug.js', () => ({DEBUG: false}));

describe('Test common helpers and utilities without DEBUG', () => {
  describe('measurePerformance', () => {
    it('should call function without performance measurement', () => {
      const tmp = console.log;
      const fn = vi.fn();
      console.log = vi.fn();

      measurePerformance('measurePerformance', fn);

      expect(fn).toHaveBeenCalledOnce();
      expect(console.log).not.toHaveBeenCalled();

      console.log = tmp;
    });
  });
});

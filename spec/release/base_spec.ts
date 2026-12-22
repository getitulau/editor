// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/base.ts with DEBUG off, as in production builds.
 */
import {measurePerformance} from '../../src/base.ts';

vi.mock('../../src/debug.ts', () => ({DEBUG: false}));

describe('Test common helpers and utilities without DEBUG', () => {
  describe('measurePerformance', () => {
    it('should call function without performance measurement', () => {
      const fn = vi.fn();
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});

      measurePerformance('measurePerformance', fn);

      expect(fn).toHaveBeenCalledOnce();
      expect(log).not.toHaveBeenCalled();
    });
  });
});

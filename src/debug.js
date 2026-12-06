// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Build flags. Debug-only code checks DEBUG, so production
 * builds leave it out.
 */

/**
 * True in development, in tests and in builds with the 'qa' mode. Production
 * builds replace it with false, which leaves debug-only code such as assertions
 * and timing logs out of the bundle.
 * @type {boolean}
 */
export const DEBUG = import.meta.env.DEV || import.meta.env.MODE === 'qa';

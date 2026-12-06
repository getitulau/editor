// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The example site's brand in the editor's title bar: the Itulau mark, which links to the project.
 */

/** The Itulau mark, as an SVG path. */
const MARK = 'M6 58C6 26 25.5 6 58.5 5.5C58.5 14.8 57 22.5 54 29.5C46.3 27.2 37.8 26.5 29.6 27C30.5 38 29.4 47.8 25 ' +
    '55.3C19.3 57.2 13.1 58 6 58ZM31.9 53.5C34.8 47.1 36.2 40.3 35.9 33.5C41.5 33.3 46.9 34.2 51.6 35.7Z';

export function Brand() {
  return (
    <a className="site-brand" href="https://github.com/getitulau/editor" aria-label="Itulau editor on GitHub">
      <svg viewBox="4 3.5 56.5 56.5" width="28" height="28" aria-hidden="true" focusable="false">
        <path fill="currentColor" d={MARK}/>
      </svg>
    </a>
  );
}

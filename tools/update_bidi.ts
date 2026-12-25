// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Generates compact direction and bracket tables from a Unicode Character Database directory.
 * Run node tools/update_bidi.ts <directory> from the repository root. See docs/TESTING.md.
 */
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const names = 'L R AL EN ES ET AN CS NSM BN B S WS ON LRE LRO RLE RLO PDF LRI RLI FSI PDI'.split(' ');
const defaults: Record<string, string> = {
  Left_To_Right: 'L', Right_To_Left: 'R', Arabic_Letter: 'AL', European_Terminator: 'ET',
};
const directory = process.argv[2];
const version = '18.0.0';

/** Rejects a mix of releases or a download that returned an error page. */
function data(name: string): string {
  const text = readFileSync(join(directory, name + '.txt'), 'utf8');
  if (!text.startsWith(`# ${name.split('/').at(-1)}-${version}.txt`)) {
    throw new Error(`Expected ${name}.txt from Unicode ${version}.`);
  }
  return text;
}

/** Applies the defaults for unassigned characters first, then the explicit assignments. */
function classRanges(): number[] {
  const classes = new Uint8Array(0x110000);
  const source = data('extracted/DerivedBidiClass');
  for (const prefix of ['# @missing: ', '']) {
    const pattern = new RegExp('^' + prefix + '([0-9A-F]+)(?:\\.\\.([0-9A-F]+))?\\s*;\\s*(\\w+)', 'gm');
    for (const [, start, end, name] of source.matchAll(pattern)) {
      const index = names.indexOf(defaults[name] ?? name);
      if (index < 0) {
        throw new Error('Unknown bidi class ' + name);
      }
      classes.fill(index, parseInt(start, 16), parseInt(end ?? start, 16) + 1);
    }
  }
  const ranges: number[] = [];
  for (let i = 0; i < classes.length; i++) {
    if (classes[i] !== classes[i - 1]) {
      ranges.push((i << 5) | classes[i]);
    }
  }
  return ranges;
}

/** Collects each open and close pair once. */
function brackets(): number[] {
  const pairs = [];
  for (const [, open, close] of data('BidiBrackets').matchAll(/^([0-9A-F]+); ([0-9A-F]+); o/gm)) {
    pairs.push(parseInt(open, 16), parseInt(close, 16));
  }
  return pairs;
}

/** Keeps numeric data in short rows so an update has a readable diff. */
function rows(values: number[]): string {
  const lines = [];
  for (let i = 0; i < values.length; i += 10) {
    lines.push('  ' + values.slice(i, i + 10).join(', ') + ',');
  }
  return lines.join('\n');
}

writeFileSync('src/i18n/bidi/data.ts', `// SPDX-License-Identifier: Unicode-3.0
// Copyright © 1991-2026 Unicode, Inc. See LICENSES/Unicode-3.0.txt.

/**
 * @fileoverview Unicode ${version} bidi classes and paired brackets, compacted by tools/update_bidi.ts.
 */
export const TYPES = {
${names.map((name, i) => '  ' + name + ': 1 << ' + i + ',').join('\n')}
};

// Each entry packs the first code point in a range above the five bits of its class index.
export const RANGES = new Uint32Array([
${rows(classRanges())}
]);

export const BRACKETS = [
${rows(brackets())}
];
`);

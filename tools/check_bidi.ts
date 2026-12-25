// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Runs the Unicode bidirectional conformance tests from a local UCD directory.
 * Both files exercise the resolver and the same visual ordering as wrapped lines.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {TYPES} from '../src/i18n/bidi/data.ts';
import {getBidiCharType, getEmbeddingLevels} from '../src/i18n/bidi/embedding_levels.ts';
import {visualOrder} from '../src/i18n/bidi/order.ts';

type Direction = 'ltr' | 'rtl' | 'auto';

// BidiTest describes sequences of classes. Supply a representative code point for each.
const samples = {
  L: 65, R: 0x05d0, EN: 48, ES: 43, ET: 36, AN: 0x660, CS: 44, B: 10, S: 9, WS: 32, ON: 33, BN: 0xad,
  NSM: 0x300, AL: 0x627, LRE: 0x202a, RLE: 0x202b, PDF: 0x202c, LRO: 0x202d, RLO: 0x202e,
  LRI: 0x2066, RLI: 0x2067, FSI: 0x2068, PDI: 0x2069,
} satisfies Record<keyof typeof TYPES, number>;

/** Checks one direction, excluding the formatting controls marked x under rule X9. */
function check(points: number[], direction: Direction, expected: string[], order: string, base?: number): void {
  const {levels, paragraphs} = getEmbeddingLevels(points, direction);
  if (base !== undefined) {
    assert.equal(paragraphs[0].level, base);
  }
  assert.equal(levels.length, expected.length);
  const indices: number[] = [];
  for (let i = 0; i < levels.length; i++) {
    if (expected[i] !== 'x') {
      assert.equal(levels[i], Number(expected[i]));
      indices.push(i);
    }
  }
  const positions = visualOrder(indices.map(i => levels[i]));
  assert.equal(positions.map(i => indices[i]).join(' '), order);
}

/** The character file specifies one direction per row. The class file uses a mask and shared expectations. */
function run(file: string, cases: number): void {
  const lines = readFileSync(join(process.argv[2], file + '.txt'), 'utf8').split('\n');
  assert.equal(lines[0].trim(), `# ${file}-18.0.0.txt`);
  let count = 0;
  let expected: string[] = [];
  let order = '';
  for (const [index, source] of lines.entries()) {
    const line = source.split('#')[0].trim();
    if (!line) {
      continue;
    }
    const fields = line.split(';').map(field => field.trim());
    try {
      if (line.startsWith('@Levels:')) {
        expected = line.slice(8).trim().split(/\s+/);
      } else if (line.startsWith('@Reorder:')) {
        order = line.slice(9).trim();
      } else if (file === 'BidiCharacterTest') {
        const direction = (['ltr', 'rtl', 'auto'] as const)[Number(fields[1])];
        const points = fields[0].split(' ').map(value => parseInt(value, 16));
        check(points, direction, fields[3].split(/\s+/), fields[4], Number(fields[2]));
        count++;
      } else {
        const points = fields[0].split(' ').map(name => samples[name as keyof typeof samples]);
        for (const [bit, direction] of (['auto', 'ltr', 'rtl'] as const).entries()) {
          if (parseInt(fields[1], 16) & (1 << bit)) {
            check(points, direction, expected, order);
            count++;
          }
        }
      }
    } catch (cause) {
      throw new Error(`Failed ${file}.txt at line ${index + 1}.`, {cause});
    }
  }
  assert.equal(count, cases);
  console.log(`${file} passed ${count} cases.`);
}

for (const [name, point] of Object.entries(samples)) {
  assert.equal(getBidiCharType(point), TYPES[name as keyof typeof TYPES]);
}
run('BidiCharacterTest', 91707);
run('BidiTest', 770241);

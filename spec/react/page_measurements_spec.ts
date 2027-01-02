// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Page setup keeps exact document values across display changes and names the side to correct.
 */
import {PaperSize} from '../../src/index.ts';
import {convertDraft, dimension, findProblem, measurements} from '../../src/react/page_measurements.ts';
import {fitsPaper} from '../../src/document/document_settings.ts';

const letter = {...PaperSize.Letter, top: 1, bottom: 1, left: 1, right: 1};

it('accepts either decimal separator and full-width digits and keeps unfinished text through a unit change', () => {
  const draft = {...letter, left: '1,25', right: '.75', top: '1.', bottom: ''};
  const converted = convertDraft(draft, 'in');
  expect(converted).toMatchObject({left: 1.25, right: 0.75, top: 1, bottom: ''});
  expect(measurements({...converted, bottom: '25,4'}, 'mm')).toEqual({...letter, left: 1.25, right: 0.75});
  expect(measurements({...letter, left: '１．２５', right: '０，７５'}, 'in'))
      .toEqual({...letter, left: 1.25, right: 0.75});
  for (const text of [' ', '.', '1,2,3', '1,000.5', '1e2', '0x10', '1 in', '-1']) {
    expect(findProblem(measurements({...letter, right: text}, 'in'), 'in')?.field).toBe('right');
  }
});

it('rounds only for display and suggests a margin that fits on metric paper', () => {
  const draft = {...letter, ...PaperSize.A4, right: 0.9, left: 7};
  expect(dimension(draft.width, 'in')).toBe('8.27');
  expect(convertDraft(draft, 'in')).toEqual(draft);
  expect(findProblem(draft, 'in', 'left')).toEqual({
    field: 'left', message: 'Use 6.36 in or less for the left margin.',
  });
  expect(findProblem({...draft, left: 6.36}, 'in')).toBeNull();
  expect(findProblem(draft, 'in', 'right')?.field).toBe('right');
});

it('agrees with the document at the one-inch text and 22-inch paper limits', () => {
  for (const width of [0.9, 1, 3.05, 4.25, 22, 22.01]) {
    for (const left of [0, 1.85, 3.26, 18]) {
      for (const right of [0, 0.2, 1]) {
        const sheet = {...letter, width, left, right};
        expect(findProblem(sheet, 'in') === null).toBe(fitsPaper(sheet, sheet));
        const rotated = {...letter, height: width, top: left, bottom: right};
        expect(findProblem(rotated, 'mm') === null).toBe(fitsPaper(rotated, rotated));
      }
    }
  }
});

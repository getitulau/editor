// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview A course syllabus set in Atkinson Hyperlegible Next, with bold paragraphs as section titles. The
 * interface tests and the benchmarks open it with `?doc=syllabus`, and their expectations follow its text and layout.
 */
import type {ExampleDocument} from './example_document.ts';

interface TextOptions {
  readonly size?: number;
  readonly bold?: boolean;
}

const BODY = {size: 12};
const SECTION = {size: 16, bold: true};
const SUBSECTION = {size: 13, bold: true};

/** @return The content of a paragraph or a list item: the text in one font. */
function content(text: string, {size = 12, bold = false}: TextOptions = {}) {
  const offsets = [{start: 0, end: [...text].length}];
  return {
    text,
    nodeStyles: {textAlign: 'left'},
    styles: {
      font: [{variation: `Atkinson Hyperlegible Next:${bold ? 'n7' : 'n4'}`, size, offsets}],
    },
    defaultStyles: {font: {variation: `Atkinson Hyperlegible Next:${bold ? 'n7' : 'n4'}`, size}},
  };
}

function paragraph(text: string, options?: TextOptions) {
  return {nodeType: 'paragraph', content: content(text, options)};
}

function list(items: readonly string[]) {
  return {nodeType: 'list', childNodes: items.map((text) => ({nodeType: 'list-item', content: content(text, BODY)}))};
}

const SYLLABUS = [
  paragraph('Biology 101: Introduction to Biology', {size: 22, bold: true}),
  paragraph('Fall 2026 · Instructor: Maya Chen · Room S-204', {size: 11}),
  paragraph('Course description', SECTION),
  paragraph('This course introduces how living things are built and how they work, from single cells to whole ' +
      'ecosystems. Labs meet every week and count toward your grade.', BODY),
  paragraph('Learning outcomes', SECTION),
  list([
    'Explain how cells are organized and how they divide.',
    'Describe how energy flows through living systems.',
    'Design and run a simple experiment, and report what you found.',
  ]),
  paragraph('Schedule', SECTION),
  paragraph('Weeks 1–5', SUBSECTION),
  paragraph('Cells, membranes and energy. The readings are chapters 1 to 5.', BODY),
  paragraph('Weeks 6–10', SUBSECTION),
  paragraph('Genetics, evolution and ecosystems. The midterm exam is in week 8.', BODY),
  paragraph('Grading', SECTION),
  list(['Labs: 30%', 'Quizzes: 20%', 'Midterm exam: 20%', 'Final exam: 30%']),
  paragraph('Lab safety rules', {size: 12, bold: true}),
  paragraph('Students must follow all lab rules to stay safe around hazardous materials. Wear closed shoes and ' +
      'safety glasses in every lab.', BODY),
  paragraph('Accommodations', SECTION),
  paragraph('If you need accommodations, contact the accessibility office in the first two weeks of the term. ' +
      'Your instructor will work with you and the office to arrange them.', BODY),
];

export const syllabus: ExampleDocument = {title: 'Biology 101 · Syllabus', content: SYLLABUS};

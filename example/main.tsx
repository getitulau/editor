// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The example site: the ready-made editor on the showcase, a tour of what the editor renders.
 * `?doc=syllabus` opens a short course syllabus instead, the document the interface tests and benchmarks use.
 * `?copies=N` repeats the document N times, to try long documents, `?layout=flow` opens it as one continuous sheet
 * instead of pages, and `?paper=A4` sets it on another paper size.
 */
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import '../src/styles/page.css';
import '../src/styles/fonts.css';
import '../src/styles/editor.css';
import '../src/styles/ui-fonts.css';
import '../src/styles/ui.css';
import './site.css';
import {DocumentEditor} from '../src/react/index.ts';
import {documentModel} from './example_document.ts';
import type {ExampleDocument} from './example_document.ts';
import {showcase} from './showcase_document.ts';
import {syllabus} from './syllabus_document.ts';
import {Brand} from './brand.tsx';

/** The documents the site opens, by the name `?doc=` gives. */
const DOCUMENTS: Readonly<Record<string, ExampleDocument>> = {showcase, syllabus};

const params = new URLSearchParams(location.search);
const name = params.get('doc') ?? 'showcase';
const model = documentModel(Object.hasOwn(DOCUMENTS, name) ? DOCUMENTS[name] : showcase, {
  copies: Math.max(1, Math.min(1000, Number(params.get('copies')) || 1)),
  pageless: params.get('layout') === 'flow',
  paperSize: params.get('paper') ?? 'Letter',
});
const theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

const root = document.getElementById('root');
if (!root) {
  throw new Error('The page has no #root element.');
}
createRoot(root).render(
  <StrictMode>
    <DocumentEditor model={model} defaultTheme={theme} brand={<Brand/>}/>
  </StrictMode>,
);

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Loads the files of a document font together. A host can await registerFontFamily() before opening
 * a document or applying a new family. Registrations belong to the page and survive closing an editor.
 */
import {bundledFonts} from './bundled_fonts.ts';

export interface FontSource {
  /** A URL or the bytes of one TTF or OTF file. */
  readonly source: string | ArrayBuffer;
  readonly style?: 'normal' | 'italic' | 'oblique';
  /** A CSS weight, 400 by default, or the inclusive range of a variable face. */
  readonly weight?: number | readonly [number, number];
}

const families = new Map<string, Promise<void>>();

/**
 * Registers all the faces of a family together. A failed registration leaves the name free for another attempt.
 * A family already loading or registered cannot be replaced because text measurements depend on its files.
 * Registration alone doesn't add the family to the font picker.
 */
export async function registerFontFamily(name: string, sources: readonly FontSource[]): Promise<void> {
  const key = name.toLowerCase();
  if (families.has(key)) {
    throw new Error(`The font family “${name}” is already registered.`);
  }
  if (!name.trim() || /[,:"'\n\r]/.test(name) || !sources.length) {
    throw new Error('Give the font family a name and at least one face.');
  }

  const loading = loadFaces(name, sources);
  families.set(key, loading);
  try {
    await loading;
  } catch (error) {
    families.delete(key);
    throw error;
  }
}

/** Reopens share both in-flight loads and completed registrations. */
export async function loadFontFamily(name: string): Promise<void> {
  const family = families.get(name.toLowerCase());
  if (family) {
    return family;
  }

  const sources = bundledFonts.get(name);
  if (!sources) {
    throw new Error(`Register the font family “${name}” before opening the document.`);
  }
  return registerFontFamily(name, sources);
}

async function loadFaces(name: string, sources: readonly FontSource[]): Promise<void> {
  const faces = sources.map(({source, style = 'normal', weight = 400}) => {
    const [min, max] = typeof weight === 'number' ? [weight, weight] : weight;
    return {source, style, min, max};
  });
  for (let i = 0; i < faces.length; i++) {
    const {min, max, style} = faces[i];
    if (!(min >= 1 && min <= max && max <= 1000)) {
      throw new Error('Give the face a weight or an ascending range from 1 to 1000.');
    }
    for (let j = 0; j < i; j++) {
      const other = faces[j];
      if (style === other.style && min <= other.max && max >= other.min) {
        throw new Error(`Two faces of “${name}” cover the same style and weight.`);
      }
    }
  }

  const loaded = await Promise.all(faces.map(async ({source, style, min, max}) => {
    const bytes = typeof source === 'string' ? await fetchFont(source) : source;
    const signature = bytes.byteLength >= 4 && new DataView(bytes).getUint32(0);
    if (signature !== 0x00010000 && signature !== 0x4f54544f) {
      throw new Error(`Use a TTF or OTF file for “${name}”.`);
    }
    const weight = min === max ? String(min) : `${min} ${max}`;
    return new FontFace(name, bytes, {style, weight}).load();
  }));
  for (const face of loaded) {
    document.fonts.add(face);
  }
}

async function fetchFont(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url, {signal: AbortSignal.timeout(60000)});
  if (!response.ok) {
    throw new Error(`The font request failed (HTTP ${response.status}).`);
  }
  return response.arrayBuffer();
}

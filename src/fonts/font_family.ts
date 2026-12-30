// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Loads the files of a document font together. A host can await registerFontFamily() before opening
 * a document or applying a new family. Registrations belong to the page and survive closing an editor.
 */
import {bundledFonts} from './bundled_fonts.ts';
import type {Font} from './font.ts';
import type {ShapingFace, ShapingFont} from './shaping.ts';

export interface FontSource {
  /** A URL or the bytes of one TTF or OTF file. */
  readonly source: string | ArrayBuffer;
  readonly style?: 'normal' | 'italic' | 'oblique';
  /** A CSS weight, 400 by default, or the inclusive range of a variable face. */
  readonly weight?: number | readonly [number, number];
}

interface RegisteredFace {
  readonly style: string;
  readonly min: number;
  readonly max: number;
  readonly face: ShapingFace;
}

const registered = new Map<string, RegisteredFace[]>();
const families = new Map<string, Promise<void>>();

/** Every face waits for the same import. Safari 26 can resolve a repeated one before the module is ready. */
let shaping: Promise<{ShapingFace: typeof ShapingFace}> | undefined;

/** A failed family can be registered again without reloading the page. */
export class FontLoadError extends Error {
  constructor(readonly families: readonly string[], cause?: unknown) {
    const names = families.map((family) => `“${family}”`).join(', ');
    super(`Could not load ${names}.${cause instanceof Error && cause.message ? ' ' + cause.message : ''}`, {cause});
  }
}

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
  const key = name.toLowerCase();
  const family = families.get(key);
  if (family) {
    return family;
  }

  const bundled = [...bundledFonts].find(([family]) => family.toLowerCase() === key);
  if (!bundled) {
    throw new FontLoadError([name]);
  }
  return registerFontFamily(...bundled);
}

/** A local font outside the registry has no matching file for measurement. */
export function hasFontFamily(name: string): boolean {
  return registered.has(name.toLowerCase());
}

/** Match the CSS style first, then the weight within it. */
export function getShapingFont(font: Font): ShapingFont {
  const family = registered.get(font.getName().toLowerCase());
  if (!family) {
    throw new Error('Load the document fonts before measuring text.');
  }

  const style = font.getCssStyle();
  const alternate = style === 'oblique' ? 'italic' : 'oblique';
  const match = family.find((f) => f.style === style) ?? family.find((f) => f.style === alternate) ?? family[0];
  const weight = Number(font.getCssWeight());
  let best = match;
  for (const face of family) {
    if (face.style === match.style && distance(face, weight) < distance(best, weight)) {
      best = face;
    }
  }
  return best.face.atWeight(Math.max(best.min, Math.min(weight, best.max)));
}

// CSS searches toward 500 first between 400 and 500. Below 400 it prefers lighter faces, above 500 heavier ones.
// A penalty of 1000 puts every weight in the preferred direction before any weight in the other direction.
function distance(face: RegisteredFace, weight: number): number {
  if (weight < face.min) {
    if (weight >= 400 && face.min <= 500) {
      return face.min - weight;
    }
    return face.min - weight + (weight <= 500 ? 2000 : 0);
  }
  if (weight > face.max) {
    return weight - face.max + (weight >= 400 ? 1000 : 0);
  }
  return 0;
}

/** Loads the faces in parallel and registers the family only when all of them are ready. */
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
    const weight = min === max ? String(min) : `${min} ${max}`;
    // A failed module import needs a page reload. Only the font file can be retried here.
    const [{ShapingFace}, {browser, bytes}] = await Promise.all([
      shaping ??= import('./shaping.ts'), loadFace(name, source, {style, weight}),
    ]);
    const face = new ShapingFace(bytes);
    return {browser, face, style, min, max};
  }));
  for (const {browser} of loaded) {
    document.fonts.add(browser);
  }
  registered.set(name.toLowerCase(), loaded);
}

async function loadFace(name: string, source: string | ArrayBuffer, descriptors: FontFaceDescriptors) {
  try {
    const bytes = typeof source === 'string' ? await fetchFont(source) : source;
    const signature = bytes.byteLength >= 4 && new DataView(bytes).getUint32(0);
    if (signature !== 0x00010000 && signature !== 0x4f54544f) {
      throw new Error('Use a TTF or OTF file.');
    }
    const browser = new FontFace(name, bytes, descriptors);
    await browser.load();
    return {browser, bytes};
  } catch (error) {
    throw new FontLoadError([name], error);
  }
}

/** Retry one interrupted transfer or temporary server error within the original deadline. */
async function fetchFont(url: string): Promise<ArrayBuffer> {
  const signal = AbortSignal.timeout(60000);
  for (let attempt = 0; ; attempt++) {
    if (attempt) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      signal.throwIfAborted();
    }
    try {
      const response = await fetch(url, {signal});
      if (response.ok) {
        return await response.arrayBuffer();
      }
      if (!attempt && [408, 500, 502, 503, 504].includes(response.status) && !response.headers.has('Retry-After')) {
        continue;
      }
      throw new Error(`The font request failed (HTTP ${response.status}).`);
    } catch (error) {
      if (attempt || signal.aborted || !(error instanceof TypeError)) {
        throw error;
      }
    }
  }
}

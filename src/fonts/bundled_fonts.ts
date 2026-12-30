// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Document font files by family. Import the URLs separately so a host downloads only the families
 * it configures, even in the library build.
 */
import {NOT_DEF_FONT} from '../base.ts';
import type {FontSource} from './font_family.ts';
import notDef from '../../assets/fonts/adobe_notdef/AND-Regular.otf?no-inline';
import atkinson from '../../assets/fonts/atkinson_hyperlegible_next/AtkinsonHyperlegibleNext.ttf?no-inline';
import atkinsonItalic from
    '../../assets/fonts/atkinson_hyperlegible_next/AtkinsonHyperlegibleNext-Italic.ttf?no-inline';
import dejaVuSans from '../../assets/fonts/dejavu_sans/DejaVuSans.ttf?no-inline';
import dejaVuSansItalic from '../../assets/fonts/dejavu_sans/DejaVuSans-Oblique.ttf?no-inline';
import dejaVuSansBold from '../../assets/fonts/dejavu_sans/DejaVuSans-Bold.ttf?no-inline';
import dejaVuSansBoldItalic from '../../assets/fonts/dejavu_sans/DejaVuSans-BoldOblique.ttf?no-inline';
import dejaVuSansMono from '../../assets/fonts/dejavu_sans_mono/DejaVuSansMono.ttf?no-inline';
import dejaVuSansMonoItalic from '../../assets/fonts/dejavu_sans_mono/DejaVuSansMono-Oblique.ttf?no-inline';
import dejaVuSansMonoBold from '../../assets/fonts/dejavu_sans_mono/DejaVuSansMono-Bold.ttf?no-inline';
import dejaVuSansMonoBoldItalic from '../../assets/fonts/dejavu_sans_mono/DejaVuSansMono-BoldOblique.ttf?no-inline';
import liberationMono from '../../assets/fonts/liberation_mono/LiberationMono-Regular.ttf?no-inline';
import liberationMonoItalic from '../../assets/fonts/liberation_mono/LiberationMono-Italic.ttf?no-inline';
import liberationMonoBold from '../../assets/fonts/liberation_mono/LiberationMono-Bold.ttf?no-inline';
import liberationMonoBoldItalic from '../../assets/fonts/liberation_mono/LiberationMono-BoldItalic.ttf?no-inline';
import liberationSans from '../../assets/fonts/liberation_sans/LiberationSans-Regular.ttf?no-inline';
import liberationSansItalic from '../../assets/fonts/liberation_sans/LiberationSans-Italic.ttf?no-inline';
import liberationSansBold from '../../assets/fonts/liberation_sans/LiberationSans-Bold.ttf?no-inline';
import liberationSansBoldItalic from '../../assets/fonts/liberation_sans/LiberationSans-BoldItalic.ttf?no-inline';
import liberationSerif from '../../assets/fonts/liberation_serif/LiberationSerif-Regular.ttf?no-inline';
import liberationSerifItalic from '../../assets/fonts/liberation_serif/LiberationSerif-Italic.ttf?no-inline';
import liberationSerifBold from '../../assets/fonts/liberation_serif/LiberationSerif-Bold.ttf?no-inline';
import liberationSerifBoldItalic from '../../assets/fonts/liberation_serif/LiberationSerif-BoldItalic.ttf?no-inline';
import roboto from '../../assets/fonts/roboto/Roboto.ttf?no-inline';
import robotoItalic from '../../assets/fonts/roboto/Roboto-Italic.ttf?no-inline';

export const bundledFonts = new Map<string, readonly FontSource[]>([
  [NOT_DEF_FONT, [
    {source: notDef},
  ]],
  ['Atkinson Hyperlegible Next', [
    {source: atkinson, weight: [200, 800]},
    {source: atkinsonItalic, style: 'italic', weight: [200, 800]},
  ]],
  ['DejaVu Sans', [
    {source: dejaVuSans},
    {source: dejaVuSansItalic, style: 'italic'},
    {source: dejaVuSansBold, weight: 700},
    {source: dejaVuSansBoldItalic, style: 'italic', weight: 700},
  ]],
  ['DejaVu Sans Mono', [
    {source: dejaVuSansMono},
    {source: dejaVuSansMonoItalic, style: 'italic'},
    {source: dejaVuSansMonoBold, weight: 700},
    {source: dejaVuSansMonoBoldItalic, style: 'italic', weight: 700},
  ]],
  ['Liberation Mono', [
    {source: liberationMono},
    {source: liberationMonoItalic, style: 'italic'},
    {source: liberationMonoBold, weight: 700},
    {source: liberationMonoBoldItalic, style: 'italic', weight: 700},
  ]],
  ['Liberation Sans', [
    {source: liberationSans},
    {source: liberationSansItalic, style: 'italic'},
    {source: liberationSansBold, weight: 700},
    {source: liberationSansBoldItalic, style: 'italic', weight: 700},
  ]],
  ['Liberation Serif', [
    {source: liberationSerif},
    {source: liberationSerifItalic, style: 'italic'},
    {source: liberationSerifBold, weight: 700},
    {source: liberationSerifBoldItalic, style: 'italic', weight: 700},
  ]],
  ['Roboto', [
    {source: roboto, weight: [100, 900]},
    {source: robotoItalic, style: 'italic', weight: [100, 900]},
  ]],
]);

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The blinking caret the editor draws, since the browser draws none for text it doesn't
 * lay out. The selection places it at a range offset and shows it while the selection is collapsed. It
 * leans while the font at the selection is italic.
 */
import {RuntimeTextStylesConfiguration} from './text/runtime_text_styles_configuration.js';
import {RuntimeTextStylesConfigurationEventType} from './text/runtime_text_styles_configuration_event_type.ts';
import {getBounds, setUnselectable} from './utils/style.ts';
import {Component} from './ui/component.ts';
import {listen} from './events/events.ts';
import type {RangeOffset} from './range/range_offset.ts';
import type {Event} from './events/event.ts';

export class Caret extends Component {
  /** CSS class of the caret element. */
  static readonly CSS_CLASS = 'itulau-caret';

  /** The caret keeps the default div created by Component. */
  declare getElement: () => HTMLDivElement | null;

  /** Stays true through the hidden part of each blink. */
  private isVisible: boolean;

  /** The blink interval. */
  private blinkId?: number;

  private readonly runtimeTextStylesConfiguration: RuntimeTextStylesConfiguration;

  constructor() {
    super();

    this.isVisible = false;
    this.runtimeTextStylesConfiguration = RuntimeTextStylesConfiguration.getInstance();
  }

  override createDom(): void {
    super.createDom();

    let element = this.getElement()!;
    element.classList.add(Caret.CSS_CLASS);
    setUnselectable(element, true);
    this.hide();
  }

  override enterDocument(): void {
    super.enterDocument();

    listen(
        this.runtimeTextStylesConfiguration,
        RuntimeTextStylesConfigurationEventType.FONT_CONFIGURATION_CHANGE,
        this.handleRuntimeFontConfigurationChange, false, this);
    listen(
        this.runtimeTextStylesConfiguration,
        RuntimeTextStylesConfigurationEventType.SELECTION_CHANGE,
        this.handleRuntimeFontConfigurationChange, false, this);
  }

  /**
   * Moves the caret to a range offset, at the height of the text there. Puts the offset's node in the DOM
   * if it is out of it, to measure it.
   */
  updateCaretPositionFromRangeOffset(rangeOffset: RangeOffset): void {
    rangeOffset.getNode().requestAttach();
    const offsetBounds = rangeOffset.getNodeBounds();
    const element = this.getElement()!;
    const parentBounds = getBounds(element.parentElement!);
    const nodeBounds = getBounds(rangeOffset.getNode().getElement()!);
    const leftDelta = nodeBounds.left - parentBounds.left;
    const caretLeft = leftDelta + offsetBounds.left;
    const caretTop = offsetBounds.top + nodeBounds.top - parentBounds.top;

    element.style.left = caretLeft + 'px';
    element.style.top = caretTop + 'px';
    element.style.height = offsetBounds.height + 'px';
  }

  protected override disposeInternal(): void {
    this.hide();
    super.disposeInternal();
  }

  /** Hides the caret and stops its blinking. */
  hide(): void {
    clearInterval(this.blinkId);
    this.isVisible = false;
    this.getElement()!.style.visibility = 'hidden';
  }

  /** Shows the caret and starts it blinking. */
  show(): void {
    this.isVisible = true;
    this.getElement()!.style.visibility = 'visible';
    this.restartTimer();
  }

  /** Restarts the blinking, so a caret just shown stays visible for a whole second first. */
  restartTimer(): void {
    clearInterval(this.blinkId);

    if (!this.isVisible) { return; }

    const element = this.getElement()!;
    this.blinkId = setInterval(() => {
      element.style.visibility = 'hidden';
      setTimeout(() => {
        if (this.isVisible) {
          element.style.visibility = 'visible';
        }
      }, 400);
    }, 1000);
  }

  /**
   * Handles the font and selection changes of RuntimeTextStylesConfiguration.
   */
  private handleRuntimeFontConfigurationChange(e: Event): void {
    this.updateCaretTilt();
  }

  /**
   * Leans the caret while the font at the selection is italic.
   */
  private updateCaretTilt(): void {
    const element = this.getElement();
    const fontDetails = this.runtimeTextStylesConfiguration.getFontStyleConfiguration();

    if (element) {
      if (fontDetails && fontDetails.fontStyle === 'italic') {
        element.style.transform = 'rotate(10deg)';
      } else {
        element.style.transform = 'none';
      }
    }
  }
}

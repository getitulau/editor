// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Base class for objects that release resources on dispose.
 * Extend Disposable, release resources in disposeInternal(), and call
 * dispose() when the object is done.
 */

/**
 * Disposes an object if it is disposable.
 */
export function dispose(object: unknown): void {
  if (object && typeof (object as {dispose?: unknown}).dispose === 'function') {
    (object as {dispose(): void}).dispose();
  }
}

/**
 * Base class for objects that release listeners, DOM nodes or other resources
 * when they are no longer used. Subclasses override disposeInternal() and call
 * the parent implementation.
 */
export class Disposable {
  private disposed = false;

  /** Callbacks to run when the object is disposed. */
  private onDisposeCallbacks: Array<() => void> | null = null;

  /**
   * @return Whether the object has been disposed.
   */
  isDisposed(): boolean {
    return this.disposed;
  }

  /**
   * Disposes the object. Calling it again does nothing.
   */
  dispose(): void {
    if (!this.disposed) {
      this.disposed = true;
      this.disposeInternal();
    }
  }

  /**
   * Runs a callback when the object is disposed, or right away if it already
   * is.
   * @param scope Value of 'this' in the callback.
   */
  addOnDisposeCallback<T>(callback: (this: T) => void, scope?: T): void {
    if (this.disposed) {
      scope !== undefined ? callback.call(scope) : (callback as () => void)();
      return;
    }
    if (!this.onDisposeCallbacks) {
      this.onDisposeCallbacks = [];
    }
    this.onDisposeCallbacks.push(scope !== undefined ? callback.bind(scope) : callback as () => void);
  }

  /**
   * Disposes another object together with this one.
   */
  registerDisposable(disposable: unknown): void {
    this.addOnDisposeCallback(() => dispose(disposable));
  }

  /**
   * Releases the object's resources. Subclasses must call the parent
   * implementation.
   */
  protected disposeInternal(): void {
    if (this.onDisposeCallbacks) {
      while (this.onDisposeCallbacks.length) {
        this.onDisposeCallbacks.shift()!();
      }
    }
  }
}

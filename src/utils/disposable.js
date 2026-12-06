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
 * @param {*} object
 */
export function dispose(object) {
  if (object && typeof object.dispose === 'function') {
    object.dispose();
  }
}

/**
 * Base class for objects that release listeners, DOM nodes or other resources
 * when they are no longer used. Subclasses override disposeInternal() and call
 * the parent implementation.
 */
export class Disposable {
  constructor() {
    /**
     * @type {boolean}
     * @private
     */
    this.disposed_ = false;

    /**
     * Callbacks to run when the object is disposed.
     * @type {?Array<function()>}
     * @private
     */
    this.onDisposeCallbacks_ = null;
  }

  /**
   * @return {boolean} Whether the object has been disposed.
   */
  isDisposed() {
    return this.disposed_;
  }

  /**
   * Disposes the object. Calling it again does nothing.
   */
  dispose() {
    if (!this.disposed_) {
      this.disposed_ = true;
      this.disposeInternal();
    }
  }

  /**
   * Releases the object's resources. Subclasses must call the parent
   * implementation.
   * @protected
   */
  disposeInternal() {
    if (this.onDisposeCallbacks_) {
      while (this.onDisposeCallbacks_.length) {
        this.onDisposeCallbacks_.shift()();
      }
    }
  }

  /**
   * Runs a callback when the object is disposed, or right away if it already
   * is.
   * @param {function(this:T)} callback
   * @param {T=} scope Value of 'this' in the callback.
   * @template T
   */
  addOnDisposeCallback(callback, scope) {
    if (this.disposed_) {
      scope !== undefined ? callback.call(scope) : callback();
      return;
    }
    if (!this.onDisposeCallbacks_) {
      this.onDisposeCallbacks_ = [];
    }
    this.onDisposeCallbacks_.push(scope !== undefined ? callback.bind(scope) : callback);
  }

  /**
   * Disposes another object together with this one.
   * @param {*} disposable
   */
  registerDisposable(disposable) {
    this.addOnDisposeCallback(() => dispose(disposable));
  }
}

import '@testing-library/jest-dom/vitest'

// jsdom lacks <dialog> modal methods and scrolling. (Skipped in node-environment tests.)
if (typeof HTMLDialogElement !== 'undefined') {
  // Like current Chrome, return a Promise, so an effect that accidentally returns it fails in tests too.
  window.scrollTo = (() => Promise.resolve()) as unknown as typeof window.scrollTo
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
}

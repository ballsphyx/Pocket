import "@testing-library/jest-dom/vitest";

// jsdom has dialog elements but cannot open or close them. This does only what the tests need: it
// does not keep the rest of the page out of reach, which the end-to-end tests check instead.
HTMLDialogElement.prototype.showModal = function showModal() {
  this.open = true;
  this.querySelector<HTMLElement>("button, input, select, textarea")?.focus();
};
HTMLDialogElement.prototype.close = function close() {
  this.open = false;
};

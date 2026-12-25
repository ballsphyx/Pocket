import "@testing-library/jest-dom/vitest";
import { beforeEach } from "vitest";
import { mockWindowWidth } from "./test-helpers";

beforeEach(mockWindowWidth);

// jsdom has no layout, so nothing in it ever changes its size
window.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// jsdom has dialog elements but cannot open or close them. This does only what the tests need: it
// does not keep the rest of the page out of reach, which the end-to-end tests check instead.
HTMLDialogElement.prototype.showModal = function showModal() {
  this.open = true;
  this.querySelector<HTMLElement>("button, input, select, textarea")?.focus();
};
HTMLDialogElement.prototype.close = function close() {
  this.open = false;
};

// Runs before anything is drawn, so that a light page is never dark first. Rust sets the mode before the page loads.
{
  const mode = window.POCKET_MODE === "light" ? "light" : "dark";
  document.documentElement.dataset.mode = mode;
  // Until theme.css is there, this decides about the background
  document.querySelector('meta[name="color-scheme"]').content = mode;
}

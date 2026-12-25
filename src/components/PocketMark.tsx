/** The app's symbol: a sewn pocket. Always shown beside the app's name. */
export function PocketMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6 fill-none stroke-accent stroke-2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 3h16v12l-8 6-8-6z" />
      <path d="M4 8h16" />
    </svg>
  );
}

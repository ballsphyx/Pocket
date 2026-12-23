import { mockIPC } from "@tauri-apps/api/mocks";
import categories from "../../tests/fixtures/categories.json";

type CommandHandler = (args: Record<string, unknown>) => unknown;

/** Stands in for Rust in tests. Without a handler, commands answer as if nothing was ever saved. */
export function mockCommands(handlers: Record<string, CommandHandler> = {}) {
  const allHandlers: Record<string, CommandHandler> = {
    list_categories: () => categories,
    get_overview: () => ({ entries: [], hasMore: false, recentlyAdded: [], balanceCentavos: 0 }),
    ...handlers,
  };
  mockIPC((command, args) => {
    const handler = allHandlers[command];
    if (!handler) {
      throw new Error(`The test does not say how to answer ${command}`);
    }
    return handler((args ?? {}) as Record<string, unknown>);
  });
}

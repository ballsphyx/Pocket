import { mockIPC } from "@tauri-apps/api/mocks";
import categories from "../../tests/fixtures/categories.json";
import { EMPTY_OVERVIEW, WALLET } from "../test-helpers";
import type { BudgetPreview, DueLoan, LoanPreview, Look, Overview } from "./types";

type CommandHandler = (args: Record<string, unknown>) => unknown;

/**
 * Stands in for Rust in tests. Without a handler, commands answer as if only one account was ever
 * saved.
 */
export function mockCommands(handlers: Record<string, CommandHandler> = {}) {
  const allHandlers: Record<string, CommandHandler> = {
    get_look: (): Look => ({ mode: "dark", theme: "standard" }),
    set_look: () => null,
    set_window_mode: () => null,
    list_categories: () => categories,
    get_overview: (): Overview => ({
      ...EMPTY_OVERVIEW,
      accounts: [WALLET],
      balanceCentavos: WALLET.balanceCentavos,
    }),
    preview_budget: (): BudgetPreview => ({
      dayCount: 31,
      plannedCentavos: 0,
      leftToPlanCentavos: null,
    }),
    list_due_loans: (): DueLoan[] => [],
    preview_loan: (): LoanPreview => ({
      totalCentavos: null,
      paymentCentavos: null,
      lastPaymentCentavos: null,
    }),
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

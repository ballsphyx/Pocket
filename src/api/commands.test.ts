import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import categories from "../../tests/fixtures/categories.json";
import entry from "../../tests/fixtures/entry.json";
import entryInput from "../../tests/fixtures/entry-input.json";
import entryInputRequiredOnly from "../../tests/fixtures/entry-input-required-only.json";
import entryWithoutNote from "../../tests/fixtures/entry-without-note.json";
import notFoundError from "../../tests/fixtures/not-found-error.json";
import overview from "../../tests/fixtures/overview.json";
import storageError from "../../tests/fixtures/storage-error.json";
import validationError from "../../tests/fixtures/validation-error.json";
import { runCommand } from "./commands";
import type { Categories, Entry, EntryInput, FieldError, Overview } from "./types";

afterEach(clearMocks);

describe("runCommand", () => {
  it("passes the arguments on and returns the value", async () => {
    const handleCommand = vi.fn(() => entry);
    mockIPC(handleCommand);

    const result = await runCommand("find_entry", { id: 7 });

    expect(handleCommand).toHaveBeenCalledWith("find_entry", { id: 7 });
    expect(result).toEqual({ ok: true, value: entry });
  });

  it.each([
    ["validation", validationError],
    ["not-found", notFoundError],
    ["storage", storageError],
  ])("returns a %s error as Rust sent it", async (_, error) => {
    mockIPC(() => Promise.reject(error));

    expect(await runCommand("find_entry")).toEqual({ ok: false, error });
  });

  it.each([
    ["text", "command find_entry not found"],
    ["an unknown kind", { kind: "network", message: "/home/someone/pocket.db" }],
    ["nothing", undefined],
  ])("turns an unexpected failure with %s into a plain message", async (_, failure) => {
    mockIPC(() => Promise.reject(failure));

    expect(await runCommand("find_entry")).toEqual({
      ok: false,
      error: { kind: "storage", message: "Something went wrong. Please try again." },
    });
  });
});

/** JSON files have no literal types, so "income" is read as any text. */
type AsRead<T> = T extends string
  ? string
  : T extends object
    ? { [Key in keyof T]: AsRead<T[Key]> }
    : T;

describe("types shared with Rust", () => {
  it("match the shared examples", () => {
    // `npm run typecheck` checks these; they do nothing when run
    expectTypeOf<keyof typeof entry>().toEqualTypeOf<keyof Entry>();
    expectTypeOf(entry).toExtend<AsRead<Entry>>();
    expectTypeOf(entryWithoutNote).toExtend<AsRead<Entry>>();
    expectTypeOf<keyof typeof entryInput>().toEqualTypeOf<keyof EntryInput>();
    expectTypeOf(entryInput).toExtend<AsRead<EntryInput>>();
    expectTypeOf(entryInputRequiredOnly).toExtend<AsRead<EntryInput>>();
    expectTypeOf<keyof typeof overview>().toEqualTypeOf<keyof Overview>();
    expectTypeOf(overview).toExtend<AsRead<Overview>>();
    expectTypeOf(categories).toExtend<AsRead<Categories>>();
    expectTypeOf(validationError.fields).toExtend<AsRead<FieldError[]>>();
  });
});

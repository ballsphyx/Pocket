# Pocket Constitution

## Core Principles

### I. Safe Rust

- Code MUST NOT use `unsafe` unless there is a clear reason that safe Rust cannot satisfy.
- Every use of `unsafe` MUST have a short comment stating why it is needed and why it is sound.

Rationale: `unsafe` moves memory-safety checks from the compiler to the reader, so each use has to
justify itself.

### II. Explicit Error Handling

- Application code MUST NOT call `unwrap()`. Test code is exempt.
- Errors MUST be passed up with `?` when the current function cannot handle them.
- `expect("reason")` is allowed only when failure really is impossible, and the message MUST say
  why.
- Recoverable errors MUST be returned as `Result`. `panic!` is reserved for bugs.

Rationale: a user-facing app has to report failures it can recover from, not crash on them.

### III. Borrow Before Owning

- Functions that only read data MUST borrow it (`&str`, `&[T]`) instead of taking ownership.
- `.clone()` MUST NOT be added just to silence the borrow checker. Fix the ownership or lifetimes
  instead; clone only when a second owned value is needed.

Rationale: borrowing keeps APIs flexible, and needless clones hide design problems and cost memory.

### IV. Descriptive Naming

- Function names MUST say what the function does. A function whose behavior changes MUST be renamed
  to match.
- Names MUST follow the language's conventions: in Rust, `snake_case` functions and `PascalCase`
  types; in TypeScript, `camelCase` functions and `PascalCase` components and types.

Rationale: accurate names let a reader follow the code without opening every function.

### V. Test-First (NON-NEGOTIABLE)

- Tests MUST be written before the function they cover, and MUST fail before it is implemented.
- After implementation, those tests MUST be run and MUST pass before the work is considered done.
- When a bug is found during a run, a test that reproduces it MUST be written before the fix. The
  test MUST fail before the fix and pass after it.

Rationale: a test seen failing first proves that it checks the intended behavior, and bug tests stop
regressions.

### VI. Complete Test Coverage Levels

Every feature MUST be tested at all three levels:

- **Unit**: individual Rust functions, and frontend logic and components.
- **Integration**: modules working together, including Tauri commands and their frontend callers.
- **End-to-end**: the feature's primary user journeys through the running app.

Rationale: each level catches failures that the others miss, especially across the Rust and
TypeScript boundary.

### VII. User Interface Design

- Every screen, dialog, and component MUST follow every rule in `Designs/design.md`. Read it before
  any UI work.
- UI design rules MUST be written only in `Designs/design.md`. Its rules have the same authority as
  the principles in this constitution.

Rationale: one place for design rules keeps them complete and easy to find, and cannot contradict a
second copy.

## Technology Stack

- **Application logic**: Rust with Tauri. Business logic MUST live in Rust.
- **Frontend**: React, TypeScript, and Tailwind CSS. The frontend is limited to presentation,
  interaction, and UI state, and reaches application logic through Tauri's IPC.
- **Storage**: SQLite, stored locally on the user's device. All database access MUST go
  through Rust; the frontend MUST NOT query it directly.
- Replacing any of these technologies requires a constitution amendment.

## Development Workflow

1. Define the expected behavior, including the supported window sizes for UI work.
2. Write the tests and confirm that they fail.
3. Implement until those tests pass.
4. Run the unit, integration, and end-to-end suites. All MUST pass before the work is merged.
5. Review the change against every principle in this constitution and, for UI work, every rule in
   `Designs/design.md`.

## Governance

- **Authority**: This constitution takes precedence over other project practices and guidance.
- **Amendments**: A change MUST be made in this file or, for a UI design rule, in `Designs/design.md`.
  Its reason MUST be recorded in the commit message or pull request, and it MUST be approved by the
  project owner. If existing code no longer complies, the amendment MUST say how it will be brought
  into line. Changing a design rule also gives this constitution a new version.
- **Versioning**: Versions follow semantic versioning. MAJOR removes or redefines a principle or
  governance rule incompatibly, MINOR adds or materially expands a principle or section, and PATCH
  clarifies wording without changing meaning.
- **Compliance**: Every implementation plan and code review MUST check compliance. An exception MUST
  be documented with its reason and the simpler compliant alternative that was rejected.

**Version**: 1.14.0 | **Ratified**: 2026-12-23 | **Last Amended**: 2026-12-25

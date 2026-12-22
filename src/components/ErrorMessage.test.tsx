import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ErrorMessage } from "./ErrorMessage";

describe("ErrorMessage", () => {
  it("is announced at once", () => {
    render(<ErrorMessage>Not saved. Please try again.</ErrorMessage>);

    expect(screen.getByRole("alert")).toHaveTextContent("Not saved. Please try again.");
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RowActions } from "./RowActions";

describe("RowActions", () => {
  it.each(["Edit", "Delete"])("shows %s as only an icon, with its row in its name", (action) => {
    render(<RowActions details="GCash, E-wallet" onEdit={vi.fn()} onDelete={vi.fn()} />);

    const button = screen.getByRole("button", { name: `${action} GCash, E-wallet` });
    expect(button).toHaveTextContent("");
    expect(button.querySelector("svg")).toBeInTheDocument();
  });

  it("gives each action its own icon", () => {
    render(<RowActions details="GCash" onEdit={vi.fn()} onDelete={vi.fn()} />);

    const [edit, remove] = screen
      .getAllByRole("button")
      .map((button) => button.querySelector("path")?.getAttribute("d"));
    expect(edit).not.toBe(remove);
  });

  it.each(["Edit", "Delete"])("says %s in a tooltip when it is pointed at or has focus", async (action) => {
    render(<RowActions details="GCash" onEdit={vi.fn()} onDelete={vi.fn()} />);
    const button = screen.getByRole("button", { name: `${action} GCash` });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    await userEvent.hover(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent(action);
    await userEvent.unhover(button);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    await userEvent.tab();
    if (action === "Delete") {
      await userEvent.tab();
    }
    expect(button).toHaveFocus();
    expect(screen.getByRole("tooltip")).toHaveTextContent(action);
  });

  it("has Copy between Edit and Delete only where something can be copied", async () => {
    const onCopy = vi.fn();
    const { rerender } = render(
      <RowActions details="December" onEdit={vi.fn()} onCopy={onCopy} onDelete={vi.fn()} />,
    );
    const names = () =>
      screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"));
    expect(names()).toEqual(["Edit December", "Copy December", "Delete December"]);
    const button = screen.getByRole("button", { name: "Copy December" });
    expect(button).toHaveTextContent("");
    const icons = screen
      .getAllByRole("button")
      .map((other) => other.querySelector("path")?.getAttribute("d"));
    expect(new Set(icons).size).toBe(3);

    await userEvent.hover(button);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Copy");
    await userEvent.click(button);
    expect(onCopy).toHaveBeenCalledOnce();

    rerender(<RowActions details="December" onEdit={vi.fn()} onDelete={vi.fn()} />);
    expect(names()).toEqual(["Edit December", "Delete December"]);
  });

  it("does what the pressed button says, and shows only the actions it is given", async () => {
    const onDelete = vi.fn();
    render(<RowActions details="GCash" onDelete={onDelete} />);

    await userEvent.click(screen.getByRole("button"));

    expect(onDelete).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: /^Edit/ })).not.toBeInTheDocument();
  });
});

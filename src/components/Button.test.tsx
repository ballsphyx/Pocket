import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";

describe("Button", () => {
  it("runs its action when clicked", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);

    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("can be reached and pressed with the keyboard", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);

    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Save" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard(" ");

    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("does nothing while disabled", async () => {
    const onClick = vi.fn();
    render(
      <Button onClick={onClick} disabled>
        Save
      </Button>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onClick).not.toHaveBeenCalled();
  });

  it("submits a form only when asked to", async () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button>Cancel</Button>
        <Button type="submit">Save</Button>
      </form>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("is a whole card of glass, without the look of a control", () => {
    render(<Button variant="card">Wallet</Button>);

    const button = screen.getByRole("button", { name: "Wallet" });
    expect(button).toHaveClass("glass", "rounded-panel", "p-4", "text-left");
    // The text of a card has its own weight, and a class for the same property twice would be unclear
    for (const name of ["font-medium", "rounded-control", "py-2", "bg-accent"]) {
      expect(button).not.toHaveClass(name);
    }
  });

  it("can be only an icon, without a border, underline, or fill until it is pointed at", () => {
    render(
      <Button variant="plainIcon" accessibleName="Edit GCash">
        <svg />
      </Button>,
    );

    const classes = screen.getByRole("button").className.split(" ");
    expect(classes).toContain("hover:bg-control-hover");
    expect(classes.filter((name) => /^(glass|border|underline|bg-)/.test(name))).toEqual([]);
  });

  it("has a text color of its own on red, which is bright in every look", () => {
    render(<Button variant="danger">Delete</Button>);

    expect(screen.getByRole("button")).toHaveClass("bg-danger-solid", "text-on-danger");
    expect(screen.getByRole("button")).not.toHaveClass("text-ink");
  });

  it.each([
    "primary",
    "secondary",
    "danger",
    "quiet",
    "icon",
    "plainIcon",
    "page",
    "brand",
  ] as const)(
    "has the shape and text of every control as a %s button",
    (variant) => {
      render(
        <Button variant={variant} accessibleName="Name">
          Name
        </Button>,
      );

      expect(screen.getByRole("button")).toHaveClass(
        "min-h-10",
        "rounded-control",
        "py-2",
        "font-medium",
        "disabled:cursor-not-allowed",
        "disabled:opacity-60",
      );
    },
  );

  it.each(["page", "brand"] as const)("is quiet as a %s button", (variant) => {
    render(<Button variant={variant}>Income/Expense</Button>);

    const button = screen.getByRole("button", { name: "Income/Expense" });
    expect(button).not.toHaveClass("bg-accent");
    expect(button).not.toHaveClass("glass-control");
  });

  it("is solid white and marked when it is for the current page", () => {
    render(
      <Button variant="page" isCurrentPage>
        Income/Expense
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Income/Expense" });
    expect(button).toHaveClass("bg-accent", "text-canvas");
    expect(button).toHaveAttribute("aria-current", "page");
  });

  it("marks the current page without filling in the app's name", () => {
    render(
      <Button variant="brand" isCurrentPage>
        Pocket
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Pocket" });
    expect(button).toHaveAttribute("aria-current", "page");
    expect(button).not.toHaveClass("bg-accent");
  });

  it("is not marked when it is for another page", () => {
    render(<Button variant="page">Income/Expense</Button>);

    expect(screen.getByRole("button")).not.toHaveAttribute("aria-current");
  });

  it("is a piece of glass with a name when it shows only an icon", () => {
    render(
      <Button variant="icon" accessibleName="Navigation bar">
        <svg />
      </Button>,
    );

    expect(screen.getByRole("button", { name: "Navigation bar" })).toHaveClass("glass-control");
  });

  it("says whether what it controls is expanded, if it controls anything", () => {
    const { rerender } = render(<Button isExpanded>Bar</Button>);
    expect(screen.getByRole("button")).toHaveAttribute("aria-expanded", "true");

    rerender(<Button isExpanded={false}>Bar</Button>);
    expect(screen.getByRole("button")).toHaveAttribute("aria-expanded", "false");

    rerender(<Button>Bar</Button>);
    expect(screen.getByRole("button")).not.toHaveAttribute("aria-expanded");
  });
});

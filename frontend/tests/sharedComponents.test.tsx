import { fireEvent, render, screen } from "@testing-library/react";
import { Modal } from "../src/components/Modal";
import { TextField } from "../src/components/TextField";
import { ViewToggle } from "../src/components/ViewToggle";
import { Avatar } from "../src/components/Avatar";
import { Button } from "../src/components/Button";
import { Toast } from "../src/components/Toast";
import { Badge } from "../src/components/Badge";

test("password visibility can be toggled without losing the input value", (): void => {
  render(<TextField label="Password" type="password" defaultValue="example password" />);
  const input = screen.getByLabelText("Password");
  expect(input).toHaveAttribute("type", "password");
  fireEvent.click(screen.getByRole("button", { name: "Show password" }));
  expect(input).toHaveAttribute("type", "text");
  expect(input).toHaveValue("example password");
  fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
  expect(input).toHaveAttribute("type", "password");
});

test("a field associates validation errors with its input", (): void => {
  render(<TextField label="Email" error="Enter a valid email." />);
  expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByLabelText("Email")).toHaveAccessibleDescription("Enter a valid email.");
});

test("modal traps focus in both directions and restores it on close", (): void => {
  const onClose = jest.fn();
  const { rerender } = render(<>
    <button type="button">Open</button>
    <Modal open={false} title="Confirm" onClose={onClose}>Proceed?</Modal>
  </>);
  const trigger = screen.getByRole("button", { name: "Open" });
  trigger.focus();
  rerender(<>
    <button type="button">Open</button>
    <Modal open title="Confirm" onClose={onClose} footer={<button type="button">Confirm</button>}>Proceed?</Modal>
  </>);
  const dialog = screen.getByRole("dialog", { name: "Confirm" });
  const close = screen.getByRole("button", { name: "Close" });
  const confirm = screen.getByRole("button", { name: "Confirm" });

  expect(close).toHaveFocus();
  confirm.focus();
  rerender(<>
    <button type="button">Open</button>
    <Modal open title="Confirm" onClose={(): void => onClose()} footer={<button type="button">Confirm</button>}>Proceed?</Modal>
  </>);
  expect(confirm).toHaveFocus();
  close.focus();
  fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
  expect(confirm).toHaveFocus();
  fireEvent.keyDown(document, { key: "Tab" });
  expect(close).toHaveFocus();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(onClose).toHaveBeenCalledTimes(1);
  rerender(<>
    <button type="button">Open</button>
    <Modal open={false} title="Confirm" onClose={onClose}>Proceed?</Modal>
  </>);
  expect(trigger).toHaveFocus();
  expect(dialog).not.toBeInTheDocument();
});

test("view toggle reports the selected layout to its owner", (): void => {
  const onChange = jest.fn();
  render(<ViewToggle value="grid" onChange={onChange} />);
  expect(screen.getByRole("button", { name: "Grid view" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "List view" }));
  expect(onChange).toHaveBeenCalledWith("list");
});

test("badge supports tones and forwards HTML attributes", (): void => {
  render(<Badge tone="amber" data-testid="status-badge" title="Status">Pinned</Badge>);
  const badge = screen.getByTestId("status-badge");
  expect(badge).toHaveClass("badge", "badge--amber");
  expect(badge).toHaveAttribute("title", "Status");
  expect(badge).toHaveTextContent("Pinned");
});

test("loading buttons prevent duplicate actions", (): void => {
  const onClick = jest.fn();
  render(<Button loading onClick={onClick}>Save</Button>);
  const button = screen.getByRole("button", { name: "Please wait..." });
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(onClick).not.toHaveBeenCalled();
});

test("avatar derives initials from the supplied name and displays an uploaded image", (): void => {
  const { container, rerender } = render(<Avatar name="  Alex   Example " />);
  expect(screen.getByText("AE")).toBeInTheDocument();
  rerender(<Avatar name="Alex Example" src="data:image/png;base64,abc" />);
  expect(container.querySelector("img")).toHaveAttribute("src", "data:image/png;base64,abc");
  expect(screen.queryByText("AE")).not.toBeInTheDocument();
});

test("error toast announces the message and can be dismissed", (): void => {
  const onClose = jest.fn();
  render(<Toast tone="error" message="Could not save." onClose={onClose} />);
  expect(screen.getByRole("alert")).toHaveTextContent("Could not save.");
  fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

import { act, render, screen } from "@testing-library/react";
import { lazy } from "react";
import type { ReactElement } from "react";
import { RouteContent } from "../src/components/RouteContent";

test("announces loading until the requested page is available", async (): Promise<void> => {
  let resolve: (value: { default: () => ReactElement }) => void = (): void => { throw new Error("Page not requested"); };
  const pending = new Promise<{ default: () => ReactElement }>((done) => { resolve = done; });
  const Page = lazy(() => pending);
  render(<RouteContent><Page /></RouteContent>);
  expect(screen.getByRole("status")).toHaveTextContent("Loading page...");
  await act(async (): Promise<void> => { resolve({ default: () => <h1>Page ready</h1> }); await pending; });
  expect(screen.getByRole("heading", { name: "Page ready" })).toBeInTheDocument();
});

test("shows a safe recovery message if a page fails to load", async (): Promise<void> => {
  const errorLog = jest.spyOn(console, "error").mockImplementation(() => undefined);
  try {
    const Page = lazy(() => Promise.reject(new Error("Internal chunk details")));
    render(<RouteContent><Page /></RouteContent>);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load this page.");
    expect(screen.queryByText("Internal chunk details")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload page" })).toBeInTheDocument();
  } finally {
    errorLog.mockRestore();
  }
});

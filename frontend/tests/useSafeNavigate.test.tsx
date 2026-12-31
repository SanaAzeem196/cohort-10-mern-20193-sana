import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { ReactElement } from "react";
import { useSafeNavigate } from "../src/hooks/useSafeNavigate";

function NavigationExample(): ReactElement {
  const { navigateSafely, navigationError, clearNavigationError } = useSafeNavigate();
  return (
    <>
      <button type="button" onClick={(): void => { void navigateSafely("/next"); }}>Navigate</button>
      {navigationError && <p role="alert">{navigationError}
        <button type="button" onClick={clearNavigationError}>Dismiss</button>
      </p>}
    </>
  );
}

test("reports a navigation failure and clears it on retry", async (): Promise<void> => {
  const router = createMemoryRouter([
    { path: "/", element: <NavigationExample /> },
    { path: "/next", element: <h1>Next page</h1> }
  ]);
  jest.spyOn(router, "navigate").mockRejectedValueOnce(new Error("Internal details"));
  render(<RouterProvider router={router} />);

  fireEvent.click(screen.getByRole("button", { name: "Navigate" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not navigate. Please try again.");
  expect(screen.queryByText("Internal details")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Navigate" }));
  expect(await screen.findByRole("heading", { name: "Next page" })).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

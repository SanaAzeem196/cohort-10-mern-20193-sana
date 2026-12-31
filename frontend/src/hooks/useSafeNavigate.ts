import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { NavigateOptions, To } from "react-router-dom";

export function useSafeNavigate(): {
  navigateSafely: (to: To, options?: NavigateOptions) => Promise<void>;
  navigationError: string;
  clearNavigationError: () => void;
} {
  const navigate = useNavigate();
  const [navigationError, setNavigationError] = useState("");

  const navigateSafely = useCallback(async (to: To, options?: NavigateOptions): Promise<void> => {
    setNavigationError("");
    try {
      await navigate(to, options);
    } catch {
      setNavigationError("Could not navigate. Please try again.");
    }
  }, [navigate]);

  const clearNavigationError = useCallback((): void => setNavigationError(""), []);
  return { navigateSafely, navigationError, clearNavigationError };
}

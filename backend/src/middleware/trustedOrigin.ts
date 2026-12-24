import type { RequestHandler } from "express";

export function trustedOrigin(clientOrigin: string): RequestHandler {
  return (req, res, next): void => {
    const origin = req.get("Origin");
    if (req.method !== "GET" && origin && origin !== clientOrigin) {
      res.status(403).json({ success: false, error: { message: "Origin not allowed", code: "FORBIDDEN" } });
      return;
    }
    next();
  };
}

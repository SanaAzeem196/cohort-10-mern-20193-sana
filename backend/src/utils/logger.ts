import pino from "pino";

export const logger = pino({
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers.set-cookie",
      "res.headers.set-cookie",
      "req.body.password",
      "req.body.currentPassword",
      "req.body.newPassword",
      "req.body.dataUrl",
      "req.body.avatar",
      "req.body.token",
      "password",
      "currentPassword",
      "newPassword",
      "dataUrl",
      "avatar",
      "token",
      "cookie",
      "authorization"
    ],
    censor: "[REDACTED]"
  }
});

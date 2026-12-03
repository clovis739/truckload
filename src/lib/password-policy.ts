import { z } from "zod";

/** bcrypt compares at most 72 UTF-8 bytes. Reject longer inputs instead of silently truncating them. */
export const passwordInput = z.string().min(8, "Password must be at least 8 characters").refine(
  value => new TextEncoder().encode(value).length <= 72,
  "Password is too long. Please use a shorter password.",
);

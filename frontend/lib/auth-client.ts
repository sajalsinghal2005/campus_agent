import { createAuthClient } from "better-auth/react";

// The browser calls the same-origin /api/auth endpoint.
export const authClient = createAuthClient();

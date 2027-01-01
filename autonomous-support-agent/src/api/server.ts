import "dotenv/config";
import cookie from "@fastify/cookie";
import { login, logout } from "../auth/auth.service.js";
import Fastify from "fastify";
import cors from "@fastify/cors";
import { authenticate } from "../auth/auth.middleware.js";
import { runSupportWorkflow } from "../agents/orchestrator.js";
import "../config/openrouter.js";
import { addWorkflowClient } from "../events/workflow.events.js";
const app = Fastify({
  logger: true,
});

await app.register(cors, {
  origin: process.env.FRONTEND_URL || "http://localhost:3000",
  credentials: true,
});
app.get("/health", async () => {
  return {
    status: "OK",
    service: "Autonomous Support Resolution Agent",
  };
});

await app.register(cookie);
app.get(
  "/api/support/events",
  { preHandler: authenticate },
  async (request, reply) => {
    const customerId = request.customerId;

    if (!customerId) {
      return reply.status(401).send({
        error: "Authentication required",
      });
    }

    const origin = request.headers.origin;

    reply.hijack();

    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Access-Control-Allow-Origin": origin ?? "http://localhost:3000",
      "Access-Control-Allow-Credentials": "true",
    });

    reply.raw.write(": connected\n\n");

    addWorkflowClient(customerId, reply.raw);
  }
);
app.post(
  "/api/support",
  { preHandler: authenticate },
  async (request, reply) => {
    try {
      const body = request.body;
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return reply.status(400).send({
          error: "message is required",
        });
      }

      const message = (body as Record<string, unknown>).message;
      const customerId = request.customerId;

      if (!customerId) {
        return reply.status(401).send({
          error: "Authentication required",
        });
      }

      if (typeof message !== "string" || !message.trim()) {
        return reply.status(400).send({
          error: "message is required",
        });
      }

      const result = await runSupportWorkflow(message.trim(), customerId);

return reply.send({
  status: result.finalStatus,
  message: result.communicationOutput,
  action: result.resolutionOutput,
  execution: result.verificationOutput,
});
    } catch (error) {
  console.error("Support API Error:", error);

  return reply.status(500).send({
    error: "Support workflow failed",
  });
}
  }
);

app.post("/api/login", async (request, reply) => {
  const body = request.body as {
    customerId?: string;
    password?: string;
  };

  const { customerId, password } = body;

  if (!customerId || !password) {
    return reply.status(400).send({
      error: "customerId and password are required",
    });
  }

  const result = await login(customerId, password);

  if (!result.success) {
    return reply.status(401).send({
      error: result.message,
    });
  }

  if (!result.token) {
    return reply.status(500).send({
      error: "Login succeeded without a session token",
    });
  }

  reply.setCookie("session", result.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });

  return reply.send({
    success: true,
    customerId: result.customerId,
  });
});
app.post("/api/logout", async (request, reply) => {
  const token = request.cookies.session;

  if (token) {
    await logout(token);
  }

  reply.clearCookie("session", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/",
  });

  return reply.send({
    success: true,
    message: "Logged out successfully",
  });
});
const PORT = Number(process.env.PORT) || 4000;

try {
  await app.listen({
    port: PORT,
    host: "0.0.0.0",
  });

  console.log(`🚀 Support API running on http://localhost:${PORT}`);
} catch (error) {
  console.error("Support API Error:", error);
  process.exit(1);
}
import type { FastifyReply, FastifyRequest } from "fastify";
import crypto from "node:crypto";
import { prisma } from "../db/prisma.js";

declare module "fastify" {
  interface FastifyRequest {
    customerId?: string;
  }
}

function hashToken(token: string) {
  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");
}

export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const token = request.cookies.session;

  if (!token) {
    return reply.status(401).send({
      error: "Authentication required",
    });
  }

  const tokenHash = hashToken(token);

  const session = await prisma.session.findUnique({
    where: {
      tokenHash,
    },
    include: {
      user: true,
    },
  });

  if (!session || session.expiresAt <= new Date()) {
    return reply.status(401).send({
      error: "Invalid or expired session",
    });
  }

  request.customerId = session.user.customerId;
}
import bcrypt from "bcrypt";
import crypto from "node:crypto";
import { prisma } from "../db/prisma.js";

const SESSION_DAYS = 7;

export function hashToken(token: string) {
  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");
}
export async function logout(token: string) {
  const tokenHash = hashToken(token);

  await prisma.session.deleteMany({
    where: {
      tokenHash,
    },
  });

  return {
    success: true,
  };
}
const authPrisma = prisma as unknown as {
  user: {
    findUnique(args: {
      where: { customerId: string };
    }): Promise<{
      id: string;
      customerId: string;
      passwordHash: string;
    } | null>;
  };
  session: {
    create(args: {
      data: {
        userId: string;
        tokenHash: string;
        expiresAt: Date;
      };
    }): Promise<unknown>;
  };
};

export async function login(
  customerId: string,
  password: string
) {
  const user = await authPrisma.user.findUnique({
    where: {
      customerId,
    },
  });

  if (!user) {
    return {
      success: false,
      message: "Invalid customer ID or password.",
    };
  }

  const passwordValid = await bcrypt.compare(
    password,
    user.passwordHash
  );

  if (!passwordValid) {
    return {
      success: false,
      message: "Invalid customer ID or password.",
    };
  }

  const token = crypto.randomBytes(32).toString("hex");

  const tokenHash = hashToken(token);

  const expiresAt = new Date(
    Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000
  );

  const sessionPrisma = prisma as unknown as {
    session: {
      create(args: {
        data: {
          userId: string;
          tokenHash: string;
          expiresAt: Date;
        };
      }): Promise<unknown>;
    };
  };

  await sessionPrisma.session.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
    },
  });

  return {
    success: true,
    token,
    customerId: user.customerId,
  };

  
}
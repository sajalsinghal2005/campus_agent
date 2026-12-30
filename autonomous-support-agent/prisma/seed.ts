import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcrypt";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({ adapter });

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

async function main() {
  // Customers
  await prisma.customer.createMany({
    data: [
      {
        id: "CUS101",
        name: "Sajal Singhal",
        email: "sajal@example.com",
      },
      {
        id: "CUS102",
        name: "Rahul Sharma",
        email: "rahul@example.com",
      },
    ],
    skipDuplicates: true,
  });

  const passwordHash = await bcrypt.hash("test123", 10);

// Seed authentication data only when the generated Prisma client exposes it.
if ("user" in prisma) {
  await (prisma as typeof prisma & {
    user: {
      upsert: (args: {
        where: { customerId: string };
        update: { passwordHash: string };
        create: { customerId: string; passwordHash: string };
      }) => Promise<unknown>;
    };
  }).user.upsert({
    where: {
      customerId: "CUS101",
    },
    update: {
      passwordHash,
    },
    create: {
      customerId: "CUS101",
      passwordHash,
    },
  });
}

  // Orders
  await prisma.order.createMany({
    data: [
      {
        id: "ORD101",
        customerId: "CUS101",
        productName: "Wireless Headphones",
        amount: 2499,
        paymentStatus: "Paid",
        orderStatus: "In Transit",
        deliveryStatus: "Delayed",
        expectedDate: daysAgo(6),
      },
      {
        id: "ORD102",
        customerId: "CUS102",
        productName: "Mechanical Keyboard",
        amount: 3999,
        paymentStatus: "Paid",
        orderStatus: "Delivered",
        deliveryStatus: "On Time",
        expectedDate: daysAgo(8),
      },
      {
        id: "ORD103",
        customerId: "CUS101",
        productName: "Wireless Mouse",
        amount: 999,
        paymentStatus: "Paid",
        orderStatus: "Processing",
        deliveryStatus: "Pending",
        expectedDate: daysAgo(2),
      },
    ],
    skipDuplicates: true,
  });

  console.log("✅ Database seeded successfully");
}

main()
  .catch((error) => {
    console.error("❌ Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
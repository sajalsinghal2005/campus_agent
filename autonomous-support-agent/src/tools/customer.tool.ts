import { tool, type RunContext } from "@openai/agents";
import { z } from "zod";
import type { CustomerContext } from "../types/context.js";
import { prisma } from "../db/prisma.js";

export { type CustomerContext } from "../types/context.js";

export const getCustomerProfile = tool({
  name: "get_customer_profile",

  description: `
    Retrieve the authenticated customer's profile
    including name, email and account status.
  `,

  parameters: z.object({}),

  execute: async (
    _args,
    runContext?: RunContext<CustomerContext>
  ) => {
    const customerId = runContext?.context.customerId;

    if (!customerId) {
      return {
        success: false,
        message: "Customer identity is unavailable.",
      };
    }

    const customer = await prisma.customer.findUnique({
      where: {
        id: customerId,
      },
    });

    if (!customer) {
      return {
        success: false,
        message: "Customer not found.",
      };
    }

    return {
      success: true,
      customer: {
        customerId: customer.id,
        name: customer.name,
        email: customer.email,
        accountStatus: customer.accountStatus,
      },
    };
  },
});
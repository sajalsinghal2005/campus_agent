import { tool, type RunContext } from "@openai/agents";
import { z } from "zod";

export interface CustomerContext {
    customerId: string;
}

const customers = [
    {
        customerId: "CUS101",
        name: "Sajal Singhal",
        email: "sajal@example.com",
        accountStatus: "Active"
    },
    {
        customerId: "CUS102",
        name: "Rahul Sharma",
        email: "rahul@example.com",
        accountStatus: "Active"
    }
];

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
                message: "Customer identity is unavailable."
            };
        }

        const customer = customers.find(
            customer => customer.customerId === customerId
        );

        if (!customer) {
            return {
                success: false,
                message: "Customer not found."
            };
        }

        return {
            success: true,
            customer
        };
    }
});
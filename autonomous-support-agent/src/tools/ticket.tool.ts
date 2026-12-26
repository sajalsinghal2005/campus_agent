import { tool, type RunContext } from "@openai/agents";
import { z } from "zod";

export interface TicketContext {
    customerId: string;
}

const tickets: Array<{
    ticketId: string;
    customerId: string;
    issue: string;
    category: string;
    priority: string;
    status: string;
}> = [];

export const createTicket = tool({
    name: "create_support_ticket",

    description: `
        Create a support ticket for the authenticated customer.
        The ticket records the customer's issue, category and priority.
    `,

    parameters: z.object({
        issue: z.string(),
        category: z.string(),
        priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"])
    }),

    execute: async (
        args,
        runContext?: RunContext<TicketContext>
    ) => {
        const customerId = runContext?.context.customerId;

        if (!customerId) {
            return {
                success: false,
                message: "Customer identity is unavailable."
            };
        }

        const ticketId = `TKT${String(tickets.length + 1).padStart(3, "0")}`;

        const ticket = {
            ticketId,
            customerId,
            issue: args.issue,
            category: args.category,
            priority: args.priority,
            status: "OPEN"
        };

        tickets.push(ticket);

        return {
            success: true,
            ticket
        };
    }
});
import { tool, type RunContext } from "@openai/agents";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { ExecutionContext } from "../types/context.js";
import { prisma } from "../db/prisma.js";

export const createTicket = tool({
    name: "create_support_ticket",

    description: `
        Create a support ticket for the authenticated customer.
        The ticket records the customer's issue, category and priority.
    `,

    parameters: z.object({}),

    execute: async (
        _args,
        runContext?: RunContext<ExecutionContext>
    ) => {
        const context = runContext?.context;
        const customerId = context?.customerId;

        if (
            !customerId ||
            context.approvedAction !== "CREATE_SUPPORT_TICKET" ||
            !context.supportRequestId ||
            !context.customerIssue
        ) {
            return {
                success: false,
                message: "The execution request does not match the approved action and authenticated context."
            };
        }

        const ticketId = `TKT-${randomUUID()}`;

        const ticket = {
            ticketId,
            customerId,
            issue: context.customerIssue,
            category: context.issueCategory,
            priority: context.priority,
            status: "OPEN"
        };

        await prisma.workflowHistory.create({
            data: {
                supportRequestId: context.supportRequestId,
                agentName: "Support Ticket",
                input: context.customerIssue,
                output: JSON.stringify(ticket),
                status: "COMPLETED",
            },
        });

        return {
            success: true,
            ticket
        };
    }
});
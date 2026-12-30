import { tool, type RunContext } from "@openai/agents";
import { z } from "zod";
import type { ExecutionContext } from "../types/context.js";
import { prisma } from "../db/prisma.js";

async function executeDeliveryDelay(
    orderId: string,
    customerId?: string
) {
    if (!customerId) {
        return {
            success: false,
            message: "Customer identity is unavailable."
        };
    }

    if (!/^ORD\d+$/i.test(orderId)) {
        return {
            success: false,
            message: "A valid order ID is required."
        };
    }

    const order = await prisma.order.findFirst({
        where: {
            id: orderId,
            customerId,
        },
    });

    if (!order) {
        return {
            success: false,
            message: "Order not found for the authenticated customer."
        };
    }

    if (order.deliveryStatus === "Resolved") {
        return {
            success: true,
            action: "RESOLVE_DELIVERY_DELAY",
            customerId,
            orderId,
            status: "RESOLVED",
            message: "The delivery delay was already resolved."
        };
    }

    const currentDate = new Date().toISOString().split("T")[0];
    const expectedDate =
        order.expectedDate?.toISOString().slice(0, 10);

    if (
        order.orderStatus !== "In Transit" ||
        order.deliveryStatus !== "Delayed" ||
        !expectedDate ||
        expectedDate >= currentDate
    ) {
        return {
            success: false,
            message: "Order is not in transit beyond its expected delivery date."
        };
    }

    const startOfToday = new Date(`${currentDate}T00:00:00.000Z`);

    const updateResult = await prisma.order.updateMany({
        where: {
            id: order.id,
            customerId,
            orderStatus: "In Transit",
            deliveryStatus: "Delayed",
            expectedDate: {
                lt: startOfToday,
            },
        },
        data: {
            orderStatus: "Resolved",
            deliveryStatus: "Resolved",
        },
    });

    if (updateResult.count !== 1) {
        return {
            success: false,
            message: "The order changed before the delivery issue could be resolved."
        };
    }

    return {
        success: true,
        action: "RESOLVE_DELIVERY_DELAY",
        customerId,
        orderId,
        status: "RESOLVED",
        message: "Delivery delay resolution completed successfully."
    };
}

export const resolveDeliveryDelay = tool({
    name: "resolve_delivery_delay",

    description: `
        Resolve a delayed delivery for the authenticated customer.

        This action is allowed only when the Resolution Agent
        and Policy Agent have approved RESOLVE_DELIVERY_DELAY.

        The tool requires:
        - orderId: the delayed order ID
        - customerId: the authenticated customer ID
    `,

    parameters: z.object({
        orderId: z.string(),
        customerId: z.string()
    }),

    execute: async (
        args,
        runContext?: RunContext<ExecutionContext>
    ) => {
        const context = runContext?.context;

        if (
            !context?.customerId ||
            context.approvedAction !== "RESOLVE_DELIVERY_DELAY" ||
            args.orderId !== context.orderId ||
            args.customerId !== context.customerId
        ) {
            return {
                success: false,
                message: "The execution request does not match the approved action and authenticated context."
            };
        }

        return executeDeliveryDelay(
            args.orderId,
            context.customerId
        );
    }
});
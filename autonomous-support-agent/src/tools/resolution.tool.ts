import { tool } from "@openai/agents";
import { z } from "zod";

export async function executeDeliveryDelay(
    orderId: string,
    customerId?: string
) {
    if (!customerId) {
        return {
            success: false,
            message: "Customer identity is unavailable."
        };
    }

    const orders = [
        {
            orderId: "ORD101",
            customerId: "CUS101",
            deliveryStatus: "Delayed"
        },
        {
            orderId: "ORD102",
            customerId: "CUS102",
            deliveryStatus: "On Time"
        },
        {
            orderId: "ORD103",
            customerId: "CUS101",
            deliveryStatus: "Pending"
        }
    ];

    const order = orders.find(
        item => item.orderId === orderId
    );

    if (!order) {
        return {
            success: false,
            message: "Order not found."
        };
    }

    if (order.customerId !== customerId) {
        return {
            success: false,
            message: "Order does not belong to the authenticated customer."
        };
    }

    if (order.deliveryStatus !== "Delayed") {
        return {
            success: false,
            message: "Order is not currently marked as delayed."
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

    execute: async (args) => {
        return executeDeliveryDelay(
            args.orderId,
            args.customerId
        );
    }
});
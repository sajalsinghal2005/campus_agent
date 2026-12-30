import { tool, type RunContext } from "@openai/agents";
import { z } from "zod";
import type { CustomerContext } from "../types/context.js";
import { prisma } from "../db/prisma.js";

export const getCustomerOrders = tool({
    name: "get_customer_orders",

    description: `
        Retrieve order records belonging to the
        authenticated customer, including product details,
        payment status and delivery information.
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

        const customerOrders = await prisma.order.findMany({
            where: {
                customerId,
            },
            orderBy: {
                createdAt: "desc",
            },
        });

        if (customerOrders.length === 0) {
            return {
                success: false,
                message: "No orders found for this customer."
            };
        }

        return {
            success: true,
            totalOrders: customerOrders.length,
            orders: customerOrders.map((order) => ({
                orderId: order.id,
                customerId: order.customerId,
                product: order.productName,
                amount: order.amount,
                paymentStatus: order.paymentStatus,
                orderStatus: order.orderStatus,
                deliveryStatus: order.deliveryStatus,
                expectedDelivery: order.expectedDate?.toISOString().slice(0, 10) ?? "Unknown",
            })),
        };
    }
});
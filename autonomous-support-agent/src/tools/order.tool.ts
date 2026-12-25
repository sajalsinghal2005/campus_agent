import { tool, type RunContext } from "@openai/agents";
import { z } from "zod";

export interface CustomerContext {
    customerId: string;
}

const orders = [
    {
        orderId: "ORD101",
        customerId: "CUS101",
        product: "Wireless Headphones",
        amount: 2499,
        paymentStatus: "Paid",
        orderStatus: "In Transit",
        deliveryStatus: "Delayed",
        expectedDelivery: "2026-12-24"
    },
    {
        orderId: "ORD102",
        customerId: "CUS102",
        product: "Mechanical Keyboard",
        amount: 3999,
        paymentStatus: "Paid",
        orderStatus: "Delivered",
        deliveryStatus: "On Time",
        expectedDelivery: "2026-12-22"
    },
    {
        orderId: "ORD103",
        customerId: "CUS101",
        product: "Wireless Mouse",
        amount: 999,
        paymentStatus: "Paid",
        orderStatus: "Processing",
        deliveryStatus: "Pending",
        expectedDelivery: "2026-12-28"
    }
];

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

        const customerOrders = orders.filter(
            order => order.customerId === customerId
        );

        if (customerOrders.length === 0) {
            return {
                success: false,
                message: "No orders found for this customer."
            };
        }

        return {
            success: true,
            totalOrders: customerOrders.length,
            orders: customerOrders
        };
    }
});
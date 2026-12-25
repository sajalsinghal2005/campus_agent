import { Agent, tool, RunContext } from "@openai/agents";
import { z } from "zod";

interface CustomerContext {
    customerId: string;
}

// Simulated order database
const orders = [
    {
        orderId: "ORD101",
        customerId: "CUS101",
        product: "Wireless Headphones",
        status: "In Transit",
        paymentStatus: "Paid",
        deliveryStatus: "Delayed"
    },
    {
        orderId: "ORD102",
        customerId: "CUS102",
        product: "Mechanical Keyboard",
        status: "Delivered",
        paymentStatus: "Paid",
        deliveryStatus: "On Time"
    }
];

// Tool for retrieving customer orders
const getCustomerOrders = tool({
    name: "get_customer_orders",

    description: "Retrieve orders belonging to the current customer.",

    parameters: z.object({}),

    execute: async (
        _args,
        runContext?: RunContext<CustomerContext>
    ) => {
        const customerId = runContext?.context.customerId;

        if (!customerId) {
            return { error: "Customer identity is unavailable." };
        }

        const customerOrders = orders.filter(
            order => order.customerId === customerId
        );

        if (customerOrders.length === 0) {
            return { error: "No orders found for this customer." };
        }

        return customerOrders;
    }
});

// Investigation Agent
export const investigationAgent = new Agent<CustomerContext>({
    name: "Investigation Agent",

    model: "nvidia/nemotron-3.5-super-vl:free",

    modelSettings: {
        maxTokens: 700,
    },

    instructions: `
        You are the Investigation Agent of an autonomous
        customer support system.

        Your responsibilities are:

        1. Analyze the customer issue received from the Intake Agent.
        2. Identify what information is required.
        3. Use available tools to retrieve relevant records.
        4. Verify order, payment and delivery information.
        5. Identify missing or conflicting information.
        6. Generate a factual investigation report.

        Never fabricate customer or order information.
        Do not issue refunds or modify customer records.
        If insufficient information is available, state what is missing.
        If multiple orders match the complaint, request clarification.

        Return a report containing:

        - Customer issue
        - Relevant order
        - Current order status
        - Payment status
        - Investigation findings
        - Missing information
    `,

    tools: [getCustomerOrders]
});
import {
  run,
  setDefaultOpenAIClient,
  setTracingDisabled,
  setOpenAIAPI,
} from "@openai/agents";

import OpenAI from "openai";
import { policyAgent } from "./agents/policy.agent.js";

const client = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
});

setDefaultOpenAIClient(client);

setOpenAIAPI("chat_completions");

setTracingDisabled(true);

async function main() {
  const investigationResult = `
Customer Issue:
Order has not arrived and was supposed to arrive yesterday.

Issue Category:
Delivery

Priority:
MEDIUM

Urgency:
HIGH

Investigation Status:
Information Missing

Available Information:
- Delivery was expected yesterday
- Order has not arrived
- Shipment status is unresolved

Missing Information:
- Order ID
- Customer ID
- Tracking number
- Current shipment status

Verification Required:
- Verify order details
- Verify shipment status

Possible Cause:
Shipment delay or carrier-related issue.

Investigation Result:
The issue cannot be fully investigated without order
and shipment information.
`;

  const result = await run(
    policyAgent,
    investigationResult
  );

  console.log("\n==============================");
  console.log("        POLICY AGENT");
  console.log("==============================\n");

  console.log(result.finalOutput);
}

main().catch(console.error);
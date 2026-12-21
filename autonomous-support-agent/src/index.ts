import {
  run,
  setDefaultOpenAIClient,
  setTracingDisabled,
} from "@openai/agents";

import OpenAI from "openai";
import { classificationAgent } from "./agents/classification.agent.js";

const client = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
});

setDefaultOpenAIClient(client);
setTracingDisabled(true);

async function main() {
  const intakeResult = `
Customer Issue: Order has not arrived and was supposed to arrive yesterday.

Issue Type: Shipping/Delivery Delay

Important Information:
Expected delivery date was yesterday.
Current shipment status is unresolved.

Next Step:
Request order confirmation number and customer details to investigate delivery status.
`;

  const result = await run(
    classificationAgent,
    intakeResult
  );

  console.log("\n==============================");
  console.log("   CLASSIFICATION AGENT");
  console.log("==============================\n");

  console.log(result.finalOutput);
}

main().catch(console.error);
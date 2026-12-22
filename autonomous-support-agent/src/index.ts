import {
  run,
  setDefaultOpenAIClient,
  setTracingDisabled,
  setOpenAIAPI,
} from "@openai/agents";

import OpenAI from "openai";
import { communicationAgent } from "./agents/communication.agent.js";

const client = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
});

setDefaultOpenAIClient(client);

setOpenAIAPI("chat_completions");

setTracingDisabled(true);

async function main() {
  const verificationResult = `
Original Customer Issue:
My order was supposed to arrive yesterday but it has not arrived.

Resolution Result:
Refund request was successfully submitted.

Verification Status:
VERIFIED

Resolution Valid:
Yes

Issue Resolved:
Yes

Pending Actions:
None

Escalation Required:
No

Reason:
The refund request successfully addresses the customer's issue.

Next Agent:
Communication Agent
`;

  const result = await run(
    communicationAgent,
    verificationResult
  );

  console.log("\n==============================");
  console.log("      COMMUNICATION AGENT");
  console.log("==============================\n");

  console.log(result.finalOutput);
}

main().catch(console.error);
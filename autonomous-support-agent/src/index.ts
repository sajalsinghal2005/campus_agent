import {
  run,
  setDefaultOpenAIClient,
  setTracingDisabled,
} from "@openai/agents";

import OpenAI from "openai";
import { intakeAgent } from "./agents/inake.agent.ts";

const client = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
});

setDefaultOpenAIClient(client);

setTracingDisabled(true);

async function main() {
  const customerQuery =
    "My order has not arrived and it was supposed to arrive yesterday.";

  const result = await run(
    intakeAgent,
    customerQuery
  );

  console.log("\n==============================");
  console.log("      INTAKE AGENT RESULT");
  console.log("==============================\n");

  console.log(result.finalOutput);
}

main().catch(console.error);
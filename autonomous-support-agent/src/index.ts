import "dotenv/config";
import {
  setDefaultOpenAIClient,
  setTracingDisabled,
  setOpenAIAPI,
} from "@openai/agents";

import OpenAI from "openai";
import { runSupportWorkflow } from "./agents/orchestrator.js";

const client = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
});

setDefaultOpenAIClient(client);
setOpenAIAPI("chat_completions");
setTracingDisabled(true);

async function main() {
  const customerQuery =
  "My delivery keeps failing. Always fail and maximum retry.";
  const result = await runSupportWorkflow(customerQuery, "CUS101");

  console.log("\n===== FINAL RESPONSE =====");
  console.log(result.communicationOutput);
}

main().catch(console.error);
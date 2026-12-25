import { Runner, OpenAIProvider } from "@openai/agents";
import { intakeAgent } from "./agents/intake.agent.ts";

const provider = new OpenAIProvider({
    apiKey: process.env.GEMINI_API_KEY,
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    useResponses: false
});

const runner = new Runner({
    modelProvider: provider,
    model: process.env.LLM_MODEL!,
    tracingDisabled: true
});

async function main() {

  const customerQuery =
    "My order has not arrived and it was supposed to arrive yesterday.";

  const result = await runner.run(
    intakeAgent,
    customerQuery
  );

  console.log("\n===== INTAKE AGENT =====");
  console.log(result.finalOutput);
}

main().catch(console.error);
import { run } from "@openai/agents";
import { intakeAgent } from "./agents/inake.agent.ts";

async function main() {

  const customerQuery =
    "My order has not arrived and it was supposed to arrive yesterday.";

  const result = await run(
    intakeAgent,
    customerQuery
  );

  console.log("\n===== INTAKE AGENT =====");
  console.log(result.finalOutput);
}

main().catch(console.error);
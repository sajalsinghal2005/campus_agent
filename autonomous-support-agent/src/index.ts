import { Runner, OpenAIProvider } from "@openai/agents";
import { intakeAgent } from "./agents/inake.agent.ts";
import { investigationAgent } from "./agents/investigation.agent.ts";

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

    // Step 1: Intake
    const intakeResult = await runner.run(
        intakeAgent,
        customerQuery
    );

    console.log("\n===== INTAKE AGENT =====");
    console.log(intakeResult.finalOutput);

    // Step 2: Investigation
    const investigationResult = await runner.run(
        investigationAgent,

        `Customer query: ${customerQuery}
         Intake summary: ${intakeResult.finalOutput}`,

        {
            context: {
                customerId: "CUS101"
            }
        }
    );

    console.log("\n===== INVESTIGATION AGENT =====");
    console.log(investigationResult.finalOutput);
}

main().catch(console.error);
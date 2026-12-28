import { run } from "@openai/agents";

import { intakeAgent } from "./intake.agent.js";
import { classificationAgent } from "./classification.agent.js";
import { investigationAgent } from "./investigation.agent.js";
import { policyAgent } from "./policy.agent.js";
import { resolutionAgent } from "./resolution.agent.js";
import { verificationAgent } from "./verification.agent.js";
import { communicationAgent } from "./communication.agent.js";
import { executionAgent } from "./execution.agent.js";
import {
  resolveDeliveryDelay,
  executeDeliveryDelay
} from "../tools/resolution.tool.js";
import {
  mockIntake,
  mockClassification,
  mockInvestigation,
  mockPolicyNormal,
  mockPolicyMissingInformation,
  mockPolicyHumanApproval,
  mockPolicyEscalation,
  mockResolutionNormal,
  mockVerificationNormal,
  mockCommunicationNormal,
  mockCommunicationMissingInformation,
  mockCommunicationHumanApproval,
  mockCommunicationEscalation,
  detectScenario,
  mockResolutionFailed,
  mockVerificationFailed,
  mockResolutionRetry,
  mockVerificationRetrySuccess,
  mockResolutionAlwaysFail,
  mockVerificationAlwaysFail,
} from "./mockAgents.js";


const MAX_REPLANS = 2;

const MOCK_MODE = process.env.MOCK_MODE === "true";


// ============================================================
// HELPER FUNCTIONS
// ============================================================

function finalOutputText(output: any): string {
  const value = output?.finalOutput;

  if (value === undefined || value === null) {
    return "";
  }

  return typeof value === "string"
    ? value
    : JSON.stringify(value);
}


function getPolicyDecision(policyOutput: string) {
  const lower = policyOutput.toLowerCase();

  const approvalRequired =
    lower.includes("approval required: yes");

  const missingInformation =
    lower.includes("missing information:") &&
    !lower.includes("missing information: none");

  const escalated =
    lower.includes("policy status: escalate") ||
    lower.includes("next agent: human support") ||
    lower.includes("allowed action: none");

  return {
    approvalRequired,
    missingInformation,
    escalated,
  };
}
function extractResolutionAction(resolutionOutput: string): string {
  try {
    const parsed = JSON.parse(resolutionOutput);

    if (typeof parsed.action === "string") {
      return parsed.action;
    }
  } catch {
    // Natural language resolution output
  }

  const explicitAction = resolutionOutput.match(
    /Action:\s*([A-Z_]+)/i
  );

  if (explicitAction?.[1]) {
    return explicitAction[1].toUpperCase();
  }

  const lower = resolutionOutput.toLowerCase();

  if (
    lower.includes("delivery delay") ||
    lower.includes("delayed delivery") ||
    lower.includes("delivery status")
  ) {
    return "RESOLVE_DELIVERY_DELAY";
  }

  if (lower.includes("refund")) {
    return "REQUEST_REFUND";
  }

  if (lower.includes("replacement")) {
    return "REQUEST_REPLACEMENT";
  }

  if (
    lower.includes("support ticket") ||
    lower.includes("create a ticket")
  ) {
    return "CREATE_SUPPORT_TICKET";
  }

  if (
    lower.includes("request information") ||
    lower.includes("ask the customer")
  ) {
    return "REQUEST_INFORMATION";
  }

  if (
    lower.includes("escalate") ||
    lower.includes("human support")
  ) {
    return "ESCALATE";
  }

  return "UNKNOWN";
}
function extractOrderId(investigationOutput: string): string {
  const match = investigationOutput.match(
    /\bORD\d+\b/i
  );

  return match?.[0]?.toUpperCase() ?? "UNKNOWN";
}
function getVerificationDecision(verificationOutput: string) {
  const lower = verificationOutput.toLowerCase();

  const verified =
    lower.includes("verification status: verified") ||
    lower.includes("resolution valid: yes");

  const failed =
    lower.includes("verification status: failed") ||
    lower.includes("resolution valid: no");

  const escalated =
    lower.includes("escalation required: yes") ||
    lower.includes("escalated");

  return {
    verified,
    failed,
    escalated,
  };
}


// ============================================================
// MAIN SUPPORT WORKFLOW
// ============================================================

export async function runSupportWorkflow(
  customerQuery: string,
  customerId: string
) {

  console.log("\n==============================");
  console.log("   AUTONOMOUS SUPPORT AGENT");
  console.log("==============================");

  console.log(`\nMode: ${MOCK_MODE ? "MOCK" : "REAL LLM"}`);

  const scenario = MOCK_MODE
    ? await detectScenario(customerQuery)
    : "NORMAL";

  console.log(`Scenario: ${scenario}`);


  // ============================================================
  // 1. INTAKE
  // ============================================================

  console.log("\n▶ Running Intake Agent...");

  let intakeOutput: string;

  if (MOCK_MODE) {

    intakeOutput = await mockIntake(customerQuery);

  } else {

    const result = await run(
      intakeAgent,
      customerQuery
    );

    intakeOutput = finalOutputText(result);
  }

  console.log("\nINTAKE OUTPUT:");
  console.log(intakeOutput);


  // ============================================================
  // 2. CLASSIFICATION
  // ============================================================

  console.log("\n▶ Running Classification Agent...");

  let classificationOutput: string;

  if (MOCK_MODE) {

    classificationOutput = await mockClassification();

  } else {

    const result = await run(
      classificationAgent,
      intakeOutput
    );

    classificationOutput = finalOutputText(result);
  }

  console.log("\nCLASSIFICATION OUTPUT:");
  console.log(classificationOutput);


  // ============================================================
  // 3. INVESTIGATION
  // ============================================================

  console.log("\n▶ Running Investigation Agent...");

  let investigationOutput: string;

  if (MOCK_MODE) {

    investigationOutput = await mockInvestigation();

  } else {

    const result = await run(

      investigationAgent,

      `
Original Customer Issue:
${customerQuery}

Intake Report:
${intakeOutput}

Classification Report:
${classificationOutput}

Investigate the customer's issue using the available
order retrieval tools.

Do not fabricate customer or order records.
`,

      {
        context: {
          customerId: customerId,
        },
      }

    );

    investigationOutput = finalOutputText(result);
  }

  console.log("\nINVESTIGATION OUTPUT:");
  console.log(investigationOutput);


  // ============================================================
  // 4. POLICY
  // ============================================================

  console.log("\n▶ Running Policy Agent...");

  let policyOutput: string;

  if (MOCK_MODE) {

    if (
      scenario === "NORMAL" ||
      scenario === "VERIFICATION_FAILURE" ||
      scenario === "VERIFICATION_ALWAYS_FAIL"
    ) {

      policyOutput = await mockPolicyNormal();

    } else if (scenario === "MISSING_INFORMATION") {

      policyOutput = await mockPolicyMissingInformation();

    } else if (scenario === "HUMAN_APPROVAL") {

      policyOutput = await mockPolicyHumanApproval();

    } else {

      policyOutput = await mockPolicyEscalation();
    }

  } else {

    const result = await run(
      policyAgent,
      investigationOutput
    );

    policyOutput = finalOutputText(result);
  }

  console.log("\nPOLICY OUTPUT:");
  console.log(policyOutput);


  // ============================================================
  // POLICY DECISION
  // ============================================================

  const policyDecision = getPolicyDecision(policyOutput);

  console.log("\nPolicy Decision:");
  console.log(policyDecision);

  let resolutionOutput = "";
  let verificationOutput = "";
  let executionOutput = "";


  // ============================================================
  // 5. CONDITIONAL ROUTING
  // ============================================================

  if (policyDecision.missingInformation) {

    console.log("\n⚠ Missing information detected.");

    console.log("→ Routing to Customer Clarification.");

    resolutionOutput = `
Resolution Status: NOT_EXECUTED
Action: REQUEST_INFORMATION
Reason: Required customer information is missing.
`;

    verificationOutput = `
Verification Status: PENDING
Resolution Valid: No
Issue Resolved: No
Pending Actions: Customer must provide required information.
Escalation Required: No
Reason: Missing information.
Next Agent: Communication Agent
`;


  } else if (policyDecision.escalated) {

    console.log("\n⚠ Policy requires human support.");

    console.log("→ Routing to Human Support.");

    resolutionOutput = `
Resolution Status: ESCALATION_REQUIRED
Action: ESCALATE
Reason: The case requires human support.
`;

    verificationOutput = `
Verification Status: ESCALATION_REQUIRED
Resolution Valid: No
Issue Resolved: No
Pending Actions: Human support investigation required.
Escalation Required: Yes
Reason: Human intervention is required.
Next Agent: Communication Agent
`;


  } else if (policyDecision.approvalRequired) {

    console.log("\n⚠ Human approval required.");

    console.log("→ Routing to Human Approval.");

    resolutionOutput = `
Resolution Status: PENDING_APPROVAL
Action: REQUEST_APPROVAL
Reason: The requested action requires human approval.
`;

    verificationOutput = `
Verification Status: PENDING_APPROVAL
Resolution Valid: No
Issue Resolved: No
Pending Actions: Human approval required.
Escalation Required: No
Reason: The action cannot proceed without approval.
Next Agent: Communication Agent
`;


  } else {

    // ============================================================
    // 5A. RESOLUTION
    // ============================================================

    console.log("\n▶ Running Resolution Agent...");

    if (MOCK_MODE) {

      if (scenario === "VERIFICATION_FAILURE") {

        resolutionOutput = await mockResolutionFailed();

      } else if (scenario === "VERIFICATION_ALWAYS_FAIL") {

        resolutionOutput = await mockResolutionAlwaysFail();

      } else {

        resolutionOutput = await mockResolutionNormal();
      }

    } else {

      const result = await run(

        resolutionAgent,

        `
Customer Issue:
${intakeOutput}

Classification:
${classificationOutput}

Investigation:
${investigationOutput}

Policy:
${policyOutput}
`

      );

      resolutionOutput = finalOutputText(result);
    }

    console.log("\nRESOLUTION OUTPUT:");
    console.log(resolutionOutput);

  // ============================================================
// 5B. EXECUTION
// ============================================================
const orderId = extractOrderId(investigationOutput);

console.log("\nINVESTIGATED ORDER ID:");
console.log(orderId);

const approvedAction = extractResolutionAction(resolutionOutput);

console.log("\nAPPROVED ACTION:");
console.log(approvedAction);
console.log("\n▶ Running Execution Agent...");

let executionOutput: string;

if (MOCK_MODE) {

  if (approvedAction === "RESOLVE_DELIVERY_DELAY") {

  console.log("🔥 ABOUT TO CALL executeDeliveryDelay()");

const executionResult = await executeDeliveryDelay(
  "ORD101",
  customerId
);

console.log("🔥 executeDeliveryDelay() RETURNED:");
console.log(executionResult);
console.log("🔥 ACTUAL executeDeliveryDelay() CALLED");

    executionOutput = `
Execution Status: ${
      executionResult.success ? "SUCCESS" : "FAILED"
    }
Action: ${approvedAction}
Result: ${executionResult.message}
Tool: resolve_delivery_delay
Order ID: ${executionResult.orderId ?? "UNKNOWN"}
Status: ${executionResult.status ?? "FAILED"}
`;

  } else {

    executionOutput = `
Execution Status: FAILED
Action: ${approvedAction}
Result: Action is not supported in mock execution.
`;

  }

} else {

  const result = await run(
    executionAgent,

    `
Customer Issue:
${customerQuery}

Classification:
${classificationOutput}

Investigation:
${investigationOutput}

Policy:
${policyOutput}

Resolution:
${resolutionOutput}

Approved Action:
${approvedAction}

,
  {
    context: {
      customerId,
    },
  }
`
  );

    executionOutput = finalOutputText(result);
}

console.log("\nEXECUTION OUTPUT:");
console.log(executionOutput);
    // ============================================================
    // 6. VERIFICATION
    // ============================================================

    console.log("\n▶ Running Verification Agent...");

    if (MOCK_MODE) {

      if (
        scenario === "VERIFICATION_FAILURE" ||
        scenario === "VERIFICATION_ALWAYS_FAIL"
      ) {

        verificationOutput = await mockVerificationFailed();

      } else {

        verificationOutput = await mockVerificationNormal();
      }

    } else {

      const result = await run(

        verificationAgent,

        `
Original Customer Issue:
${customerQuery}

Investigation:
${investigationOutput}

Policy:
${policyOutput}

Resolution:
${resolutionOutput}

Execution:
${executionOutput}
`

      );

      verificationOutput = finalOutputText(result);
    }

    console.log("\nVERIFICATION OUTPUT:");
    console.log(verificationOutput);

  }


  // ============================================================
  // 7. VERIFICATION DECISION
  // ============================================================

  let verificationDecision =
    getVerificationDecision(verificationOutput);

  let replanCount = 0;


  // ============================================================
  // 8. RE-PLANNING / RETRY LOOP
  // ============================================================

  while (
    verificationDecision.failed &&
    !verificationDecision.verified &&
    replanCount < MAX_REPLANS &&
    MOCK_MODE &&
    (
      scenario === "VERIFICATION_FAILURE" ||
      scenario === "VERIFICATION_ALWAYS_FAIL"
    )
  ) {

    replanCount++;

    console.log("\n⚠ Verification FAILED.");

    console.log(
      `→ Re-planning attempt ${replanCount}/${MAX_REPLANS}`
    );

    console.log("\n→ Retrying Resolution Agent...");


    if (scenario === "VERIFICATION_ALWAYS_FAIL") {

      resolutionOutput = await mockResolutionAlwaysFail();

    } else {

      resolutionOutput = await mockResolutionRetry();
    }


    console.log("\nRETRY RESOLUTION OUTPUT:");
    console.log(resolutionOutput);


    // Verification after retry

    console.log("\n→ Running Verification Agent again...");


    if (scenario === "VERIFICATION_ALWAYS_FAIL") {

      verificationOutput = await mockVerificationAlwaysFail();

} else if (MOCK_MODE) {

      verificationOutput = await mockVerificationRetrySuccess();

    } else {

      const retryVerificationPrompt = `
Verify the retry resolution.

Customer Issue:
${customerQuery}

Resolution:
${resolutionOutput}
`;

      const retryVerificationResult = await run(
        verificationAgent,
        retryVerificationPrompt
      );

      verificationOutput = finalOutputText(retryVerificationResult);
    }


    verificationDecision =
      getVerificationDecision(verificationOutput);


    console.log("\nVERIFICATION AFTER RE-PLAN:");
    console.log(verificationOutput);

    console.log("\nUpdated Verification Decision:");
    console.log(verificationDecision);


    if (verificationDecision.verified) {

      console.log("\n✓ Re-planning successful.");

      console.log(
        `→ Issue resolved after ${replanCount} retry attempt(s).`
      );

      break;
    }

  }


  // ============================================================
  // 9. DETERMINE FINAL WORKFLOW STATUS
  // ============================================================

  let finalStatus: string;

  if (policyDecision.missingInformation) {

    finalStatus = "AWAITING_INFORMATION";

  } else if (policyDecision.approvalRequired) {

    finalStatus = "AWAITING_APPROVAL";

  } else if (policyDecision.escalated) {

    finalStatus = "ESCALATION_REQUIRED";

  } else if (
    verificationDecision.verified &&
    !verificationDecision.failed &&
    !verificationDecision.escalated
  ) {

    finalStatus = MOCK_MODE
      ? "VERIFIED"
      : "AWAITING_EXECUTION_VERIFICATION";

  } else if (verificationDecision.escalated) {

    finalStatus = "ESCALATION_REQUIRED";

  } else if (verificationDecision.failed) {

    finalStatus = "FAILED";

  } else {

    finalStatus = "FAILED";
  }





  // ============================================================
  // MAXIMUM REPLAN LIMIT
  // ============================================================

if (
  verificationDecision.failed &&
  replanCount >= MAX_REPLANS
) {

    console.log("\n🚨 Maximum re-plan attempts reached.");
      console.log("→ Escalating to Human Support.");
      finalStatus = "ESCALATION_REQUIRED";

  resolutionOutput = `
Resolution Status: ESCALATED
Action: ESCALATE
Reason: Maximum automated resolution attempts were unsuccessful.
`;

  verificationOutput = `
Verification Status: ESCALATED
Resolution Valid: No
Issue Resolved: No
Pending Actions: Human support required.
Escalation Required: Yes
Reason: Automated resolution failed after ${MAX_REPLANS} attempts.
Next Agent: Communication Agent
`;

 verificationDecision = {
    verified: false,
    failed: false,
    escalated: true,
  };

  }


  console.log("\nFinal Verification Decision:");
  console.log(verificationDecision);


  // ============================================================
  // 10. COMMUNICATION
  // ============================================================

  console.log("\n▶ Running Communication Agent...");

  let communicationOutput: string;

  if (MOCK_MODE) {

    if (finalStatus === "VERIFIED") {

      communicationOutput =
        await mockCommunicationNormal();

    } else if (finalStatus === "ESCALATED") {

      communicationOutput =
        await mockCommunicationEscalation();

    } else if (finalStatus === "AWAITING_INFORMATION") {

      communicationOutput =
        await mockCommunicationMissingInformation();

    } else if (finalStatus === "AWAITING_APPROVAL") {

      communicationOutput =
        await mockCommunicationHumanApproval();

    } else if (finalStatus === "ESCALATION_REQUIRED") {

      communicationOutput = `
Your case requires further assistance from a human
support representative. It has not yet been resolved.
`;

    } else {

      communicationOutput = `
We sincerely apologize, but we were unable to resolve
your issue after multiple automated attempts.

Your issue remains unresolved. Please contact our
customer support team for further assistance.

Thank you for your patience and understanding.
`;

    }

  } else {

    const communicationPrompt = `

Original Customer Issue:
${customerQuery}

Investigation Findings:
${investigationOutput}

Resolution Result:
${resolutionOutput}

Verification Result:
${verificationOutput}

Final Workflow Status:
${finalStatus}

Provide the final customer-facing response.

Rules:

- If VERIFIED, confirm the verified resolution.
- If FAILED, clearly explain that the issue remains unresolved.
- If AWAITING_INFORMATION, ask for the missing information.
- If AWAITING_APPROVAL, explain that approval is pending.
- If ESCALATION_REQUIRED, explain that human support is required.
- If AWAITING_EXECUTION_VERIFICATION, explain that completion
  has not yet been confirmed.
- Never claim that escalation or execution has occurred
  unless independently confirmed.
- Never invent customer information.
- Do not expose internal reasoning.
- Use simple, polite and professional language.

`;

    const result = await run(
      communicationAgent,
      communicationPrompt
    );

    communicationOutput = finalOutputText(result);
  }


  console.log("\nFINAL RESPONSE:");
  console.log(communicationOutput);

  console.log("\n✓ Communication completed");


  // ============================================================
  // WORKFLOW COMPLETE
  // ============================================================

  console.log("\n==============================");
  console.log("       WORKFLOW COMPLETE");
  console.log("==============================");


  return {

    customerId,

    intakeOutput,

    classificationOutput,

    investigationOutput,

    policyOutput,

    resolutionOutput,

    verificationOutput,

    communicationOutput,

    finalStatus,

    replanCount,

  };

}
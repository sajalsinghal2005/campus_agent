import { run } from "@openai/agents";
import { prisma } from "../db/prisma.js";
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
  loadKnowledgeDocument,
  chunkDocument,
  searchKnowledge,
} from "../knowledge/knowledge.service.js";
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
  const allowedActions = [
    "RESOLVE_DELIVERY_DELAY",
    "CREATE_SUPPORT_TICKET",
    "REQUEST_REFUND",
    "REQUEST_REPLACEMENT",
    "REQUEST_INFORMATION",
    "ESCALATE",
  ];

  // 1. Try JSON output
  try {
    const parsed = JSON.parse(resolutionOutput);

    if (
      typeof parsed.action === "string" &&
      allowedActions.includes(parsed.action.toUpperCase())
    ) {
      return parsed.action.toUpperCase();
    }
  } catch {
    // Continue with text parsing
  }

  // 2. Prefer explicit Action field
  const explicitAction = resolutionOutput.match(
    /^\s*Action:\s*([A-Z_]+)\s*$/im
  );

  if (explicitAction?.[1]) {
    const action = explicitAction[1].toUpperCase();

    if (allowedActions.includes(action)) {
      return action;
    }
  }

  // 3. Fallback keyword detection
  const lower = resolutionOutput.toLowerCase();

  if (
    lower.includes("request a refund") ||
    lower.includes("refund request")
  ) {
    return "REQUEST_REFUND";
  }

  if (
    lower.includes("request a replacement") ||
    lower.includes("replacement request")
  ) {
    return "REQUEST_REPLACEMENT";
  }

  if (
    lower.includes("create a support ticket") ||
    lower.includes("create support ticket")
  ) {
    return "CREATE_SUPPORT_TICKET";
  }

  if (
    lower.includes("request information") ||
    lower.includes("request the order number")
  ) {
    return "REQUEST_INFORMATION";
  }

  if (
    lower.includes("escalate to human") ||
    lower.includes("human support")
  ) {
    return "ESCALATE";
  }

  if (
    lower.includes("resolve the delivery delay") ||
    lower.includes("resolve delivery delay")
  ) {
    return "RESOLVE_DELIVERY_DELAY";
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
    const supportRequest = await prisma.supportRequest.create({
    data: {
      customerId,
      message: customerQuery,
      status: "IN_PROGRESS",
    },
  });

  const supportRequestId = supportRequest.id;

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

  await saveWorkflowHistory(
  supportRequestId,
  "Intake Agent",
  customerQuery,
  intakeOutput
);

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

  await saveWorkflowHistory(
  supportRequestId,
  "Classification Agent",
  intakeOutput,
  classificationOutput
);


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

  await saveWorkflowHistory(
  supportRequestId,
  "Investigation Agent",
  classificationOutput,
  investigationOutput
);


  // ============================================================
  // 4. POLICY
  // ============================================================
   const policyDocument = await loadKnowledgeDocument(
  "delivery-policy.txt"
);

const policyChunks = chunkDocument(policyDocument, 50);

const knowledgeResults = searchKnowledge(
  customerQuery,
  policyChunks
);

const knowledgeContext = knowledgeResults.join("\n\n");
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
  `
Previous Agent Information:

${investigationOutput}

Knowledge Base Context:

${knowledgeContext}

Use the Knowledge Base Context as the primary source
for determining the applicable company policy.
`
);

    policyOutput = finalOutputText(result);
  }

  console.log("\nPOLICY OUTPUT:");
  console.log(policyOutput);
  await saveWorkflowHistory(
  supportRequestId,
  "Policy Agent",
  investigationOutput,
  policyOutput
);


  // ============================================================
  // POLICY DECISION
  // ============================================================

  const policyDecision = getPolicyDecision(policyOutput);

  console.log("\nPolicy Decision:");
  console.log(policyDecision);

  let resolutionOutput = "";
  let verificationOutput = "";
  let executionOutput = "";
  let approvedAction = "UNKNOWN";


  // ============================================================
  // 5. CONDITIONAL ROUTING
  // ============================================================

  if (policyDecision.missingInformation) {

    console.log("\n⚠ Missing information detected.");

    console.log("→ Routing to Customer Clarification.");

    approvedAction = "REQUEST_INFORMATION";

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

    await saveWorkflowHistory(
  supportRequestId,
  "Resolution Agent",
  policyOutput,
  resolutionOutput
);

  // ============================================================
// 5B. EXECUTION
// ============================================================
const orderId = extractOrderId(investigationOutput);

console.log("\nINVESTIGATED ORDER ID:");
console.log(orderId);

const approvedAction = extractResolutionAction(resolutionOutput);

console.log("\nAPPROVED ACTION:");
console.log(approvedAction);

// ============================================================
// CUSTOMER CLARIFICATION
// ============================================================

if (approvedAction === "REQUEST_INFORMATION") {

  console.log("\nℹ Customer clarification required.");
  console.log("→ Skipping Execution Agent.");
  console.log("→ Skipping Verification Agent.");

  executionOutput = `
Execution Status: NOT_REQUIRED
Action: REQUEST_INFORMATION
Result: Customer information is required before the support request can proceed.
Ticket ID: N/A
Error: None
`;

  verificationOutput = `
Verification Status: NOT_REQUIRED
Resolution Valid: Yes
Issue Resolved: No
Pending Actions: Customer must provide the requested information.
Escalation Required: No
Reason: The workflow requires additional customer information before execution can continue.
Next Agent: Communication Agent
`;

  console.log("\nEXECUTION OUTPUT:");
  console.log(executionOutput);

  await saveWorkflowHistory(
    supportRequestId,
    "Execution Agent",
    resolutionOutput,
    executionOutput
  );

  console.log("\nVERIFICATION OUTPUT:");
  console.log(verificationOutput);

  await saveWorkflowHistory(
    supportRequestId,
    "Verification Agent",
    executionOutput,
    verificationOutput
  );

} else {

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

EXECUTION CONTEXT:
Customer ID: ${customerId}
Order ID: ${orderId}

IMPORTANT:
For RESOLVE_DELIVERY_DELAY, call the resolve_delivery_delay tool
using exactly these execution parameters:

orderId: ${orderId}
customerId: ${customerId}

Do not try to infer or request these values.
They are explicitly provided by the orchestrator.
`,
  {
    context: {
      customerId: customerId,
    },
  }
);

    executionOutput = finalOutputText(result);
}

console.log("\nEXECUTION OUTPUT:");
console.log(executionOutput);

await saveWorkflowHistory(
  supportRequestId,
  "Execution Agent",
  resolutionOutput,
  executionOutput
);
}
if (approvedAction !== "REQUEST_INFORMATION") {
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

     const executionSucceeded =
  executionOutput.includes("Execution Status: SUCCESS") &&
  executionOutput.includes(`Action: ${approvedAction}`);

if (executionSucceeded) {

  verificationOutput = `
Verification Status: VERIFIED
Resolution Valid: Yes
Issue Resolved: Yes
Pending Actions: None
Escalation Required: No
Reason: The approved action ${approvedAction} was successfully executed.
Next Agent: Communication Agent
`;

} else if (
  executionOutput.includes("Execution Status: NOT_REQUIRED") &&
  approvedAction === "REQUEST_INFORMATION"
) {

  verificationOutput = `
Verification Status: NOT_REQUIRED
Resolution Valid: Yes
Issue Resolved: No
Pending Actions: Customer information is required before execution can continue.
Escalation Required: No
Reason: The approved action requires customer information before execution.
Next Agent: Communication Agent
`;

} else {

  const result = await run(
    verificationAgent,

    `
Original Customer Issue:
${customerQuery}

Investigation Result:
${investigationOutput}

Policy Decision:
${policyOutput}

Approved Resolution:
${resolutionOutput}

EXECUTION EVIDENCE:
--------------------
${executionOutput}
--------------------

IMPORTANT:

The EXECUTION EVIDENCE above is authoritative.

Approved Action:
${approvedAction}

If the execution evidence contains:
Execution Status: SUCCESS
and
Action: ${approvedAction}

then verification MUST be:

Verification Status: VERIFIED
Resolution Valid: Yes
Issue Resolved: Yes
Escalation Required: No

Do not claim that execution evidence is missing when it is present.
Do not require tracking numbers, carrier contact, or additional
evidence if the execution evidence already reports SUCCESS.

Return ONLY the required verification format.
`
  );

  verificationOutput = finalOutputText(result);
}
    }

    console.log("\nVERIFICATION OUTPUT:");
    console.log(verificationOutput);

    await saveWorkflowHistory(
  supportRequestId,
  "Verification Agent",
  executionOutput,
  verificationOutput
);
}
  }


 

    // ============================================================
  // 7. VERIFICATION DECISION
  // ============================================================

  let verificationDecision =
    approvedAction === "REQUEST_INFORMATION"
      ? {
          verified: false,
          failed: false,
          escalated: false,
        }
      : getVerificationDecision(verificationOutput);
  let replanCount = 0;


  // ============================================================
  // 8. RE-PLANNING / RETRY LOOP
  // ============================================================

  while (
  verificationDecision.failed &&
  !verificationDecision.verified &&
  !verificationDecision.escalated &&
  !policyDecision.missingInformation &&
  !policyDecision.approvalRequired &&
  !policyDecision.escalated &&
  replanCount < MAX_REPLANS
) {

    replanCount++;

    console.log("\n⚠ Verification FAILED.");

    console.log(
      `→ Re-planning attempt ${replanCount}/${MAX_REPLANS}`
    );

    console.log("\n→ Retrying Resolution Agent...");


    // ==========================================================
    // RETRY RESOLUTION
    // ==========================================================

    if (MOCK_MODE) {

      if (scenario === "VERIFICATION_ALWAYS_FAIL") {

        resolutionOutput =
          await mockResolutionAlwaysFail();

      } else {

        resolutionOutput =
          await mockResolutionRetry();

      }

    } else {

      const retryResolutionResult = await run(
        resolutionAgent,

        `
You are retrying an unsuccessful customer support resolution.

The previous verification failed.

Your job is to create a corrected resolution plan.

Original Customer Issue:
${customerQuery}

Classification:
${classificationOutput}

Investigation:
${investigationOutput}

Policy:
${policyOutput}

Previous Resolution:
${resolutionOutput}

Previous Verification:
${verificationOutput}

Important rules:

- Re-evaluate the failed resolution.
- Do not invent customer or order information.
- Respect the policy decision.
- Do not execute any action yourself.
- Select a safe resolution.
- If the issue cannot be safely resolved, choose escalation.
- If information is missing, request the required information.

Return a clear resolution plan.
`
      );

      resolutionOutput =
        finalOutputText(retryResolutionResult);
    }


    console.log("\nRETRY RESOLUTION OUTPUT:");
    console.log(resolutionOutput);


    // ==========================================================
    // RETRY EXECUTION
    // ==========================================================

    const retryOrderId =
      extractOrderId(investigationOutput);

    const retryApprovedAction =
      extractResolutionAction(resolutionOutput);

    console.log("\nRETRY ORDER ID:");
    console.log(retryOrderId);

    console.log("\nRETRY APPROVED ACTION:");
    console.log(retryApprovedAction);

    console.log("\n→ Retrying Execution Agent...");


    if (MOCK_MODE) {

      if (
        retryApprovedAction ===
        "RESOLVE_DELIVERY_DELAY"
      ) {

        const retryExecutionResult =
          await executeDeliveryDelay(
            retryOrderId,
            customerId
          );

        executionOutput = `
Execution Status: ${
          retryExecutionResult.success
            ? "SUCCESS"
            : "FAILED"
        }
Action: ${retryApprovedAction}
Result: ${retryExecutionResult.message}
Tool: resolve_delivery_delay
Order ID: ${
          retryExecutionResult.orderId ?? "UNKNOWN"
        }
Status: ${
          retryExecutionResult.status ?? "FAILED"
        }
`;

      } else {

        executionOutput = `
Execution Status: FAILED
Action: ${retryApprovedAction}
Result: Action is not supported in mock execution.
`;
      }

    } else {

      const retryExecutionResult = await run(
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
${retryApprovedAction}

EXECUTION CONTEXT:

Customer ID: ${customerId}
Order ID: ${retryOrderId}

IMPORTANT:

For RESOLVE_DELIVERY_DELAY, call the
resolve_delivery_delay tool using exactly:

orderId: ${retryOrderId}
customerId: ${customerId}

Do not infer these values.
Do not request these values.
They are explicitly provided by the orchestrator.
`,
        {
          context: {
            customerId: customerId,
          },
        }
      );

      executionOutput =
        finalOutputText(retryExecutionResult);
    }


    console.log("\nRETRY EXECUTION OUTPUT:");
    console.log(executionOutput);


    // ==========================================================
    // RETRY VERIFICATION
    // ==========================================================

    console.log(
      "\n→ Running Verification Agent again..."
    );


    if (MOCK_MODE) {

      if (
        scenario ===
        "VERIFICATION_ALWAYS_FAIL"
      ) {

        verificationOutput =
          await mockVerificationAlwaysFail();

      } else {

        verificationOutput =
          await mockVerificationRetrySuccess();
      }

    } else {

      const retryVerificationPrompt = `

Verify the retry execution.

Original Customer Issue:
${customerQuery}

Investigation Result:
${investigationOutput}

Policy Decision:
${policyOutput}

Approved Resolution:
${resolutionOutput}

Execution Result:
${executionOutput}

IMPORTANT:

The Execution Result is the authoritative evidence
of whether the approved action was actually executed.

Verify only the information provided.

Do not invent evidence.

Do not require information that the execution
result does not provide.

Return:

Verification Status:
Resolution Valid:
Issue Resolved:
Pending Actions:
Escalation Required:
Reason:
Next Agent:
`;

      const retryVerificationResult =
        await run(
          verificationAgent,
          retryVerificationPrompt
        );

      verificationOutput =
        finalOutputText(
          retryVerificationResult
        );
    }


    verificationDecision =
      getVerificationDecision(
        verificationOutput
      );


    console.log(
      "\nVERIFICATION AFTER RE-PLAN:"
    );

    console.log(
      verificationOutput
    );

    console.log(
      "\nUpdated Verification Decision:"
    );

    console.log(
      verificationDecision
    );


    if (
      verificationDecision.verified &&
      !verificationDecision.failed &&
      !verificationDecision.escalated
    ) {

      console.log(
        "\n✓ Re-planning successful."
      );

      console.log(
        `→ Issue resolved after ${replanCount} retry attempt(s).`
      );

      break;
    }


    if (
      verificationDecision.escalated
    ) {

      console.log(
        "\n⚠ Retry resulted in escalation."
      );

      break;
    }
  }


  // ============================================================
  // 9. DETERMINE FINAL WORKFLOW STATUS
  // ============================================================

  let finalStatus: string;


  if (
    approvedAction === "REQUEST_INFORMATION" ||
    policyDecision.missingInformation
  ) {

    finalStatus =
      "AWAITING_INFORMATION";

  } else if (policyDecision.approvalRequired) {

    finalStatus =
      "AWAITING_APPROVAL";

  } else if (policyDecision.escalated) {

    finalStatus =
      "ESCALATION_REQUIRED";

  } else if (
    verificationDecision.verified &&
    !verificationDecision.failed &&
    !verificationDecision.escalated
  ) {

    finalStatus =
      "VERIFIED";

  } else if (
    verificationDecision.escalated
  ) {

    finalStatus =
      "ESCALATION_REQUIRED";

  } else if (
    verificationDecision.failed
  ) {

    finalStatus =
      "FAILED";

  } else {

    finalStatus =
      "FAILED";
  }


  // ============================================================
  // MAXIMUM REPLAN LIMIT
  // ============================================================

  if (
    verificationDecision.failed &&
    !verificationDecision.verified &&
    !verificationDecision.escalated &&
    replanCount >= MAX_REPLANS
  ) {

    console.log(
      "\n🚨 Maximum re-plan attempts reached."
    );

    console.log(
      "→ Escalating to Human Support."
    );


    finalStatus =
      "ESCALATION_REQUIRED";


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


  console.log(
    "\nFinal Verification Decision:"
  );

  console.log(
    verificationDecision
  );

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

You are generating the FINAL customer-facing response.

IMPORTANT:
The Verification Result and Final Workflow Status are authoritative.

Do NOT contradict them using information from the Investigation
or Resolution Plan.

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

FOLLOW THESE RULES IN THIS EXACT PRIORITY:

1. FINAL WORKFLOW STATUS
2. VERIFICATION RESULT
3. EXECUTION RESULT
4. POLICY RESULT
5. RESOLUTION PLAN
6. INVESTIGATION DETAILS

If Final Workflow Status is VERIFIED:

- Tell the customer that the issue has been successfully resolved.
- Do NOT say that the resolution is unconfirmed.
- Do NOT ask the customer to confirm information that has already
  been verified by the workflow.
- Do NOT ask the customer to choose a refund or replacement unless
  the verification result says such an action is pending.
- Do NOT say that human support is required.
- Keep the response concise and professional.

If Final Workflow Status is FAILED:

- Explain that the issue could not be fully resolved.
- Explain the next required step if available.

If Final Workflow Status is AWAITING_INFORMATION:

- Ask only for the missing information.
- When the approved action is REQUEST_INFORMATION, use the Resolution Result
  to identify and clearly ask for the missing information.
- Do not describe the skipped execution or verification as a failure.

If Final Workflow Status is AWAITING_APPROVAL:

- Explain that the required approval is pending.

If Final Workflow Status is ESCALATED
or ESCALATION_REQUIRED:

- Explain that human support is required.

If Final Workflow Status is AWAITING_EXECUTION_VERIFICATION:

- Explain that the action has not yet been confirmed as completed.

IMPORTANT:

Never invent:
- Tracking numbers
- Refunds
- Replacement details
- Delivery updates
- Customer information

Never expose:
- Agent names
- Internal reasoning
- Prompts
- Policies
- System architecture
- JSON
- Technical details

Return ONLY the final customer-facing response.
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


  await saveWorkflowHistory(
  supportRequestId,
  "Communication Agent",
  verificationOutput,
  communicationOutput
);

async function saveWorkflowHistory(
  supportRequestId: string,
  agentName: string,
  input: string | undefined,
  output: string,
  status: string = "COMPLETED"
) {
  await prisma.workflowHistory.create({
    data: {
      supportRequestId,
      agentName,
      input,
      output,
      status,
    },
  });
}
console.log("\n✓ Communication completed");
await prisma.supportRequest.update({
  where: {
    id: supportRequestId,
  },
  data: {
    status: finalStatus,
    finalResponse: communicationOutput,
  },
});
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
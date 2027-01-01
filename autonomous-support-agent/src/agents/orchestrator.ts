import { run } from "@openai/agents";
import { prisma } from "../db/prisma.js";
import { intakeAgent } from "./intake.agent.js";
import { classificationAgent } from "./classification.agent.js";
import { investigationAgent } from "./investigation.agent.js";
import { runPolicyAgent } from "./policy.agent.js";
import { resolutionAgent } from "./resolution.agent.js";
import { communicationAgent } from "./communication.agent.js";
import { executionAgent } from "./execution.agent.js";
import type { ExecutionContext } from "../types/context.js";
import { emitWorkflowEvent } from "../events/workflow.events.js";
import {
  mockIntake,
  mockClassification,
  mockInvestigation,
  mockPolicyNormal,
  mockPolicyMissingInformation,
  mockPolicyHumanApproval,
  mockPolicyEscalation,
  mockPolicyCreateSupportTicket,
  mockPolicyUnverified,
  mockResolutionNormal,
  mockResolutionCreateSupportTicket,
  mockResolutionUnknownAction,
  mockExecution,
  mockCommunicationNormal,
  mockCommunicationMissingInformation,
  mockCommunicationHumanApproval,
  detectScenario,
  mockResolutionFailed,
  mockResolutionRetry,
  mockResolutionAlwaysFail,
} from "./mockAgents.js";


const MAX_REPLANS = 2;

const MOCK_MODE = process.env.MOCK_MODE === "true";

type WorkflowPersistence = {
  supportRequest: {
    create(args: {
      data: {
        customerId: string;
        message: string;
        status: string;
      };
    }): Promise<{ id: string }>;
    update(args: {
      where: { id: string };
      data: { status: string; finalResponse: string };
    }): Promise<unknown>;
  };
  workflowHistory: {
    create(args: {
      data: {
        supportRequestId: string;
        agentName: string;
        input: string | undefined;
        output: string;
        status: string;
      };
    }): Promise<unknown>;
  };
};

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
  const policyStatus =
    lower.match(/policy status:\s*([a-z_]+)/)?.[1];
  const verified =
    policyStatus === "approved" ||
    policyStatus === "approved_with_authorization";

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
    verified,
    approvalRequired,
    missingInformation,
    escalated,
  };
}

function extractPolicyAllowedAction(policyOutput: string): string {
  const match = policyOutput.match(
    /^\s*Allowed Action:\s*([A-Z_]+)\s*$/im
  );

  return match?.[1]?.toUpperCase() ?? "UNKNOWN";
}

function getResolutionRoute(
  approvedAction: string,
  policyAllowedAction: string,
  orderId: string
):
  | "CUSTOMER_CLARIFICATION"
  | "HUMAN_APPROVAL"
  | "HUMAN_SUPPORT"
  | "EXECUTION_AGENT" {
  if (approvedAction === "REQUEST_INFORMATION") {
    return "CUSTOMER_CLARIFICATION";
  }

  if (approvedAction === "ESCALATE") {
    return "HUMAN_SUPPORT";
  }

  if (
    approvedAction === "REQUEST_REFUND" ||
    approvedAction === "REQUEST_REPLACEMENT"
  ) {
    return policyAllowedAction === approvedAction
      ? "HUMAN_APPROVAL"
      : "HUMAN_SUPPORT";
  }

  if (
    approvedAction !== "RESOLVE_DELIVERY_DELAY" &&
    approvedAction !== "CREATE_SUPPORT_TICKET"
  ) {
    return "HUMAN_SUPPORT";
  }

  if (policyAllowedAction !== approvedAction) {
    return "HUMAN_SUPPORT";
  }

  if (
    approvedAction === "RESOLVE_DELIVERY_DELAY" &&
    orderId === "UNKNOWN"
  ) {
    return "CUSTOMER_CLARIFICATION";
  }

  return "EXECUTION_AGENT";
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
  const orderIds = new Set(
    [...investigationOutput.matchAll(/\bORD\d+\b/gi)]
      .map((match) => match[0].toUpperCase())
  );
  const [orderId] = orderIds;

  return orderIds.size === 1 && orderId ? orderId : "UNKNOWN";
}

function extractClassificationValue(
  classificationOutput: string,
  label: string,
  fallback: string
): string {
  const match = classificationOutput.match(
    new RegExp(`^${label}:\\s*(.+)$`, "im")
  );

  return match?.[1]?.trim() || fallback;
}

function extractClassificationPriority(
  classificationOutput: string
): ExecutionContext["priority"] {
  const candidate = extractClassificationValue(
    classificationOutput,
    "Priority",
    "MEDIUM"
  ).toUpperCase();
  const priorities = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;

  return priorities.find((priority) => priority === candidate) ?? "MEDIUM";
}
function getVerificationDecision(verificationOutput: string) {
  const lower = verificationOutput.toLowerCase();
  const status =
    lower.match(/verification status:\s*([a-z_]+)/)?.[1];

  if (
    status === "escalated" ||
    status === "escalation_required" ||
    lower.includes("escalation required: yes")
  ) {
    return {
      verified: false,
      failed: false,
      escalated: true,
    };
  }

  if (status === "not_required" || status === "pending_approval") {
    return {
      verified: false,
      failed: false,
      escalated: false,
    };
  }

  if (status === "verified") {
    return {
      verified: true,
      failed: false,
      escalated: false,
    };
  }

  if (status === "failed") {
    return {
      verified: false,
      failed: true,
      escalated: false,
    };
  }

  const verified = lower.includes("resolution valid: yes");
  const failed = lower.includes("resolution valid: no");

  return {
    verified: verified && !failed,
    failed: failed && !verified,
    escalated: false,
  };
}

function getExecutionVerification(
  executionOutput: string,
  approvedAction: string
): string {
  const executionSucceeded =
    executionOutput.includes("Execution Status: SUCCESS") &&
    executionOutput.includes(`Action: ${approvedAction}`);

  if (executionSucceeded) {
    return `
Verification Status: VERIFIED
Resolution Valid: Yes
Issue Resolved: ${approvedAction === "RESOLVE_DELIVERY_DELAY" ? "Yes" : "No"}
Pending Actions: None
Escalation Required: No
Reason: The approved action ${approvedAction} was successfully executed.
Next Agent: Communication Agent
`;
  }

  if (
    approvedAction === "REQUEST_INFORMATION" &&
    executionOutput.includes("Execution Status: NOT_REQUIRED")
  ) {
    return `
Verification Status: NOT_REQUIRED
Resolution Valid: Yes
Issue Resolved: No
Pending Actions: Customer information is required before execution can continue.
Escalation Required: No
Reason: The approved action requires customer information before execution.
Next Agent: Communication Agent
`;
  }

  return `
Verification Status: FAILED
Resolution Valid: No
Issue Resolved: No
Pending Actions: Retry or correct the approved action execution.
Escalation Required: No
Reason: The approved action was not successfully executed.
Next Agent: Resolution Agent
`;
}

function executionFailureOutput(
  approvedAction: string,
  error: unknown
): string {
  const message =
    error instanceof Error ? error.message : String(error);

  console.error("Execution Agent failed:", message);

  return `
Execution Status: FAILED
Action: ${approvedAction}
Result: The approved action could not be executed.
Ticket ID: N/A
Error: ${message}
`;
}


// ============================================================
// MAIN SUPPORT WORKFLOW
// ============================================================

export async function runSupportWorkflow(
  customerQuery: string,
  customerId: string,
  workflowPersistence: WorkflowPersistence = prisma
) {
    const supportRequest = await workflowPersistence.supportRequest.create({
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
  emitWorkflowEvent(customerId, {
  type: "agent",
  agent: "Intake Agent",
  status: "started",
});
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

emitWorkflowEvent(customerId, {
  type: "agent",
  agent: "Intake Agent",
  status: "completed",
});

  // ============================================================
  // 2. CLASSIFICATION
  // ============================================================

  console.log("\n▶ Running Classification Agent...");
emitWorkflowEvent(customerId, {
  type: "agent",
  agent: "Classification Agent",
  status: "started",
});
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

emitWorkflowEvent(customerId, {
  type: "agent",
  agent: "Classification Agent",
  status: "completed",
});


  // ============================================================
  // 3. INVESTIGATION
  // ============================================================

 console.log("\n▶ Running Investigation Agent...");

emitWorkflowEvent(customerId, {
  type: "agent",
  agent: "Investigation Agent",
  status: "started",
});

  let investigationOutput: string;

  const currentDate = new Date().toISOString().split("T")[0];
  const investigationInput = `
Original Customer Issue:
${customerQuery}

Current Date:
${currentDate}

Intake Report:
${intakeOutput}

Classification Report:
${classificationOutput}

Investigate the customer's issue using the available
order retrieval tools.

Do not fabricate customer or order records.
`;

  if (MOCK_MODE) {

    investigationOutput = await mockInvestigation(
      customerId,
      scenario === "MISSING_INFORMATION"
    );

  } else {

    const result = await run(
      investigationAgent,
      investigationInput,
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
  investigationInput,
  investigationOutput
);
emitWorkflowEvent(customerId, {
  type: "agent",
  agent: "Investigation Agent",
  status: "completed",
});

  // ============================================================
  // 4. POLICY
  // ============================================================
  emitWorkflowEvent(customerId, {
  type: "agent",
  agent: "Policy Agent",
  status: "started",
});
  
  let policyInput = `Investigation Report:\n${investigationOutput}`;
  console.log("\n▶ Running Policy Agent...");

  let policyOutput: string;

  if (MOCK_MODE) {

    if (
      scenario === "NORMAL" ||
      scenario === "VERIFICATION_FAILURE" ||
      scenario === "VERIFICATION_ALWAYS_FAIL" ||
      scenario === "UNKNOWN_ACTION"
    ) {

      policyOutput = await mockPolicyNormal();

    } else if (scenario === "MISSING_INFORMATION") {

      policyOutput = await mockPolicyMissingInformation();

    } else if (scenario === "HUMAN_APPROVAL") {

      policyOutput = await mockPolicyHumanApproval();

    } else if (scenario === "CREATE_SUPPORT_TICKET") {

      policyOutput = await mockPolicyCreateSupportTicket();

    } else if (scenario === "UNVERIFIED_POLICY") {

      policyOutput = await mockPolicyUnverified();

    } else {

      policyOutput = await mockPolicyEscalation();
    }

  } else {
    const policyRun = await runPolicyAgent(investigationOutput);
    policyInput = policyRun.input;
    policyOutput = finalOutputText(policyRun.result);
  }

  console.log("\nPOLICY OUTPUT:");
  console.log(policyOutput);
  await saveWorkflowHistory(
  supportRequestId,
  "Policy Agent",
  policyInput,
  policyOutput
);

emitWorkflowEvent(customerId, {
  type: "agent",
  agent: "Policy Agent",
  status: "completed",
});

  // ============================================================
  // POLICY DECISION
  // ============================================================

  const policyDecision = getPolicyDecision(policyOutput);
  const policyAllowedAction = extractPolicyAllowedAction(policyOutput);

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

    executionOutput = `
Execution Status: NOT_REQUIRED
Action: REQUEST_INFORMATION
Result: Customer information is required before the support request can proceed.
Ticket ID: N/A
Error: None
`;

    verificationOutput = getExecutionVerification(
      executionOutput,
      approvedAction
    );

    await saveWorkflowHistory(
      supportRequestId,
      "Resolution Agent",
      policyInput,
      resolutionOutput
    );

  } else if (policyDecision.escalated || !policyDecision.verified) {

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

    const resolutionInput = `
Customer Issue:
${intakeOutput}

Classification:
${classificationOutput}

Investigation:
${investigationOutput}

Policy:
${policyOutput}
`;

    if (MOCK_MODE) {

      if (scenario === "VERIFICATION_FAILURE") {

        resolutionOutput = await mockResolutionFailed();

      } else if (scenario === "VERIFICATION_ALWAYS_FAIL") {

        resolutionOutput = await mockResolutionAlwaysFail();

      } else if (scenario === "CREATE_SUPPORT_TICKET") {

        resolutionOutput = await mockResolutionCreateSupportTicket();

      } else if (scenario === "UNKNOWN_ACTION") {

        resolutionOutput = await mockResolutionUnknownAction();

      } else {

        resolutionOutput = await mockResolutionNormal();
      }

    } else {

      const result = await run(resolutionAgent, resolutionInput);

      resolutionOutput = finalOutputText(result);
    }

    console.log("\nRESOLUTION OUTPUT:");
    console.log(resolutionOutput);

    const orderId = extractOrderId(investigationOutput);
    approvedAction = extractResolutionAction(resolutionOutput);

    console.log("\nINVESTIGATED ORDER ID:");
    console.log(orderId);
    console.log("\nAPPROVED ACTION:");
    console.log(approvedAction);

    const resolutionRoute = getResolutionRoute(
      approvedAction,
      policyAllowedAction,
      orderId
    );

    if (
      resolutionRoute === "CUSTOMER_CLARIFICATION" &&
      approvedAction !== "REQUEST_INFORMATION"
    ) {
      approvedAction = "REQUEST_INFORMATION";
      resolutionOutput = `
Resolution Status: NOT_EXECUTED
Action: REQUEST_INFORMATION
Reason: A valid investigated order ID is required before this action can be executed.
`;
    }

    await saveWorkflowHistory(
      supportRequestId,
      "Resolution Agent",
      resolutionInput,
      resolutionOutput
    );

    if (resolutionRoute === "CUSTOMER_CLARIFICATION") {
      console.log("\n? Customer clarification required.");
      console.log("? Skipping Execution Agent.");
      executionOutput = `
Execution Status: NOT_REQUIRED
Action: REQUEST_INFORMATION
Result: Customer information is required before execution can continue.
Ticket ID: N/A
Error: None
`;
      verificationOutput = getExecutionVerification(
        executionOutput,
        approvedAction
      );
    } else if (resolutionRoute === "HUMAN_APPROVAL") {
      verificationOutput = `
Verification Status: PENDING_APPROVAL
Resolution Valid: No
Issue Resolved: No
Pending Actions: Human approval is required before the requested action can proceed.
Escalation Required: No
Reason: The approved action requires human approval.
Next Agent: Communication Agent
`;
    } else if (resolutionRoute === "HUMAN_SUPPORT") {
      verificationOutput = `
Verification Status: ESCALATED
Resolution Valid: No
Issue Resolved: No
Pending Actions: Human support review is required.
Escalation Required: Yes
Reason: The requested action is unknown, unsupported, or not allowed by policy.
Next Agent: Communication Agent
`;
    } else {
      console.log("\n? Running Execution Agent...");

      const executionInput = `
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
`;

      if (MOCK_MODE) {
        executionOutput = mockExecution(
          approvedAction,
          orderId,
          scenario,
          false,
          customerId
        );
      } else {
        try {
          const result = await run(
            executionAgent,
            `${executionInput}
IMPORTANT:
Use exactly these customer and order IDs, and execute only the approved action.`,
            {
              context: {
                customerId,
                approvedAction,
                orderId,
                supportRequestId,
                customerIssue: customerQuery,
                issueCategory: extractClassificationValue(
                  classificationOutput,
                  "Issue Category",
                  "Other"
                ),
                priority: extractClassificationPriority(
                  classificationOutput
                ),
              },
            }
          );

          executionOutput = finalOutputText(result);
        } catch (error) {
          executionOutput = executionFailureOutput(
            approvedAction,
            error
          );
        }
      }

      console.log("\nEXECUTION OUTPUT:");
      console.log(executionOutput);

      await saveWorkflowHistory(
        supportRequestId,
        "Execution Agent",
        executionInput,
        executionOutput
      );

      verificationOutput = getExecutionVerification(
        executionOutput,
        approvedAction
      );
    }
  }

  if (approvedAction === "REQUEST_INFORMATION" && !executionOutput) {
    executionOutput = `
Execution Status: NOT_REQUIRED
Action: REQUEST_INFORMATION
Result: Customer information is required before execution can continue.
Ticket ID: N/A
Error: None
`;
    verificationOutput = getExecutionVerification(
      executionOutput,
      approvedAction
    );
  }

  await saveWorkflowHistory(
    supportRequestId,
    "Deterministic Verification",
    executionOutput,
    verificationOutput
  );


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
emitWorkflowEvent(customerId, {
  type: "agent",
  agent: "Resolution Agent",
  status: "started",
});

    const retryResolutionInput = `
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
`;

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
        retryResolutionInput
      );

      resolutionOutput =
        finalOutputText(retryResolutionResult);
    }


    console.log("\nRETRY RESOLUTION OUTPUT:");
    console.log(resolutionOutput);
    
    emitWorkflowEvent(customerId, {
  type: "agent",
  agent: "Resolution Agent",
  status: "completed",
});

    // ==========================================================
    // RETRY EXECUTION
    // ==========================================================
    emitWorkflowEvent(customerId, {
  type: "agent",
  agent: "Execution Agent",
  status: "started",
});
    const retryOrderId = extractOrderId(investigationOutput);
    let retryApprovedAction = extractResolutionAction(resolutionOutput);

    const retryRoute = getResolutionRoute(
      retryApprovedAction,
      policyAllowedAction,
      retryOrderId
    );

    if (
      retryRoute === "CUSTOMER_CLARIFICATION" &&
      retryApprovedAction !== "REQUEST_INFORMATION"
    ) {
      retryApprovedAction = "REQUEST_INFORMATION";
      resolutionOutput = `
Resolution Status: NOT_EXECUTED
Action: REQUEST_INFORMATION
Reason: A valid investigated order ID is required before this action can be executed.
`;
    }

    approvedAction = retryApprovedAction;

    console.log("\nRETRY ORDER ID:");
    console.log(retryOrderId);
    console.log("\nRETRY APPROVED ACTION:");
    console.log(retryApprovedAction);

    await saveWorkflowHistory(
      supportRequestId,
      "Resolution Agent",
      retryResolutionInput,
      resolutionOutput
    );

    executionOutput = "";

    if (retryRoute === "CUSTOMER_CLARIFICATION") {
      console.log("\n? Customer clarification required.");
      console.log("? Skipping Execution Agent.");
      executionOutput = `
Execution Status: NOT_REQUIRED
Action: REQUEST_INFORMATION
Result: Customer information is required before execution can continue.
Ticket ID: N/A
Error: None
`;
      verificationOutput = getExecutionVerification(
        executionOutput,
        retryApprovedAction
      );
    } else if (retryRoute === "HUMAN_APPROVAL") {
      verificationOutput = `
Verification Status: PENDING_APPROVAL
Resolution Valid: No
Issue Resolved: No
Pending Actions: Human approval is required before the requested action can proceed.
Escalation Required: No
Reason: The approved action requires human approval.
Next Agent: Communication Agent
`;
    } else if (retryRoute === "HUMAN_SUPPORT") {
      verificationOutput = `
Verification Status: ESCALATED
Resolution Valid: No
Issue Resolved: No
Pending Actions: Human support review is required.
Escalation Required: Yes
Reason: The requested action is unknown, unsupported, or not allowed by policy.
Next Agent: Communication Agent
`;
    } else {
      console.log("\n? Retrying Execution Agent...");

      const retryExecutionInput = `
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
`;

      if (MOCK_MODE) {
        executionOutput = mockExecution(
          retryApprovedAction,
          retryOrderId,
          scenario,
          true,
          customerId
        );
      } else {
        try {
          const retryExecutionResult = await run(
            executionAgent,
            `${retryExecutionInput}
IMPORTANT:
For RESOLVE_DELIVERY_DELAY, call the resolve_delivery_delay tool
using exactly orderId ${retryOrderId} and customerId ${customerId}.
Do not infer or request these values.`,
            {
              context: {
                customerId,
                approvedAction: retryApprovedAction,
                orderId: retryOrderId,
                supportRequestId,
                customerIssue: customerQuery,
                issueCategory: extractClassificationValue(
                  classificationOutput,
                  "Issue Category",
                  "Other"
                ),
                priority: extractClassificationPriority(
                  classificationOutput
                ),
              },
            }
          );

          executionOutput = finalOutputText(retryExecutionResult);
        } catch (error) {
          executionOutput = executionFailureOutput(
            retryApprovedAction,
            error
          );
        }
      }

      await saveWorkflowHistory(
        supportRequestId,
        "Execution Agent",
        retryExecutionInput,
        executionOutput
      );

      verificationOutput = getExecutionVerification(
        executionOutput,
        retryApprovedAction
      );
    }

    console.log("\nRETRY EXECUTION OUTPUT:");
    console.log(executionOutput);


    verificationDecision =
      retryApprovedAction === "REQUEST_INFORMATION"
        ? {
            verified: false,
            failed: false,
            escalated: false,
          }
        : getVerificationDecision(verificationOutput);

    await saveWorkflowHistory(
      supportRequestId,
      "Deterministic Verification",
      executionOutput,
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

  emitWorkflowEvent(customerId, {
  type: "agent",
  agent: "Execution Agent",
  status: "completed",
});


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

  } else if (
    policyDecision.approvalRequired ||
    (
      !verificationDecision.escalated &&
      (
        approvedAction === "REQUEST_REFUND" ||
        approvedAction === "REQUEST_REPLACEMENT"
      )
    )
  ) {

    finalStatus =
      "AWAITING_APPROVAL";

  } else if (
    policyDecision.escalated ||
    approvedAction === "ESCALATE" ||
    verificationDecision.escalated
  ) {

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

    const failedVerificationOutput = verificationOutput;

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

    await saveWorkflowHistory(
      supportRequestId,
      "Resolution Agent",
      failedVerificationOutput,
      resolutionOutput
    );
    await saveWorkflowHistory(
      supportRequestId,
      "Deterministic Verification",
      executionOutput,
      verificationOutput
    );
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

emitWorkflowEvent(customerId, {
  type: "agent",
  agent: "Communication Agent",
  status: "started",
});

  let communicationOutput: string;
  const communicationHistoryInput = `
Original Customer Issue:
${customerQuery}

Investigation Findings:
${investigationOutput}

Policy Result:
${policyOutput}

Resolution Result:
${resolutionOutput}

Execution Result:
${executionOutput}

Verification Result:
${verificationOutput}

Final Workflow Status:
${finalStatus}
`;

  if (MOCK_MODE) {

    if (
      finalStatus === "VERIFIED" &&
      approvedAction === "CREATE_SUPPORT_TICKET"
    ) {

      communicationOutput = `
A support ticket has been created for your issue.
Our support team will review it and follow up.
`;

    } else if (finalStatus === "VERIFIED") {

      communicationOutput =
        await mockCommunicationNormal();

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

Approved Action:
${approvedAction}

Investigation Findings:
${investigationOutput}

Policy Result:
${policyOutput}

Resolution Result:
${resolutionOutput}

Execution Result:
${executionOutput}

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

- If the Approved Action is CREATE_SUPPORT_TICKET, confirm that the ticket
  was created and explain that the issue still needs support follow-up.
- Do not claim the underlying issue is resolved unless the execution result
  and verification result establish that it is resolved.
- For other verified resolution actions, tell the customer that the issue
  has been successfully resolved.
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
  communicationHistoryInput,
  communicationOutput
);

async function saveWorkflowHistory(
  supportRequestId: string,
  agentName: string,
  input: string | undefined,
  output: string,
  status: string = "COMPLETED"
) {
  await workflowPersistence.workflowHistory.create({
    data: {
      supportRequestId,
      agentName,
      input,
      output,
      status,
    },
  });
}
await workflowPersistence.supportRequest.update({
  where: {
    id: supportRequestId,
  },
  data: {
    status: finalStatus,
    finalResponse: communicationOutput,
  },
});

emitWorkflowEvent(customerId, {
  type: "agent",
  agent: "Communication Agent",
  status: "completed",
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

    executionOutput,

    approvedAction,

    verificationOutput,

    communicationOutput,

    finalStatus,

    replanCount,

  };

}
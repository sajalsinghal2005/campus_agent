import assert from "node:assert/strict";

process.env.MOCK_MODE = "true";

const { runSupportWorkflow } = await import("./orchestrator.js");
const legacyVerificationLabel = ["Verification", "Agent"].join(" ");

function createWorkflowPersistence() {
  const requests: Array<{
    id: string;
    customerId: string;
    message: string;
    status: string;
    finalResponse?: string;
  }> = [];
  const history: Array<{
    supportRequestId: string;
    agentName: string;
    input: string | undefined;
    output: string;
    status: string;
  }> = [];

  return {
    requests,
    history,
    supportRequest: {
      async create({ data }: {
        data: { customerId: string; message: string; status: string };
      }) {
        const request = { id: `test-${requests.length + 1}`, ...data };
        requests.push(request);
        return { id: request.id };
      },
      async update({ where, data }: {
        where: { id: string };
        data: { status: string; finalResponse: string };
      }) {
        const request = requests.find((entry) => entry.id === where.id);
        assert.ok(request);
        Object.assign(request, data);
      },
    },
    workflowHistory: {
      async create({ data }: {
        data: {
          supportRequestId: string;
          agentName: string;
          input: string | undefined;
          output: string;
          status: string;
        };
      }) {
        history.push(data);
      },
    },
  };
}

type WorkflowTest = {
  name: string;
  run: () => Promise<void>;
};

const workflowTests: WorkflowTest[] = [
  {
    name: "normal delivery resolution verifies without replanning",
    run: async () => {
      const persistence = createWorkflowPersistence();
      const result = await runSupportWorkflow(
        "My delivery is delayed.",
        "CUS101",
        persistence
      );

      assert.equal(result.finalStatus, "VERIFIED");
      assert.equal(result.replanCount, 0);
      assert.match(result.investigationOutput, /Relevant order:\s*ORD101/);
      assert.match(result.verificationOutput, /Verification Status: VERIFIED/);
      assert.match(result.communicationOutput, /successfully resolved/i);
      assert.equal(
        persistence.history.filter((entry) => entry.agentName === "Execution Agent").length,
        1
      );
      assert.equal(
        persistence.history.filter(
          (entry) => entry.agentName === "Deterministic Verification"
        ).length,
        1
      );
      assert.equal(
        persistence.history.some((entry) => entry.agentName === legacyVerificationLabel),
        false
      );
      assert.equal(
        persistence.history.filter((entry) => entry.agentName === "Communication Agent").length,
        1
      );
      assert.equal(persistence.requests[0]?.status, "VERIFIED");
      assert.equal(
        persistence.requests[0]?.finalResponse,
        result.communicationOutput
      );
    },
  },
  {
    name: "missing order information skips execution",
    run: async () => {
      const persistence = createWorkflowPersistence();
      const result = await runSupportWorkflow(
        "I have a delivery problem but I don't know the order number.",
        "CUS101",
        persistence
      );

      assert.equal(result.finalStatus, "AWAITING_INFORMATION");
      assert.match(result.verificationOutput, /Verification Status: NOT_REQUIRED/);
      assert.equal(
        persistence.history.some((entry) =>
          entry.agentName.startsWith("Execution Agent")
        ),
        false
      );
      assert.equal(
        persistence.history.some((entry) => entry.agentName === legacyVerificationLabel),
        false
      );
      assert.equal(
        persistence.history.some((entry) => entry.agentName === "Resolution Agent"),
        true
      );
      assert.equal(
        persistence.history.some((entry) => entry.agentName === "Communication Agent"),
        true
      );
    },
  },
  {
    name: "refund with missing order number requests clarification",
    run: async () => {
      const persistence = createWorkflowPersistence();
      const result = await runSupportWorkflow(
        "I want a refund but I don't know my order number.",
        "CUS101",
        persistence
      );

      assert.equal(result.finalStatus, "AWAITING_INFORMATION");
      assert.match(result.verificationOutput, /Verification Status: NOT_REQUIRED/);
      assert.equal(
        persistence.history.some((entry) =>
          entry.agentName.startsWith("Execution Agent")
        ),
        false
      );
      assert.equal(
        persistence.history.some((entry) => entry.agentName === "Communication Agent"),
        true
      );
    },
  },
  {
    name: "refund requests wait for human approval",
    run: async () => {
      const persistence = createWorkflowPersistence();
      const result = await runSupportWorkflow(
        "I want a refund for my order.",
        "CUS101",
        persistence
      );

      assert.equal(result.finalStatus, "AWAITING_APPROVAL");
      assert.equal(
        persistence.history.some((entry) => entry.agentName === "Execution Agent"),
        false
      );
    },
  },
  {
    name: "an order-specific action without one verified order requests clarification",
    run: async () => {
      const persistence = createWorkflowPersistence();
      const result = await runSupportWorkflow(
        "My delivery is delayed.",
        "CUS999",
        persistence
      );

      assert.equal(result.finalStatus, "AWAITING_INFORMATION");
      assert.match(result.verificationOutput, /Verification Status: NOT_REQUIRED/);
      assert.equal(
        persistence.history.some((entry) =>
          entry.agentName.startsWith("Execution Agent")
        ),
        false
      );
    },
  },
  {
    name: "unknown resolution actions go to human support without execution",
    run: async () => {
      const persistence = createWorkflowPersistence();
      const result = await runSupportWorkflow(
        "Please use an unknown action.",
        "CUS101",
        persistence
      );

      assert.equal(result.finalStatus, "ESCALATION_REQUIRED");
      assert.match(result.verificationOutput, /Verification Status: ESCALATED/);
      assert.equal(
        persistence.history.some((entry) => entry.agentName === "Execution Agent"),
        false
      );
    },
  },
  {
    name: "unverified policy decisions go to human support without execution",
    run: async () => {
      const persistence = createWorkflowPersistence();
      const result = await runSupportWorkflow(
        "The unverified policy should not authorize execution.",
        "CUS101",
        persistence
      );

      assert.equal(result.finalStatus, "ESCALATION_REQUIRED");
      assert.equal(
        persistence.history.some((entry) =>
          entry.agentName.startsWith("Execution Agent")
        ),
        false
      );
    },
  },
  {
    name: "a failed execution is replanned and retried deterministically",
    run: async () => {
      const persistence = createWorkflowPersistence();
      const result = await runSupportWorkflow(
        "Verification failure: retry resolution.",
        "CUS101",
        persistence
      );

      assert.equal(result.finalStatus, "VERIFIED");
      assert.equal(result.replanCount, 1);
      assert.match(result.verificationOutput, /Verification Status: VERIFIED/);
    },
  },
  {
    name: "repeated failures escalate after the retry limit",
    run: async () => {
      const persistence = createWorkflowPersistence();
      const result = await runSupportWorkflow(
        "Always fail and reach maximum retry.",
        "CUS101",
        persistence
      );

      assert.equal(result.finalStatus, "ESCALATION_REQUIRED");
      assert.equal(result.replanCount, 2);
      assert.match(result.verificationOutput, /Verification Status: ESCALATED/);
    },
  },
  {
    name: "support tickets execute only when policy allows them",
    run: async () => {
      const persistence = createWorkflowPersistence();
      const result = await runSupportWorkflow(
        "Please create a support ticket.",
        "CUS101",
        persistence
      );

      assert.equal(result.finalStatus, "VERIFIED");
      assert.match(result.verificationOutput, /Verification Status: VERIFIED/);
      assert.match(result.verificationOutput, /Issue Resolved: No/);
      assert.match(result.communicationOutput, /support ticket has been created/i);
      assert.match(
        persistence.history.find((entry) => entry.agentName === "Execution Agent")?.output ?? "",
        /Execution Status: SUCCESS[\s\S]*Action: CREATE_SUPPORT_TICKET/
      );
    },
  },
];

let passed = 0;

for (const workflowTest of workflowTests) {
  await workflowTest.run();
  passed++;
  console.log(`PASS ${workflowTest.name}`);
}

console.log(`Passed ${passed} MOCK_MODE workflow scenarios.`);

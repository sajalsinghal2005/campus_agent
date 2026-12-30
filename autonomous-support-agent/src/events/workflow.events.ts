import type { ServerResponse } from "node:http";

type WorkflowEvent = {
  type: "agent";
  agent: string;
  status: "started" | "completed";
};

const clients = new Map<string, Set<ServerResponse>>();

export function addWorkflowClient(
  customerId: string,
  response: ServerResponse
) {
  let customerClients = clients.get(customerId);

  if (!customerClients) {
    customerClients = new Set();
    clients.set(customerId, customerClients);
  }

  customerClients.add(response);

  response.on("close", () => {
    customerClients?.delete(response);

    if (customerClients && customerClients.size === 0) {
      clients.delete(customerId);
    }
  });
}

export function emitWorkflowEvent(
  customerId: string,
  event: WorkflowEvent
) {
  const customerClients = clients.get(customerId);

  if (!customerClients) {
    return;
  }

  const payload = `data: ${JSON.stringify(event)}\n\n`;

  for (const response of customerClients) {
    response.write(payload);
  }
}
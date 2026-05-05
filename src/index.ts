import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { PajGpsClient } from "./api/client.js";
import { getDeviceTools } from "./tools/devices.js";
import { getPositionTools } from "./tools/positions.js";
import { getAlertTools } from "./tools/alerts.js";
import { getSensorTools } from "./tools/sensors.js";

const email = process.env.PAJ_GPS_EMAIL;
const password = process.env.PAJ_GPS_PASSWORD;

if (!email || !password) {
  console.error("Error: PAJ_GPS_EMAIL and PAJ_GPS_PASSWORD environment variables are required");
  process.exit(1);
}

const client = new PajGpsClient(email, password);

const allTools = {
  ...getDeviceTools(client),
  ...getPositionTools(client),
  ...getAlertTools(client),
  ...getSensorTools(client),
};

const server = new Server(
  { name: "paj-gps", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: Object.entries(allTools).map(([name, tool]) => ({
    name,
    description: tool.description,
    inputSchema: tool.inputSchema,
  })),
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const tool = allTools[name as keyof typeof allTools];
  if (!tool) {
    return { content: [{ type: "text", text: `Unknown tool: ${name}` }], isError: true };
  }
  try {
    return await tool.handler(args as any);
  } catch (error: any) {
    return { content: [{ type: "text", text: `Error: ${error.message}` }], isError: true };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("Fatal:", error);
  process.exit(1);
});

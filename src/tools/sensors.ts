import { PajGpsClient } from "../api/client.js";

export function getSensorTools(client: PajGpsClient) {
  return {
    "paj-get-sensor-data": {
      description: "Get latest sensor readings (voltage) for a specific device",
      inputSchema: {
        type: "object" as const,
        properties: {
          device_id: { type: "number", description: "Device ID to query sensor data for" },
        },
        required: ["device_id"],
      },
      handler: async (args: { device_id: number }) => {
        const response = await client.getSensorData(args.device_id);
        return { content: [{ type: "text", text: JSON.stringify(response, null, 2) }] };
      },
    },
  };
}

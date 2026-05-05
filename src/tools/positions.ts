import { PajGpsClient } from "../api/client.js";

export function getPositionTools(client: PajGpsClient) {
  return {
    "paj-get-positions": {
      description: "Get last known GPS positions for specified devices (or all devices if none specified). Returns lat, lng, speed, direction, battery level.",
      inputSchema: {
        type: "object" as const,
        properties: {
          device_ids: {
            type: "array",
            items: { type: "number" },
            description: "Device IDs to query. If empty, queries all devices.",
          },
        },
      },
      handler: async (args: { device_ids?: number[] }) => {
        let deviceIds = args.device_ids;
        if (!deviceIds || deviceIds.length === 0) {
          const devicesResp = await client.getDevices();
          deviceIds = devicesResp.success.map((d) => d.id);
        }
        if (deviceIds.length === 0) {
          return { content: [{ type: "text", text: "No devices found on account." }] };
        }
        const response = await client.getPositions(deviceIds);
        const positions = response.success.map((p) => ({
          device_id: p.iddevice,
          latitude: p.lat,
          longitude: p.lng,
          speed_kmh: p.speed,
          direction_degrees: p.direction,
          battery_percent: p.battery,
          google_maps_link: `https://www.google.com/maps?q=${p.lat},${p.lng}`,
        }));
        return { content: [{ type: "text", text: JSON.stringify(positions, null, 2) }] };
      },
    },

    "paj-get-route-history": {
      description: "Get route history for a device between two dates. Returns list of GPS points.",
      inputSchema: {
        type: "object" as const,
        properties: {
          device_id: { type: "number", description: "Device ID" },
          from: { type: "string", description: "Start date/time (ISO 8601, e.g. 2026-05-01T00:00:00)" },
          to: { type: "string", description: "End date/time (ISO 8601, e.g. 2026-05-02T23:59:59)" },
        },
        required: ["device_id", "from", "to"],
      },
      handler: async (args: { device_id: number; from: string; to: string }) => {
        const response = await client.getRouteHistory(args.device_id, args.from, args.to);
        return { content: [{ type: "text", text: JSON.stringify(response, null, 2) }] };
      },
    },
  };
}

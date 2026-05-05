import { PajGpsClient } from "../api/client.js";
import { ALERT_TYPE_MAP, type AlertType } from "../api/types.js";

export function getAlertTools(client: PajGpsClient) {
  return {
    "paj-get-alerts": {
      description: "Get unread alerts/notifications from PAJ GPS devices (SOS, battery, speed, shock, etc.)",
      inputSchema: {
        type: "object" as const,
        properties: {
          include_read: {
            type: "boolean",
            description: "Include already-read alerts (default: false, only unread)",
          },
        },
      },
      handler: async (args: { include_read?: boolean }) => {
        const response = await client.getAlerts(!args.include_read);
        const alerts = response.success.map((a) => ({
          id: a.id,
          device_id: a.iddevice,
          alert_type_id: a.meldungtyp,
          alert_type_name: getAlertTypeName(a.meldungtyp),
          created_at: a.created_at,
          message: a.message,
        }));
        return { content: [{ type: "text", text: JSON.stringify(alerts, null, 2) }] };
      },
    },

    "paj-mark-alerts-read": {
      description: "Mark all alerts of a specific type as read",
      inputSchema: {
        type: "object" as const,
        properties: {
          alert_type: {
            type: "string",
            enum: Object.keys(ALERT_TYPE_MAP),
            description: "Alert type to mark as read",
          },
        },
        required: ["alert_type"],
      },
      handler: async (args: { alert_type: AlertType }) => {
        const mapping = ALERT_TYPE_MAP[args.alert_type];
        if (!mapping) {
          return { content: [{ type: "text", text: `Unknown alert type: ${args.alert_type}` }], isError: true };
        }
        await client.markAlertsRead(mapping.id);
        return { content: [{ type: "text", text: `All "${args.alert_type}" alerts marked as read.` }] };
      },
    },

    "paj-set-alert": {
      description: "Enable or disable a specific alert type on a device",
      inputSchema: {
        type: "object" as const,
        properties: {
          device_id: { type: "number", description: "Device ID" },
          alert_type: {
            type: "string",
            enum: Object.keys(ALERT_TYPE_MAP),
            description: "Alert type",
          },
          enabled: { type: "boolean", description: "true to enable, false to disable" },
        },
        required: ["device_id", "alert_type", "enabled"],
      },
      handler: async (args: { device_id: number; alert_type: AlertType; enabled: boolean }) => {
        const mapping = ALERT_TYPE_MAP[args.alert_type];
        if (!mapping) {
          return { content: [{ type: "text", text: `Unknown alert type: ${args.alert_type}` }], isError: true };
        }
        await client.setAlertState(args.device_id, mapping.field, args.enabled);
        return {
          content: [
            { type: "text", text: `Alert "${args.alert_type}" ${args.enabled ? "enabled" : "disabled"} on device ${args.device_id}.` },
          ],
        };
      },
    },
  };
}

function getAlertTypeName(typeId: number): string {
  for (const [name, mapping] of Object.entries(ALERT_TYPE_MAP)) {
    if (mapping.id === typeId) return name;
  }
  return `unknown_${typeId}`;
}

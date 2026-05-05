import { describe, it, expect, vi, beforeEach } from "vitest";
import { getAlertTools } from "../../src/tools/alerts.js";
import { PajGpsClient } from "../../src/api/client.js";

describe("Alert Tools", () => {
  let mockClient: any;
  let tools: ReturnType<typeof getAlertTools>;

  beforeEach(() => {
    mockClient = {
      getAlerts: vi.fn(),
      markAlertsRead: vi.fn(),
      setAlertState: vi.fn(),
    };
    tools = getAlertTools(mockClient as unknown as PajGpsClient);
  });

  describe("paj-get-alerts", () => {
    it("fetches unread alerts by default", async () => {
      mockClient.getAlerts.mockResolvedValue({
        success: [
          { id: 1, iddevice: 10, meldungtyp: 4, created_at: "2026-05-04T08:00:00", message: "SOS pressed" },
          { id: 2, iddevice: 10, meldungtyp: 2, created_at: "2026-05-04T09:00:00", message: null },
        ],
      });

      const result = await tools["paj-get-alerts"].handler({});
      const parsed = JSON.parse(result.content[0].text);

      expect(mockClient.getAlerts).toHaveBeenCalledWith(true); // unreadOnly=true
      expect(parsed).toHaveLength(2);
      expect(parsed[0].alert_type_name).toBe("sos");
      expect(parsed[1].alert_type_name).toBe("battery");
    });

    it("includes read alerts when requested", async () => {
      mockClient.getAlerts.mockResolvedValue({ success: [] });

      await tools["paj-get-alerts"].handler({ include_read: true });
      expect(mockClient.getAlerts).toHaveBeenCalledWith(false);
    });

    it("handles unknown alert type ID gracefully", async () => {
      mockClient.getAlerts.mockResolvedValue({
        success: [{ id: 99, iddevice: 1, meldungtyp: 999, created_at: "2026-05-01", message: "" }],
      });

      const result = await tools["paj-get-alerts"].handler({});
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed[0].alert_type_name).toBe("unknown_999");
    });

    it("maps all known alert types correctly", async () => {
      const types = [
        { meldungtyp: 1, expected: "shock" },
        { meldungtyp: 2, expected: "battery" },
        { meldungtyp: 4, expected: "sos" },
        { meldungtyp: 5, expected: "speed" },
        { meldungtyp: 6, expected: "power_cutoff" },
        { meldungtyp: 7, expected: "ignition" },
        { meldungtyp: 9, expected: "drop" },
        { meldungtyp: 13, expected: "voltage" },
      ];

      mockClient.getAlerts.mockResolvedValue({
        success: types.map((t, i) => ({ id: i, iddevice: 1, meldungtyp: t.meldungtyp, created_at: "" })),
      });

      const result = await tools["paj-get-alerts"].handler({});
      const parsed = JSON.parse(result.content[0].text);

      for (let i = 0; i < types.length; i++) {
        expect(parsed[i].alert_type_name).toBe(types[i].expected);
      }
    });

    it("handles empty alerts list", async () => {
      mockClient.getAlerts.mockResolvedValue({ success: [] });

      const result = await tools["paj-get-alerts"].handler({});
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toEqual([]);
    });

    it("handles large number of alerts", async () => {
      mockClient.getAlerts.mockResolvedValue({
        success: Array.from({ length: 500 }, (_, i) => ({
          id: i,
          iddevice: i % 10,
          meldungtyp: 4,
          created_at: `2026-05-0${(i % 9) + 1}`,
        })),
      });

      const result = await tools["paj-get-alerts"].handler({});
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toHaveLength(500);
    });
  });

  describe("paj-mark-alerts-read", () => {
    it("calls markAlertsRead with correct type ID", async () => {
      mockClient.markAlertsRead.mockResolvedValue(undefined);

      const result = await tools["paj-mark-alerts-read"].handler({ alert_type: "sos" });
      expect(mockClient.markAlertsRead).toHaveBeenCalledWith(4);
      expect(result.content[0].text).toContain("marked as read");
    });

    it("handles all valid alert types", async () => {
      mockClient.markAlertsRead.mockResolvedValue(undefined);
      const types = ["shock", "battery", "sos", "speed", "power_cutoff", "ignition", "drop", "voltage"] as const;

      for (const type of types) {
        await tools["paj-mark-alerts-read"].handler({ alert_type: type });
      }
      expect(mockClient.markAlertsRead).toHaveBeenCalledTimes(8);
    });

    it("returns error for invalid alert type", async () => {
      const result = await tools["paj-mark-alerts-read"].handler({ alert_type: "nonexistent" as any });
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("Unknown alert type");
    });

    it("propagates API errors", async () => {
      mockClient.markAlertsRead.mockRejectedValue(new Error("Server error"));
      await expect(tools["paj-mark-alerts-read"].handler({ alert_type: "sos" })).rejects.toThrow("Server error");
    });
  });

  describe("paj-set-alert", () => {
    it("enables alert on device", async () => {
      mockClient.setAlertState.mockResolvedValue(undefined);

      const result = await tools["paj-set-alert"].handler({
        device_id: 42,
        alert_type: "speed",
        enabled: true,
      });

      expect(mockClient.setAlertState).toHaveBeenCalledWith(42, "alarmgeschwindigkeit", true);
      expect(result.content[0].text).toContain("enabled");
      expect(result.content[0].text).toContain("42");
    });

    it("disables alert on device", async () => {
      mockClient.setAlertState.mockResolvedValue(undefined);

      const result = await tools["paj-set-alert"].handler({
        device_id: 7,
        alert_type: "sos",
        enabled: false,
      });

      expect(mockClient.setAlertState).toHaveBeenCalledWith(7, "alarmsos", false);
      expect(result.content[0].text).toContain("disabled");
    });

    it("returns error for invalid alert type", async () => {
      const result = await tools["paj-set-alert"].handler({
        device_id: 1,
        alert_type: "garbage" as any,
        enabled: true,
      });
      expect(result.isError).toBe(true);
    });

    it("uses correct field names for each alert type", async () => {
      mockClient.setAlertState.mockResolvedValue(undefined);

      const expectedFields: Record<string, string> = {
        shock: "alarmbewegung",
        battery: "alarmakkuwarnung",
        sos: "alarmsos",
        speed: "alarmgeschwindigkeit",
        power_cutoff: "alarmstromunterbrechung",
        ignition: "alarmzuendalarm",
        drop: "alarm_fall_enabled",
        voltage: "alarm_volt",
      };

      for (const [type, field] of Object.entries(expectedFields)) {
        await tools["paj-set-alert"].handler({ device_id: 1, alert_type: type as any, enabled: true });
        expect(mockClient.setAlertState).toHaveBeenCalledWith(1, field, true);
      }
    });
  });
});

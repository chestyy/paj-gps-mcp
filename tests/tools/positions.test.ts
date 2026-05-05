import { describe, it, expect, vi, beforeEach } from "vitest";
import { getPositionTools } from "../../src/tools/positions.js";
import { PajGpsClient } from "../../src/api/client.js";

describe("Position Tools", () => {
  let mockClient: any;
  let tools: ReturnType<typeof getPositionTools>;

  beforeEach(() => {
    mockClient = {
      getDevices: vi.fn(),
      getPositions: vi.fn(),
      getRouteHistory: vi.fn(),
    };
    tools = getPositionTools(mockClient as unknown as PajGpsClient);
  });

  describe("paj-get-positions", () => {
    it("queries specific device IDs when provided", async () => {
      mockClient.getPositions.mockResolvedValue({
        success: [
          { iddevice: 1, lat: 44.912, lng: 8.615, direction: 180, speed: 60, battery: 75 },
        ],
      });

      const result = await tools["paj-get-positions"].handler({ device_ids: [1] });
      const parsed = JSON.parse(result.content[0].text);

      expect(mockClient.getDevices).not.toHaveBeenCalled();
      expect(mockClient.getPositions).toHaveBeenCalledWith([1]);
      expect(parsed[0].latitude).toBe(44.912);
      expect(parsed[0].longitude).toBe(8.615);
      expect(parsed[0].speed_kmh).toBe(60);
      expect(parsed[0].battery_percent).toBe(75);
      expect(parsed[0].google_maps_link).toContain("44.912,8.615");
    });

    it("auto-discovers all devices when no IDs provided", async () => {
      mockClient.getDevices.mockResolvedValue({
        success: [{ id: 10 }, { id: 20 }, { id: 30 }],
      });
      mockClient.getPositions.mockResolvedValue({
        success: [
          { iddevice: 10, lat: 1, lng: 2, direction: 0, speed: 0, battery: 100 },
          { iddevice: 20, lat: 3, lng: 4, direction: 90, speed: 30, battery: 50 },
          { iddevice: 30, lat: 5, lng: 6, direction: 270, speed: 120, battery: 10 },
        ],
      });

      const result = await tools["paj-get-positions"].handler({});
      const parsed = JSON.parse(result.content[0].text);

      expect(mockClient.getDevices).toHaveBeenCalled();
      expect(mockClient.getPositions).toHaveBeenCalledWith([10, 20, 30]);
      expect(parsed).toHaveLength(3);
    });

    it("returns message when no devices exist", async () => {
      mockClient.getDevices.mockResolvedValue({ success: [] });

      const result = await tools["paj-get-positions"].handler({});
      expect(result.content[0].text).toContain("No devices found");
      expect(mockClient.getPositions).not.toHaveBeenCalled();
    });

    it("handles empty device_ids array same as undefined", async () => {
      mockClient.getDevices.mockResolvedValue({ success: [{ id: 5 }] });
      mockClient.getPositions.mockResolvedValue({
        success: [{ iddevice: 5, lat: 0, lng: 0, direction: 0, speed: 0, battery: 0 }],
      });

      await tools["paj-get-positions"].handler({ device_ids: [] });
      expect(mockClient.getDevices).toHaveBeenCalled();
    });

    it("handles position at 0,0 (null island) without errors", async () => {
      mockClient.getPositions.mockResolvedValue({
        success: [{ iddevice: 1, lat: 0, lng: 0, direction: 0, speed: 0, battery: 0 }],
      });

      const result = await tools["paj-get-positions"].handler({ device_ids: [1] });
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed[0].latitude).toBe(0);
      expect(parsed[0].longitude).toBe(0);
      expect(parsed[0].google_maps_link).toContain("0,0");
    });

    it("handles negative coordinates correctly", async () => {
      mockClient.getPositions.mockResolvedValue({
        success: [{ iddevice: 1, lat: -33.8688, lng: -151.2093, direction: 45, speed: 10, battery: 88 }],
      });

      const result = await tools["paj-get-positions"].handler({ device_ids: [1] });
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed[0].latitude).toBe(-33.8688);
      expect(parsed[0].google_maps_link).toContain("-33.8688,-151.2093");
    });

    it("handles very high speed values", async () => {
      mockClient.getPositions.mockResolvedValue({
        success: [{ iddevice: 1, lat: 45, lng: 8, direction: 0, speed: 999, battery: 100 }],
      });

      const result = await tools["paj-get-positions"].handler({ device_ids: [1] });
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed[0].speed_kmh).toBe(999);
    });
  });

  describe("paj-get-route-history", () => {
    it("passes correct parameters", async () => {
      mockClient.getRouteHistory.mockResolvedValue({ success: [{ lat: 1, lng: 2 }] });

      await tools["paj-get-route-history"].handler({
        device_id: 42,
        from: "2026-05-01T00:00:00",
        to: "2026-05-01T23:59:59",
      });

      expect(mockClient.getRouteHistory).toHaveBeenCalledWith(42, "2026-05-01T00:00:00", "2026-05-01T23:59:59");
    });

    it("returns raw API response as JSON", async () => {
      const mockData = {
        success: [
          { lat: 44.9, lng: 8.6, speed: 50, time: "2026-05-01T10:00:00" },
          { lat: 44.91, lng: 8.61, speed: 55, time: "2026-05-01T10:05:00" },
        ],
      };
      mockClient.getRouteHistory.mockResolvedValue(mockData);

      const result = await tools["paj-get-route-history"].handler({
        device_id: 1,
        from: "2026-05-01T00:00:00",
        to: "2026-05-01T23:59:59",
      });
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed.success).toHaveLength(2);
    });

    it("propagates errors from API", async () => {
      mockClient.getRouteHistory.mockRejectedValue(new Error("Device not found"));
      await expect(
        tools["paj-get-route-history"].handler({ device_id: 999, from: "x", to: "y" })
      ).rejects.toThrow("Device not found");
    });
  });
});

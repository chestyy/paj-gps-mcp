import { describe, it, expect, vi, beforeEach } from "vitest";
import { getDeviceTools } from "../../src/tools/devices.js";
import { PajGpsClient } from "../../src/api/client.js";

// Mock the client
vi.mock("../../src/api/client.js", () => ({
  PajGpsClient: vi.fn(),
}));

describe("Device Tools", () => {
  let mockClient: any;
  let tools: ReturnType<typeof getDeviceTools>;

  beforeEach(() => {
    mockClient = {
      getDevices: vi.fn(),
      getCarDevices: vi.fn(),
    };
    tools = getDeviceTools(mockClient as unknown as PajGpsClient);
  });

  describe("paj-list-devices", () => {
    it("returns formatted device list with all alarm states", async () => {
      mockClient.getDevices.mockResolvedValue({
        success: [
          {
            id: 42,
            name: "Fleet Truck 1",
            imei: "123456789012345",
            device_models: [
              {
                model: "ALLROUND Finder 4G",
                standalone_battery: 1,
                alarm_sos: 1,
                alarm_erschuetterung: 1,
                alarm_volt: 0,
                alarm_batteriestand: 1,
                alarm_geschwindigkeit: 1,
                alarm_stromunterbrechung: 0,
                alarm_zuendalarm: 0,
                alarm_drop: 1,
              },
            ],
            alarmsos: 1,
            alarmbewegung: 0,
            alarm_volt: 0,
            alarmakkuwarnung: 1,
            alarmgeschwindigkeit: 1,
            alarmstromunterbrechung: 0,
            alarmzuendalarm: 0,
            alarm_fall_enabled: 0,
          },
        ],
      });

      const result = await tools["paj-list-devices"].handler({});
      const parsed = JSON.parse(result.content[0].text);

      expect(parsed).toHaveLength(1);
      expect(parsed[0].id).toBe(42);
      expect(parsed[0].name).toBe("Fleet Truck 1");
      expect(parsed[0].model).toBe("ALLROUND Finder 4G");
      expect(parsed[0].alarms.sos).toEqual({ available: true, enabled: true });
      expect(parsed[0].alarms.shock).toEqual({ available: true, enabled: false });
      expect(parsed[0].alarms.voltage).toEqual({ available: false, enabled: false });
    });

    it("handles device with no device_models gracefully", async () => {
      mockClient.getDevices.mockResolvedValue({
        success: [
          {
            id: 99,
            name: "Broken Tracker",
            imei: "000",
            device_models: [],
            alarmsos: 0,
            alarmbewegung: 0,
            alarm_volt: 0,
            alarmakkuwarnung: 0,
            alarmgeschwindigkeit: 0,
            alarmstromunterbrechung: 0,
            alarmzuendalarm: 0,
            alarm_fall_enabled: 0,
          },
        ],
      });

      const result = await tools["paj-list-devices"].handler({});
      const parsed = JSON.parse(result.content[0].text);

      expect(parsed[0].model).toBe("unknown");
      // All alarms should show available: false since device_models[0] is undefined
      expect(parsed[0].alarms.sos.available).toBe(false);
    });

    it("handles empty device list", async () => {
      mockClient.getDevices.mockResolvedValue({ success: [] });

      const result = await tools["paj-list-devices"].handler({});
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toEqual([]);
    });

    it("handles multiple devices", async () => {
      mockClient.getDevices.mockResolvedValue({
        success: Array.from({ length: 50 }, (_, i) => ({
          id: i,
          name: `Device ${i}`,
          imei: `${i}`.padStart(15, "0"),
          device_models: [{ model: "X", standalone_battery: 1, alarm_sos: 1, alarm_erschuetterung: 0, alarm_volt: 0, alarm_batteriestand: 0, alarm_geschwindigkeit: 0, alarm_stromunterbrechung: 0, alarm_zuendalarm: 0, alarm_drop: 0 }],
          alarmsos: i % 2,
          alarmbewegung: 0,
          alarm_volt: 0,
          alarmakkuwarnung: 0,
          alarmgeschwindigkeit: 0,
          alarmstromunterbrechung: 0,
          alarmzuendalarm: 0,
          alarm_fall_enabled: 0,
        })),
      });

      const result = await tools["paj-list-devices"].handler({});
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toHaveLength(50);
      expect(parsed[1].alarms.sos.enabled).toBe(true);
      expect(parsed[0].alarms.sos.enabled).toBe(false);
    });

    it("propagates API errors", async () => {
      mockClient.getDevices.mockRejectedValue(new Error("Connection timeout"));
      await expect(tools["paj-list-devices"].handler({})).rejects.toThrow("Connection timeout");
    });
  });

  describe("paj-get-car-devices", () => {
    it("returns formatted car device list", async () => {
      mockClient.getCarDevices.mockResolvedValue({
        success: [
          {
            id: 1,
            car_id: 10,
            car_name: "Furgone Geosolaris",
            model_id: 5,
            model_name: "Fiat Ducato",
            license_plate: "AB123CD",
            iddevice: 42,
            mileage: 150000,
            active: 1,
          },
        ],
        number_of_records: 1,
      });

      const result = await tools["paj-get-car-devices"].handler({});
      const parsed = JSON.parse(result.content[0].text);

      expect(parsed[0].car_name).toBe("Furgone Geosolaris");
      expect(parsed[0].license_plate).toBe("AB123CD");
      expect(parsed[0].active).toBe(true);
      expect(parsed[0].mileage).toBe(150000);
    });

    it("handles empty car list", async () => {
      mockClient.getCarDevices.mockResolvedValue({ success: [], number_of_records: 0 });

      const result = await tools["paj-get-car-devices"].handler({});
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toEqual([]);
    });
  });
});

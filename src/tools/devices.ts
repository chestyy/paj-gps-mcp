import { PajGpsClient } from "../api/client.js";

export function getDeviceTools(client: PajGpsClient) {
  return {
    "paj-list-devices": {
      description: "List all PAJ GPS tracker devices on your account with their capabilities and alarm settings",
      inputSchema: {
        type: "object" as const,
        properties: {},
      },
      handler: async () => {
        const response = await client.getDevices();
        const devices = response.success.map((d) => ({
          id: d.id,
          name: d.name,
          imei: d.imei,
          model: d.device_models?.[0]?.model ?? "unknown",
          alarms: {
            sos: { available: d.device_models?.[0]?.alarm_sos === 1, enabled: d.alarmsos === 1 },
            shock: { available: d.device_models?.[0]?.alarm_erschuetterung === 1, enabled: d.alarmbewegung === 1 },
            battery: { available: d.device_models?.[0]?.alarm_batteriestand === 1, enabled: d.alarmakkuwarnung === 1 },
            speed: { available: d.device_models?.[0]?.alarm_geschwindigkeit === 1, enabled: d.alarmgeschwindigkeit === 1 },
            voltage: { available: d.device_models?.[0]?.alarm_volt === 1, enabled: d.alarm_volt === 1 },
            power_cutoff: { available: d.device_models?.[0]?.alarm_stromunterbrechung === 1, enabled: d.alarmstromunterbrechung === 1 },
            ignition: { available: d.device_models?.[0]?.alarm_zuendalarm === 1, enabled: d.alarmzuendalarm === 1 },
            drop: { available: d.device_models?.[0]?.alarm_drop === 1, enabled: d.alarm_fall_enabled === 1 },
          },
        }));
        return { content: [{ type: "text", text: JSON.stringify(devices, null, 2) }] };
      },
    },

    "paj-get-car-devices": {
      description: "List all vehicle-device associations (car name, license plate, mileage, linked device)",
      inputSchema: {
        type: "object" as const,
        properties: {},
      },
      handler: async () => {
        const response = await client.getCarDevices();
        const cars = response.success.map((c) => ({
          id: c.id,
          car_name: c.car_name,
          license_plate: c.license_plate,
          model_name: c.model_name,
          device_id: c.iddevice,
          mileage: c.mileage,
          active: c.active === 1,
        }));
        return { content: [{ type: "text", text: JSON.stringify(cars, null, 2) }] };
      },
    },
  };
}

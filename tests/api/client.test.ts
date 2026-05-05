import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { PajGpsClient, PajApiError } from "../../src/api/client.js";

// Mock global fetch
const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

describe("PajGpsClient", () => {
  let client: PajGpsClient;

  beforeEach(() => {
    vi.clearAllMocks();
    client = new PajGpsClient("test@example.com", "password123");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("constructor", () => {
    it("throws if email is empty", () => {
      expect(() => new PajGpsClient("", "pass")).toThrow("credentials required");
    });

    it("throws if password is empty", () => {
      expect(() => new PajGpsClient("email@test.com", "")).toThrow("credentials required");
    });

    it("throws if both are empty", () => {
      expect(() => new PajGpsClient("", "")).toThrow("credentials required");
    });

    it("accepts valid credentials without throwing", () => {
      expect(() => new PajGpsClient("a@b.c", "x")).not.toThrow();
    });
  });

  describe("authenticate", () => {
    it("sends correct login request", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: { token: "tok123", refresh_token: "ref", userID: 1, routeIcon: "" } }),
      });

      await client.authenticate();

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, opts] = mockFetch.mock.calls[0];
      expect(url).toContain("/api/v1/login");
      expect(url).toContain("email=test%40example.com");
      expect(url).toContain("password=password123");
      expect(opts.method).toBe("POST");
    });

    it("throws PajApiError on 401", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: async () => "Unauthorized",
      });

      const promise = client.authenticate();
      await expect(promise).rejects.toThrow(PajApiError);

      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: async () => "Unauthorized",
      });
      await expect(client.authenticate()).rejects.toThrow(/401/);
    });

    it("throws PajApiError on 500", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => "Internal Server Error",
      });

      await expect(client.authenticate()).rejects.toThrow(PajApiError);
    });

    it("throws if response has no token", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: {} }),
      });

      await expect(client.authenticate()).rejects.toThrow("missing token");
    });

    it("throws if response is malformed JSON structure", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ garbage: true }),
      });

      await expect(client.authenticate()).rejects.toThrow();
    });

    it("throws on network error", async () => {
      mockFetch.mockRejectedValueOnce(new Error("ECONNREFUSED"));

      await expect(client.authenticate()).rejects.toThrow("ECONNREFUSED");
    });

    it("does not re-authenticate if token is still valid", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: { token: "tok1", refresh_token: "r", userID: 1, routeIcon: "" } }),
      });

      await client.authenticate();
      await client.authenticate(); // should be a no-op

      expect(mockFetch).toHaveBeenCalledTimes(1);
    });
  });

  describe("getDevices", () => {
    function setupAuth() {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: { token: "tok", refresh_token: "r", userID: 1, routeIcon: "" } }),
      });
    }

    it("fetches devices with auth header", async () => {
      setupAuth();
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: [{ id: 1, name: "Tracker1", imei: "123", device_models: [] }] }),
      });

      const result = await client.getDevices();

      expect(result.success).toHaveLength(1);
      expect(result.success[0].name).toBe("Tracker1");
      // Check auth header on second call
      const [, opts] = mockFetch.mock.calls[1];
      expect(opts.headers.Authorization).toBe("Bearer tok");
    });

    it("retries on 401 (token expired mid-request)", async () => {
      setupAuth();
      // First device request returns 401
      mockFetch.mockResolvedValueOnce({ ok: false, status: 401, text: async () => "expired" });
      // Re-auth
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: { token: "tok2", refresh_token: "r", userID: 1, routeIcon: "" } }),
      });
      // Retry succeeds
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: [{ id: 2, name: "Retry", imei: "456", device_models: [] }] }),
      });

      const result = await client.getDevices();
      expect(result.success[0].name).toBe("Retry");
      expect(mockFetch).toHaveBeenCalledTimes(4); // auth + 401 + re-auth + retry
    });

    it("throws if retry after re-auth also fails", async () => {
      setupAuth();
      mockFetch.mockResolvedValueOnce({ ok: false, status: 401, text: async () => "expired" });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: { token: "tok2", refresh_token: "r", userID: 1, routeIcon: "" } }),
      });
      mockFetch.mockResolvedValueOnce({ ok: false, status: 403, text: async () => "Forbidden" });

      await expect(client.getDevices()).rejects.toThrow("403");
    });

    it("throws on non-401 error without retry", async () => {
      setupAuth();
      mockFetch.mockResolvedValueOnce({ ok: false, status: 404, text: async () => "Not found" });

      await expect(client.getDevices()).rejects.toThrow(PajApiError);
      // Should not have attempted re-auth (only 3 calls: auth + failed request)
      // Actually wait - first call is auth, second is 404 which throws directly
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });
  });

  describe("getPositions", () => {
    function setupAuth() {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: { token: "tok", refresh_token: "r", userID: 1, routeIcon: "" } }),
      });
    }

    it("sends correct payload with device IDs", async () => {
      setupAuth();
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: [{ iddevice: 1, lat: 45.0, lng: 8.5, direction: 90, speed: 50, battery: 80 }] }),
      });

      await client.getPositions([1, 2, 3]);

      const [url, opts] = mockFetch.mock.calls[1];
      expect(url).toContain("/trackerdata/getalllastpositions");
      expect(opts.method).toBe("POST");
      const body = JSON.parse(opts.body);
      expect(body.deviceIDs).toEqual([1, 2, 3]);
      expect(body.fromLastPoint).toBe(false);
    });

    it("handles empty device list", async () => {
      setupAuth();
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: [] }),
      });

      const result = await client.getPositions([]);
      expect(result.success).toEqual([]);
    });
  });

  describe("getAlerts", () => {
    function setupAuth() {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: { token: "tok", refresh_token: "r", userID: 1, routeIcon: "" } }),
      });
    }

    it("fetches unread alerts by default", async () => {
      setupAuth();
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: [{ id: 1, iddevice: 10, meldungtyp: 4, created_at: "2026-05-01" }] }),
      });

      const result = await client.getAlerts();
      const [url] = mockFetch.mock.calls[1];
      expect(url).toContain("isRead=0");
      expect(result.success).toHaveLength(1);
    });

    it("fetches all alerts when include_read is true", async () => {
      setupAuth();
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: [] }),
      });

      await client.getAlerts(false);
      const [url] = mockFetch.mock.calls[1];
      expect(url).not.toContain("isRead");
    });
  });

  describe("token expiry logic", () => {
    it("re-authenticates after token TTL expires", async () => {
      // First auth
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: { token: "tok1", refresh_token: "r", userID: 1, routeIcon: "" } }),
      });

      await client.authenticate();

      // Simulate time passing beyond TTL
      vi.spyOn(Date, "now").mockReturnValue(Date.now() + 56 * 60 * 1000);

      // Second auth should happen
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: { token: "tok2", refresh_token: "r", userID: 1, routeIcon: "" } }),
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: [] }),
      });

      await client.getDevices();
      expect(mockFetch).toHaveBeenCalledTimes(3); // initial auth + re-auth + devices
    });
  });

  describe("special characters in credentials", () => {
    it("URL-encodes email with + sign", async () => {
      const c = new PajGpsClient("user+tag@test.com", "p@ss&word=1");
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: { token: "t", refresh_token: "r", userID: 1, routeIcon: "" } }),
      });

      await c.authenticate();
      const [url] = mockFetch.mock.calls[0];
      expect(url).toContain("user%2Btag%40test.com");
      expect(url).toContain("p%40ss%26word%3D1");
    });
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

/** updateRatesFromFeed() with the database, settings and network replaced (FR-14.3). */
const h = vi.hoisted(() => ({
  active: [] as { currency: string; rate: string }[],
  held: [] as { id: string; currency: string; rate: string }[],
  manual: [] as string[],
  create: vi.fn(),
  updateMany: vi.fn(),
  writeSetting: vi.fn(),
  notifyAdmins: vi.fn(),
}));

vi.mock("@/server/db", async () => {
  const { Prisma } = await import("@/generated/prisma/client");
  const row = (r: { currency: string; rate: string }) => ({
    ...r,
    rateToLkr: new Prisma.Decimal(r.rate),
    effectiveFrom: new Date(),
  });
  const exchangeRate = { create: h.create, updateMany: h.updateMany };
  return {
    dbAs: () => ({ exchangeRate }),
    prisma: {
      exchangeRate: {
        findMany: async (q: { where: { status: string } }) =>
          (q.where.status === "held" ? h.held : h.active).map(row),
        count: async (q: { where: { currency: string } }) =>
          h.held.filter((r) => r.currency === q.where.currency).length,
      },
    },
  };
});
vi.mock("@/server/services/settings", () => ({
  getManualRateCurrencies: async () => h.manual,
  getRateSync: async () => ({ lastSuccessAt: "2026-12-30T02:00:00.000Z", lastError: null }),
  writeSetting: h.writeSetting,
}));
vi.mock("@/server/services/notifications", () => ({ notifyAdmins: h.notifyAdmins }));

import { runDailyRateUpdate } from "@/server/services/exchange-rates";

const answer = (status = 200) =>
  vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          result: "success",
          base_code: "USD",
          time_last_update_unix: Math.floor(Date.now() / 1000),
          rates: {
            USD: 1,
            LKR: 300,
            SAR: 3.75,
            AED: 3.75,
            QAR: 3.75,
            OMR: 0.4,
            KWD: 0.3,
            BHD: 0.4,
          },
        }),
        { status },
      ),
  );
const created = () =>
  h.create.mock.calls.map(([a]) => [
    a.data.currency,
    a.data.rateToLkr,
    a.data.source,
    a.data.status,
  ]);

beforeEach(() => {
  vi.clearAllMocks();
  h.active = [];
  h.held = [];
  h.manual = ["AED", "QAR", "OMR", "KWD", "BHD"];
  vi.stubGlobal("fetch", answer());
});

describe("updating rates (FR-14.3)", () => {
  it("saves small moves, leaves equal rates, and never touches manual currencies", async () => {
    h.active = [
      { currency: "SAR", rate: "79" },
      { currency: "USD", rate: "300" },
      { currency: "AED", rate: "1" },
    ];
    expect(await runDailyRateUpdate()).toEqual({
      ok: true,
      updated: ["SAR"],
      unchanged: ["USD"],
      held: [],
    });
    expect(created()).toEqual([["SAR", "80.000000", "automatic", "active"]]);
    expect(h.notifyAdmins).not.toHaveBeenCalled();
  });

  it("holds a big move and notifies admins once", async () => {
    h.manual.push("USD");
    h.active = [{ currency: "SAR", rate: "70" }];
    expect(await runDailyRateUpdate()).toMatchObject({ updated: [], held: ["SAR"] });
    expect(created()).toEqual([["SAR", "80.000000", "automatic", "held"]]);
    expect(h.notifyAdmins).toHaveBeenCalledTimes(1);

    h.held = [{ id: "1", currency: "SAR", rate: "80" }];
    await runDailyRateUpdate();
    expect(h.create).toHaveBeenCalledTimes(1);
    expect(h.notifyAdmins).toHaveBeenCalledTimes(1);
  });

  it("drops a held rate once the move is small again", async () => {
    h.manual.push("USD");
    h.active = [{ currency: "SAR", rate: "80" }];
    h.held = [{ id: "1", currency: "SAR", rate: "90" }];
    await runDailyRateUpdate();
    expect(h.updateMany).toHaveBeenCalledTimes(1);
    expect(h.create).not.toHaveBeenCalled();
  });

  it("changes no rate and tells admins when the service fails", async () => {
    for (const bad of [answer(500), answer(429), vi.fn().mockRejectedValue(new Error("offline"))]) {
      vi.stubGlobal("fetch", bad);
      expect((await runDailyRateUpdate()).ok).toBe(false);
    }
    expect(h.create).not.toHaveBeenCalled();
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.notifyAdmins).toHaveBeenCalledTimes(3);
    expect(h.writeSetting.mock.calls[0]![2]).toMatchObject({
      lastSuccessAt: "2026-12-30T02:00:00.000Z",
    });
  });

  it("does not call the service when every currency is manual", async () => {
    h.manual.push("USD", "SAR");
    expect((await runDailyRateUpdate()).ok).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });
});

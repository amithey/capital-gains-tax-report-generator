import { describe, expect, it } from "vitest";
import { identify, extract, readBatch, type Source } from "./document-batch";

function sample(...lines: string[]): Source {
  const items = lines.map((str, i) => ({ str, x: 50, y: i * 20, page: 1 }));
  return { name: "unrelated.pdf", sourceId: "id", scanned: false, items, kind: identify(items) };
}

describe("mixed document batches", () => {
  it.each([
    ["salary", "טופס 106", "משכורת 158/172 120000", "תרומות 037/237 500"],
    ["insurance", "אישור המוסד לביטוח לאומי", "דמי אבטלה"],
    ["pension", "קרן פנסיה", "קצבה חייבת 2500"],
    ["employeeDeposit", "קרן פנסיה", "תגמולי עובד 600"],
    ["businessDeposit", "קרן פנסיה", "הפקדות במעמד עצמאי 600"],
    ["donation", "קבלה על תרומה", "סכום התרומה 400"],
    ["bank", "867", "25%", "35%"],
  ] as const)("recognizes %s by content", (kind, ...lines) => {
    expect(sample(...lines).kind).toBe(kind);
  });
  it("does not guess an unknown or mixed certificate", () => {
    expect(sample("106", "12345").kind).toBeNull();
    expect(sample("תגמולי עובד 100", "עמית עצמאי 150").kind).toBeNull();
  });
  it("extracts benefits while retaining year checks", () => {
    const source = sample("אישור ביטוח לאומי", "שנת המס 2025", "הכנסה חייבת 8000", "ניכוי מס הכנסה 100");
    expect(extract(source, "insurance", 2025)).toMatchObject({ extra: { amount: "8000", withheld: "100" } });
    expect(() => extract(source, "insurance", 2024)).toThrow();
  });
  it("keeps valid neighbours in order when a file fails", async () => {
    const files = ["one", "bad", "three"].map(name => new File([], name));
    const batch = await readBatch(files, new AbortController().signal, () => {}, async file => {
      if (file.name === "bad") throw Error("untrusted details");
      return { ...sample("קבלה על תרומה"), name: file.name };
    });
    expect(batch.map(item => item.name)).toEqual(["one", "bad", "three"]);
    expect(batch.map(item => "error" in item)).toEqual([false, true, false]);
    expect(JSON.stringify(batch)).not.toContain("untrusted details");
  });
  it("imports Flex XML and verifies the case year", async () => {
    const xml = '<FlexQueryResponse><FlexStatements><FlexStatement><Trades><Trade symbol="ABC" currency="USD" tradeDate="20250102" buySell="BUY" quantity="10" tradePrice="100" proceeds="-1000" ibCommission="0" assetCategory="STK"/></Trades></FlexStatement></FlexStatements></FlexQueryResponse>';
    const [entry] = await readBatch([new File([xml], "sample.xml")], new AbortController().signal, () => {});
    if (!entry || !("source" in entry)) throw Error("missing investment");
    expect(extract(entry.source, "flex", 2025).type).toBe("investment");
    expect(() => extract(entry.source, "flex", 2024)).toThrow();
  });
  it("stops an aborted batch before reading", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(readBatch([new File([], "test")], controller.signal, () => {})).rejects.toThrow();
  });
});

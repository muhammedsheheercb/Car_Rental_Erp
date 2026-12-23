import { getTranslations } from "next-intl/server";
import { translateFieldLabel, translateStatus } from "@/lib/i18n-helpers";
import { PrintButton } from "./print-button";

export type PrintableDocument = {
  title: string;
  number: string;
  status: string;
  branch: string;
  location: string;
  issuedAt: string;
  fields: [string, string][];
  charges: { id: string; label: string; amount: string }[];
  totals: [string, string][];
  remarks: string;
  terms?: string;
  preparedBy: string;
  printedBy: string;
  printedAt: string;
  returned: boolean;
  signatures: { label: string; name: string; src: string | null }[];
  transfers?: { id: string; at: string; from: string; to: string; km: string }[];
};

const ARABIC_SUBTITLES: Record<string, string> = {
  Receipt: "سند قبض رسمي",
  "Invoice / Bill": "فاتورة رسمية",
  "Rental Agreement": "عقد إيجار مركبة",
  "Vehicle Return Document": "سند استلام وإرجاع مركبة",
  "Legal Fine": "إشعار مخالفة قانونية",
};

const CUSTOMER_FIELD_KEYS = new Set([
  "Customer Name",
  "Customer",
  "Mobile",
  "Address",
  "Civil Number",
  "Licence Number",
]);

export async function PrintDocument({ document: d }: { document: PrintableDocument }) {
  const [tDoc, tCommon, tStatus, tFields] = await Promise.all([
    getTranslations("documents"),
    getTranslations("common"),
    getTranslations("status"),
    getTranslations("fieldLabels"),
  ]);

  const docTitle = translateFieldLabel(tFields, d.title);
  const arabicSub = ARABIC_SUBTITLES[d.title] ?? "مستند رسمي";
  const isReceipt = d.title === "Receipt";
  const isInvoice = d.title === "Invoice / Bill";

  const fieldMap = new Map(d.fields);
  const customerName = fieldMap.get("Customer Name") ?? fieldMap.get("Customer") ?? "";
  const customerMobile = fieldMap.get("Mobile") ?? "";
  const bookingNumber = fieldMap.get("Booking Number") ?? "";
  const regNumber = fieldMap.get("Registration Number") ?? "";
  const paymentMode = fieldMap.get("Payment Mode") ?? "";

  const mobileLabel = translateFieldLabel(tFields, "Mobile");
  const primaryTotal = d.totals[0];
  const finalTotal = d.totals[d.totals.length - 1];
  const heroTotal = isReceipt ? primaryTotal : (finalTotal ?? primaryTotal);

  const customerFields = d.fields.filter(([k]) => CUSTOMER_FIELD_KEYS.has(k));
  const detailFields = d.fields.filter(([k]) => !CUSTOMER_FIELD_KEYS.has(k));

  const useSplitPartyGrid = customerFields.length > 0 && detailFields.length > 0;
  const termLines = (d.terms ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((text, pos) => ({ key: `term-${pos + 1}-${text.slice(0, 20)}`, text }));

  return (
    <div className="document-view">
      <div className="document-controls print:hidden">
        <PrintButton />
        <p>{tDoc("metaSummary", { count: d.returned ? 3 : 2 })}</p>
      </div>
      <article className="print-document" aria-label={docTitle}>
        {/* Top Navy + Omani Gold Accent Bar */}
        <div className="document-top-ribbon" aria-hidden="true">
          <span className="document-top-ribbon-navy" />
          <span className="document-top-ribbon-gold" />
        </div>

        {/* Standard Oman Rent-a-Car Letterhead */}
        <header className="document-heading">
          <div className="document-brand-block">
            <div className="document-crest" aria-hidden="true">
              MC
            </div>
            <div>
              <div className="document-brand">
                MUSCAT <span>CARS</span>
              </div>
              <p className="document-brand-ar" dir="rtl">
                مسقط لتأجير السيارات · سلطنة عُمان
              </p>
              <p className="document-branch-meta">
                <strong>{d.branch}</strong> · {d.location}
              </p>
            </div>
          </div>

          <div className="document-heading-right">
            <span className="document-type-tag">{arabicSub}</span>
            <h1>{docTitle}</h1>
            <p className="document-number">No. {d.number}</p>
            <p className="document-meta-line">
              <span className="document-status-pill">{translateStatus(tStatus, d.status)}</span>
              <span>{d.issuedAt}</span>
            </p>
          </div>
        </header>

        <div className="document-body">
          {/* Receipt Payment Highlight Banner */}
          {isReceipt && (heroTotal || customerName) && (
            <section className="document-voucher-strip" aria-label={docTitle}>
              <div className="document-voucher-party">
                <p className="document-voucher-eyebrow">RECEIVED WITH THANKS FROM / استلمنا من</p>
                <p className="document-voucher-name">{customerName || "—"}</p>
                <p className="document-voucher-sub">
                  {[
                    customerMobile ? `${mobileLabel}: ${customerMobile}` : "",
                    bookingNumber ? `#${bookingNumber}` : "",
                    regNumber ? `${tCommon("registration")}: ${regNumber}` : "",
                  ]
                    .filter(Boolean)
                    .join("  ·  ")}
                </p>
              </div>
              {heroTotal && (
                <div className="document-voucher-amount">
                  <span className="document-voucher-amount-label">
                    {translateFieldLabel(tFields, heroTotal[0])}
                  </span>
                  <span className="document-voucher-amount-value">OMR {heroTotal[1]}</span>
                  {paymentMode && (
                    <span className="document-voucher-mode">
                      {translateStatus(tStatus, paymentMode)}
                    </span>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Unified 2-Column Aligned Customer & Rental/Vehicle Details */}
          {useSplitPartyGrid ? (
            <section className="invoice-party-grid" aria-label={tDoc("detailsHeading")}>
              <div className="invoice-party-box">
                <p className="invoice-box-title">
                  {isInvoice ? "BILL TO / الفاتورة إلى" : "CUSTOMER DETAILS / بيانات العميل"}
                </p>
                <dl className="invoice-kv-list">
                  {customerFields.map(([k, v]) => (
                    <div key={k}>
                      <dt>{translateFieldLabel(tFields, k)}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="invoice-party-box">
                <p className="invoice-box-title">RENTAL & VEHICLE / تفاصيل الإيجار والمركبة</p>
                <dl className="invoice-kv-list">
                  {detailFields.map(([k, v]) => (
                    <div key={k}>
                      <dt>{translateFieldLabel(tFields, k)}</dt>
                      <dd>
                        {k === "Payment Mode" || k === "Rental Type"
                          ? translateStatus(tStatus, v)
                          : v}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>
          ) : (
            <section>
              <h2>{tDoc("detailsHeading")}</h2>
              <dl className="document-fields">
                {d.fields.map(([k, v]) => (
                  <div key={k}>
                    <dt>{translateFieldLabel(tFields, k)}</dt>
                    <dd>
                      {k === "Payment Mode" || k === "Rental Type"
                        ? translateStatus(tStatus, v)
                        : v}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {/* Itemized Financial Table */}
          {!!d.charges.length && (
            <section>
              <h2>{tDoc("financialHeading")}</h2>
              <div className="overflow-x-auto print:overflow-visible">
                <table className="document-table">
                  <thead>
                    <tr>
                      <th className="document-col-idx">#</th>
                      <th>{tDoc("descriptionCol")}</th>
                      <th className="document-money">{tDoc("amountCol")} (OMR)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.charges.map((c, index) => (
                      <tr key={c.id}>
                        <td className="document-col-idx">{index + 1}</td>
                        <td>{translateFieldLabel(tFields, c.label)}</td>
                        <td className="document-money">{c.amount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Remarks / Stamp + Aligned Totals */}
          {!!d.totals.length && (
            <section className="document-summary-split">
              <div className="document-summary-notes">
                {d.remarks ? (
                  <>
                    <p className="invoice-box-title">{tDoc("remarksHeading")}</p>
                    <p className="document-remarks">{d.remarks}</p>
                  </>
                ) : (
                  <div className="document-stamp-box">
                    <span>OFFICIAL STAMP</span>
                    <span dir="rtl">الختم الرسمي</span>
                  </div>
                )}
              </div>
              <dl className="document-totals">
                {d.totals.map(([k, v], idx) => (
                  <div
                    key={k}
                    className={idx === d.totals.length - 1 ? "document-total-final" : undefined}
                  >
                    <dt>{translateFieldLabel(tFields, k)}</dt>
                    <dd>OMR {v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {/* Vehicle Transfers (if any) */}
          {!!d.transfers?.length && (
            <section>
              <h2>{tDoc("transferHeading")}</h2>
              <div className="overflow-x-auto print:overflow-visible">
                <table className="document-table">
                  <thead>
                    <tr>
                      <th>{tDoc("dateTimeCol")}</th>
                      <th>{tDoc("prevRegCol")}</th>
                      <th>{tDoc("newRegCol")}</th>
                      <th>{tCommon("km")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.transfers.map((t) => (
                      <tr key={t.id}>
                        <td>{t.at}</td>
                        <td>{t.from}</td>
                        <td>{t.to}</td>
                        <td>{t.km}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Terms & Conditions (Editable from Settings) */}
          {termLines.length > 0 && (
            <section className="document-terms" aria-label={tDoc("termsHeading")}>
              <p className="document-terms-title">
                {tDoc("termsHeading")} <span dir="rtl">/ الشروط والأحكام</span>
              </p>
              <div className="document-terms-list">
                {termLines.map((item) => (
                  <p key={item.key}>{item.text}</p>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Signatures Row */}
        <section
          className={`document-signatures ${d.returned ? "document-signatures-three" : ""}`}
          aria-label={tDoc("nameSignature")}
        >
          {d.signatures.map((s) => (
            <div className="document-signature" key={s.label}>
              <div className="document-signature-space">
                {s.src && (
                  <>
                    {/* biome-ignore lint/performance/noImgElement: private signature is embedded after document permission checks. */}
                    <img src={s.src} alt={s.name || tDoc("nameSignature")} />
                  </>
                )}
              </div>
              <p className="document-signature-label">{translateFieldLabel(tFields, s.label)}</p>
              <p className="document-signature-name">{s.name || tDoc("nameSignature")}</p>
            </div>
          ))}
        </section>
      </article>
    </div>
  );
}

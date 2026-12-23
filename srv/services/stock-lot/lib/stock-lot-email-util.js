const { executeHttpRequest } = require("@sap-cloud-sdk/http-client");
const STRING = require("../../../utils/constants/stocklot-strings");

const MAIL_DESTINATION = "PSPD_BTP_Mail";
const MAIL_SENDER_ENV = "PSPD_BTP_MAIL_SENDER";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

class StockLotEmailUtil {
  static async sendBidApprovedEmail({
    to,
    dealerName,
    lotNumber,
    referenceNo,
    bidPrice,
    approvedAt,
  }) {
    if (!to) {
      throw new Error(STRING.ERRORS.BID_APPROVAL_EMAIL_RECIPIENT_REQUIRED);
    }

    const sender = "mandapati.nageswararao@itc.in"
    if (!sender) {
      throw new Error(
        STRING.ERRORS.BID_APPROVAL_EMAIL_SENDER_REQUIRED,
      );
    }

    const price = Number(bidPrice);
    if (!Number.isFinite(price)) {
      throw new Error(STRING.ERRORS.BID_APPROVAL_EMAIL_QUOTE_INVALID);
    }

    const approvalDate = new Date(approvedAt);
    if (Number.isNaN(approvalDate.getTime())) {
      throw new Error(
        STRING.ERRORS.BID_APPROVAL_EMAIL_TIME_INVALID,
      );
    }

    const formattedPrice = new Intl.NumberFormat("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(price);
    const formattedDate = new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }).format(approvalDate);

    const safeDealerName = escapeHtml(dealerName);
    const safeLotNumber = escapeHtml(lotNumber);
    const safeReferenceNo = escapeHtml(referenceNo);
    const safeDate = escapeHtml(formattedDate);

    const html = `
      <div style="font-family:Arial,sans-serif;color:#17212f;max-width:560px;margin:0 auto;border-top:4px solid #dcecff;padding:24px 20px;">
        <p>Hi ${safeDealerName},</p>
        <p>We are pleased to inform you that your bid for the stock lot has been approved.</p>
        <div style="border:1px solid #d7dce2;border-radius:10px;padding:24px 20px;margin-top:24px;box-shadow:0 2px 6px rgba(0,0,0,.12);">
          <h2 style="font-size:20px;text-align:center;margin:0 0 14px;">Bid Approved Successfully</h2>
          <p style="font-size:14px;line-height:1.5;text-align:center;margin:0 0 22px;">Your selected bid has been approved.</p>
          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            <thead>
              <tr><th colspan="2" style="text-align:left;padding:10px 8px;border-bottom:1px solid #d7dce2;">Transaction Details</th></tr>
            </thead>
            <tbody>
              <tr>
                <td style="padding:9px 8px;border-bottom:1px solid #d7dce2;">Lot / Reference Number</td>
                <td style="padding:9px 8px;border-bottom:1px solid #d7dce2;">${safeLotNumber} / ${safeReferenceNo}</td>
              </tr>
              <tr>
                <td style="padding:9px 8px;border-bottom:1px solid #d7dce2;">Selected Dealer</td>
                <td style="padding:9px 8px;border-bottom:1px solid #d7dce2;">${safeDealerName}</td>
              </tr>
              <tr>
                <td style="padding:9px 8px;border-bottom:1px solid #d7dce2;">Approved Quote</td>
                <td style="padding:9px 8px;border-bottom:1px solid #d7dce2;font-weight:bold;">&#8377; ${formattedPrice}</td>
              </tr>
              <tr>
                <td style="padding:9px 8px;">Approval Date &amp; Time</td>
                <td style="padding:9px 8px;font-weight:bold;">${safeDate}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>`;

    await executeHttpRequest(
      { destinationName: MAIL_DESTINATION },
      {
        method: "POST",
        url: `/users/${encodeURIComponent(sender)}/sendMail`,
        data: {
          message: {
            subject: `Stock lot bid approved - ${referenceNo}`,
            body: {
              contentType: "HTML",
              content: html,
            },
            toRecipients: [
              {
                emailAddress: { address: to },
              },
            ],
          },
          saveToSentItems: true,
        },
      },
    );
  }
}

module.exports = StockLotEmailUtil;

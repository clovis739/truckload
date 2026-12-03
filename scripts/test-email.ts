import { emailConfigured, emailConfigurationIssues, sendEmail } from "../src/lib/email-client";

async function main() {
  const configured = {
    RESEND_API_KEY: Boolean(process.env.RESEND_API_KEY?.trim()),
    EMAIL_FROM: Boolean(process.env.EMAIL_FROM?.trim()),
    EMAIL_TO: Boolean(process.env.EMAIL_TO?.trim()),
    APP_URL: Boolean(process.env.APP_URL?.trim()),
  };
  console.log("Email configuration:", configured);
  const issues = emailConfigurationIssues();
  if (issues.length) throw new Error(issues.join("\n"));
  if (process.argv.includes("--provider")) {
    // Read-only provider check. Never print API keys, inbox addresses or raw provider responses.
    const response = await fetch("https://api.resend.com/domains?limit=100", {
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY?.trim()}` },
      signal: AbortSignal.timeout(15000),
    });
    const result = await response.json().catch(() => ({})) as { data?: { name: string; status: string }[]; name?: string };
    if (response.status === 401 || response.status === 403) {
      console.log(`Provider domain lookup was denied (${response.status}). A sending-only key may deny this endpoint; run --send to verify sending permission separately.`);
    } else if (!response.ok) {
      throw new Error(`Email provider configuration check failed (${response.status}). Check the Resend key and account.`);
    } else {
      const senderDomain = process.env.EMAIL_FROM?.match(/@([^<>\s]+)>?$/)?.[1]?.toLowerCase();
      const sender = result.data?.find(domain => domain.name.toLowerCase() === senderDomain);
      console.log("Provider configuration:", { apiKeyAccepted: true, senderDomainVerified: sender?.status === "verified", senderDomainFound: Boolean(sender) });
      if (!sender || sender.status !== "verified") console.log("Sender domain is not verified in the first 100 provider domains. Check Resend before relying on live delivery.");
    }
  }
  if (!process.argv.includes("--send")) return;
  if (!emailConfigured()) throw new Error("Add RESEND_API_KEY and EMAIL_FROM to .env first");
  const to = process.env.EMAIL_TEST_TO || process.env.EMAIL_TO;
  if (!to) throw new Error("Set EMAIL_TEST_TO or EMAIL_TO for the test recipient");
  const brand = process.env.EMAIL_FROM?.split("<")[0].trim() || "Prime Source Liquidators";
  const id = await sendEmail({ to, subject: `${brand} email setup test`, text: `Your ${brand} site is connected to Resend. This is a test email.` });
  console.log(`Resend accepted the test email. Message ID: ${id}`);
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });

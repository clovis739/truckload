import { sendEmail, emailConfigurationIssues } from '../src/lib/email-client';
import { passwordResetEmailHtml, fillBrand, esc } from '../src/lib/email-layout';
import { welcomeEmail, orderShippedEmail } from '../src/lib/email-templates';
import { rebrandText } from '../src/lib/settings-schema';

// Controlled previews go only to the configured test/notification inbox. No accounts, tokens or orders are created.
async function main() {
  const issues = emailConfigurationIssues();
  if (issues.length) throw Error(issues.join('\n'));
  const to = process.env.EMAIL_TEST_TO || process.env.EMAIL_TO!;
  const name = process.env.EMAIL_FROM?.split('<')[0].trim() || 'Prime Source Liquidators';
  const note = 'TEST PREVIEW ONLY: No account, password-reset token, payment or shipment was created.';
  const previews = [
    welcomeEmail({ name: 'Email test', businessName: 'Test business' }),
    { subject: 'Password reset template', text: 'Preview of the password-reset email. The button opens the login page; this is not a real reset link.', html: passwordResetEmailHtml(`${process.env.APP_URL}/login?email-preview=reset`) },
    orderShippedEmail({ id: 'email-test-preview', number: 'TEST-PREVIEW', totalCents: 10000, deliveryMethod: 'FREIGHT', paymentMethod: 'ZELLE', paymentName: 'Zelle', trackingNo: 'TEST-TRACKING', carrier: 'Test carrier', shipName: 'Email test', shipAddress: 'Example delivery address', shipCity: 'Example city', shipRegion: 'OH', shipPostal: '00000', user: { name: 'Email test', email: to }, items: [{ title: 'Sample pallet — preview only', quantity: 1, priceCents: 10000 }] }),
  ];
  const run = Date.now();
  for (const [index, preview] of previews.entries()) {
    const message = {
      to,
      subject: `[TEST] ${rebrandText(preview.subject, name)}`,
      text: `${note}\n\n${rebrandText(preview.text, name)}`,
      html: rebrandText(fillBrand(preview.html, { name }), esc(name)).replace(/(<body[^>]*>)/i, `$1<p style="padding:16px;text-align:center;font-family:Arial,sans-serif">${note}</p>`),
      idempotencyKey: `template-test/${run}/${index}`,
    };
    if (!process.argv.includes('--send')) { console.log(`Preview ready: ${message.subject}`); continue; }
    const id = await sendEmail(message);
    console.log(`Provider accepted ${index + 1}/${previews.length}: ${message.subject}; ID ${id}`);
    if (index < previews.length - 1) await new Promise(resolve => setTimeout(resolve, 700));
  }
  console.log(process.argv.includes('--send') ? 'All three template previews were accepted. Confirm inbox receipt separately.' : 'No email sent. Use --send only for an authorized delivery test.');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });

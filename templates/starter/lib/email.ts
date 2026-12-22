/** Sends with Resend when RESEND_API_KEY is set. Without it, the email is printed in the terminal. */
export async function sendEmail(email: { to: string; subject: string; text: string }): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`\nEmail to ${email.to}\n${email.subject}\n\n${email.text}\n`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, ...email }),
  });
  if (!res.ok) throw new Error(`The email was not sent (${res.status}): ${await res.text()}`);
}

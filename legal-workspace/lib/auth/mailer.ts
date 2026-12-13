/**
 * Outgoing account email (LW-004). Plain text only. Development writes each
 * message to a private local mailbox and delivers nothing; tests capture
 * messages in memory. Real delivery is a hosting decision (LW-023): until a
 * transport is configured, production refuses to start sign-in (config.ts).
 */
import { randomBytes } from "node:crypto";
import { chmod, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export interface OutgoingEmail {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
}

export interface Mailer {
  send(email: OutgoingEmail): Promise<void>;
}

const HEADER_VALUE = /^[^\r\n]{1,320}$/;

/** Rejects header injection: no line breaks, bounded length. */
function assertSafeHeaders(email: OutgoingEmail): void {
  if (!HEADER_VALUE.test(email.to) || !HEADER_VALUE.test(email.subject)) {
    throw new Error("Refusing to send an email with an unsafe header value.");
  }
}

export class MemoryMailer implements Mailer {
  readonly sent: OutgoingEmail[] = [];

  async send(email: OutgoingEmail): Promise<void> {
    assertSafeHeaders(email);
    this.sent.push(email);
  }
}

/**
 * Development mailbox: one .eml file per message in a folder only the current
 * user can read. Messages contain one-time links, so the folder must stay
 * outside the repository (the default is the ignored ../.local/mailbox).
 */
export class DevMailboxMailer implements Mailer {
  constructor(private readonly directory: string) {}

  async send(email: OutgoingEmail): Promise<void> {
    assertSafeHeaders(email);
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    await chmod(this.directory, 0o700);
    const sentAt = new Date();
    const name = `${sentAt.toISOString().replace(/[:.]/g, "-")}-${randomBytes(4).toString("hex")}.eml`;
    const message = [
      "From: Legal Workspaces <no-reply@legal-workspaces.example.test>",
      `To: ${email.to}`,
      `Subject: ${email.subject}`,
      `Date: ${sentAt.toUTCString()}`,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=utf-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      email.text.replace(/\r?\n/g, "\r\n"),
      "",
    ].join("\r\n");
    await writeFile(path.join(this.directory, name), message, {
      mode: 0o600,
      flag: "wx",
    });
  }
}

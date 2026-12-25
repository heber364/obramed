/**
 * Port for sending email (issue 210). Today it is Resend in test mode; in tests
 * and in development without a key, an in-memory adapter. Switching provider
 * means writing another adapter for this port.
 */
export interface EmailSender {
  /** Resolves when the message was handed to the provider (or skipped on purpose). */
  send(message: EmailMessage): Promise<void>;
}

export interface EmailMessage {
  /**
   * What the email is for, such as 'confirmation'. It is the only thing about the
   * message that goes to the log: never the address, the name or a code.
   */
  type: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** The provider answered with an error or did not answer. */
export class EmailUnavailable extends Error {
  constructor(reason: string) {
    super(`email indisponível: ${reason}`);
    this.name = 'EmailUnavailable';
  }
}

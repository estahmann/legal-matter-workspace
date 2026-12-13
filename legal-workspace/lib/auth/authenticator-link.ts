/**
 * Presentation of the authenticator link Better Auth returns when two-step
 * setup starts: a QR code drawn as one SVG path (no image request, no
 * third-party service) and the secret grouped for typing by hand.
 */
import { encode } from "uqr";

export interface AuthenticatorLink {
  /** Modules per side; the SVG viewBox is 0 0 size size. */
  readonly qrSize: number;
  readonly qrPath: string;
  /** The base32 secret in groups of four, for apps that can't scan. */
  readonly manualKey: string;
}

export function presentAuthenticatorLink(totpUri: string): AuthenticatorLink {
  const url = new URL(totpUri);
  const secret = url.searchParams.get("secret");
  if (
    url.protocol !== "otpauth:" ||
    secret === null ||
    !/^[A-Z2-7]+=*$/.test(secret)
  ) {
    throw new Error(
      "Two-step setup returned an unexpected authenticator link.",
    );
  }
  const { data } = encode(totpUri, { ecc: "M", border: 0 });
  let path = "";
  data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) path += `M${x} ${y}h1v1h-1z`;
    });
  });
  return {
    qrSize: data.length,
    qrPath: path,
    manualKey: secret
      .replace(/=+$/, "")
      .replace(/(.{4})/g, "$1 ")
      .trim(),
  };
}

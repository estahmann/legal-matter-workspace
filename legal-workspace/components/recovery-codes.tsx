"use client";

/**
 * Recovery codes, shown once: as a list, as a downloaded text file, or
 * printed. They exist only in this page's memory; nothing is stored or sent.
 */
export function RecoveryCodeList({
  codes,
}: {
  readonly codes: readonly string[];
}) {
  const download = () => {
    const text = [
      "Legal Workspaces recovery codes",
      `Created ${new Date().toUTCString()}`,
      "Each code lets you sign in once if you can't use your authenticator app.",
      "",
      ...codes,
      "",
    ].join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "legal-workspace-recovery-codes.txt";
    link.click();
    URL.revokeObjectURL(url);
  };
  const button =
    "h-11 cursor-pointer rounded-full border border-line-strong bg-surface px-5 hover:bg-paper";
  return (
    <div className="flex flex-col gap-4">
      <ul
        aria-label="Recovery codes"
        className="grid grid-cols-2 gap-x-6 gap-y-2.5 rounded-lg bg-paper p-4 font-mono tracking-wide"
      >
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="no-print flex flex-wrap gap-3">
        <button type="button" onClick={download} className={button}>
          Download as a text file
        </button>
        <button type="button" onClick={() => window.print()} className={button}>
          Print
        </button>
      </div>
    </div>
  );
}

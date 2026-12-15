/**
 * Trigger a browser download from a Blob using a temporary object URL
 * and revoke the URL immediately after initiating the download.
 */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  const safeName = filename.replace(/[\\/:"*?<>|]+/g, "_").trim() || "report.pdf";
  const objectUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = safeName;
  anchor.style.display = "none";

  try {
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    if (anchor.parentNode) {
      anchor.parentNode.removeChild(anchor);
    }
    window.URL.revokeObjectURL(objectUrl);
  }
}

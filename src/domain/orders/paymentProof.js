import { normalizeImageSource } from "../../utils/fileUpload.js";

const STORED_PROOF_PATH = "/api/orders?action=proof&";

/** True for the photos the store keeps itself, whether still in this screen or already saved. */
export function isUploadedProof(value = "") {
  const source = String(value || "");
  return source.startsWith("data:image/") || source.includes(STORED_PROOF_PATH);
}

/** Address that shows a payment proof. The store's own photos are asked to the site being visited. */
export function getProofImageSource(value = "") {
  const source = String(value || "");
  const start = source.indexOf(STORED_PROOF_PATH);
  return start >= 0 ? source.slice(start) : normalizeImageSource(source);
}

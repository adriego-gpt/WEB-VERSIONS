import React, { useState } from "react";
import { Landmark } from "lucide-react";

/** The bank's logo, or a neutral bank icon while there is none or it cannot be loaded. */
export function BankLogo({ src = "", iconSize = 18 }) {
  const [failedSrc, setFailedSrc] = useState("");
  if (!src || failedSrc === src) return <Landmark size={iconSize} />;
  return <img src={src} alt="" onError={() => setFailedSrc(src)} />;
}

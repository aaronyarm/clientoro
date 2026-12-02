"use client";

import { useEffect } from "react";

/**
 * Inside an iframe, tells the page that embeds the form how tall it is, so
 * the embed snippet can size the frame. Sends only a height.
 */
export function EmbedResizer({ token }: { token: string }) {
  useEffect(() => {
    if (window.parent === window) return;
    const send = () =>
      window.parent.postMessage(
        { type: "clientoro:height", token, height: document.documentElement.scrollHeight },
        "*",
      );
    const observer = new ResizeObserver(send);
    observer.observe(document.body);
    send();
    return () => observer.disconnect();
  }, [token]);
  return null;
}

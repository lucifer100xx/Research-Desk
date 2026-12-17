"use client";

import * as React from "react";
import { Tabs } from "./tabs";

/** Tabs whose active value is mirrored to ?tab= without a navigation, so links and refreshes keep the tab. */
export function UrlTabs({ defaultValue, children, className }: { defaultValue: string; children: React.ReactNode; className?: string }) {
  const [value, setValue] = React.useState(defaultValue);
  return (
    <Tabs
      value={value}
      className={className}
      onValueChange={(v) => {
        setValue(v);
        const url = new URL(window.location.href);
        url.searchParams.set("tab", v);
        window.history.replaceState(window.history.state, "", url);
      }}
    >
      {children}
    </Tabs>
  );
}

"use client";

import dynamic from "next/dynamic";

const MeidasSecurity = dynamic(() => import("./MeidasSecurity"), {
  ssr: false,
  loading: () => null,
});

export default function TopBannerClient() {
  return <MeidasSecurity />;
}

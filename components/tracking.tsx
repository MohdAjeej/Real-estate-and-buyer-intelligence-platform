"use client";
import { useEffect, useState } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";
const ga = process.env.NEXT_PUBLIC_GA_ID;
const pixel = process.env.NEXT_PUBLIC_META_PIXEL;
export function Tracking() {
  const route = usePathname();
  const [choice, set] = useState<string | null>(null);
  useEffect(() => {
    set(localStorage.getItem("harbour-analytics") || "ask");
  }, []);
  if (
    !choice ||
    (!ga && !pixel) ||
    /^\/(login|unsubscribe|dashboard)/.test(route)
  )
    return null;
  const save = (v: string) => {
    localStorage.setItem("harbour-analytics", v);
    set(v);
    if (choice === "yes" && v === "no") location.reload();
  };
  return (
    <>
      {choice === "ask" ? (
        <div className="panel fixed bottom-6 left-4 z-50 max-w-sm">
          <b>Optional measurement</b>
          <p>
            Allow Google Analytics and Meta Pixel to record visits for audience
            measurement and advertising? You can change your choice in the
            footer.
          </p>
          <div className="tools">
            <button className="outline-btn" onClick={() => save("no")}>
              Decline
            </button>
            <button className="btn" onClick={() => save("yes")}>
              Allow
            </button>
          </div>
        </div>
      ) : (
        <button
          className="mx-6 my-3 underline"
          onClick={() => save(choice === "yes" ? "no" : "ask")}
        >
          {choice === "yes" ? "Disable analytics" : "Cookie preferences"}
        </button>
      )}
      {choice === "yes" && ga && /^G-[A-Z0-9]+$/.test(ga) && (
        <>
          <Script src={"https://www.googletagmanager.com/gtag/js?id=" + ga} />
          <Script id="ga">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${ga}',{page_location:location.origin+location.pathname,send_page_view:true});`}</Script>
        </>
      )}
      {choice === "yes" && pixel && /^\d+$/.test(pixel) && (
        <>
          <Script id="meta-init">{`window.fbq=window.fbq||function(){var f=window.fbq;f.callMethod?f.callMethod.apply(f,arguments):f.queue.push(arguments)};fbq.queue=[];fbq.loaded=true;fbq.version='2.0';fbq('init','${pixel}');fbq('track','PageView')`}</Script>
          <Script src="https://connect.facebook.net/en_US/fbevents.js" />
        </>
      )}
    </>
  );
}

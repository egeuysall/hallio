"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

export function QrCode({
  label = "Checkout QR code",
  value
}: {
  label?: string;
  value: string;
}) {
  const dataUrl = useQrDataUrl(value);

  if (!value) {
    return <div className="grid size-28 place-items-center rounded-sm border border-dashed bg-white text-[11px] uppercase text-black" data-testid="checkout-qr">issue pass</div>;
  }

  if (!dataUrl) {
    return <div className="grid size-28 place-items-center rounded-sm border border-dashed bg-white text-[11px] uppercase text-black" data-testid="checkout-qr">generating</div>;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={label} className="size-28 rounded-sm bg-white p-1 [image-rendering:pixelated]" data-testid="checkout-qr" src={dataUrl} title={value} />
  );
}

export function useQrDataUrl(value: string) {
  const [qrState, setQrState] = useState({ dataUrl: "", value: "" });

  useEffect(() => {
    let canceled = false;

    if (!value) {
      return;
    }

    QRCode.toDataURL(value, {
      color: {
        dark: "#050505",
        light: "#ffffff"
      },
      errorCorrectionLevel: "M",
      margin: 1,
      scale: 5,
      width: 176
    })
      .then((nextDataUrl) => {
        if (!canceled) {
          setQrState({ dataUrl: nextDataUrl, value });
        }
      })
      .catch(() => {
        if (!canceled) {
          setQrState({ dataUrl: "", value });
        }
      });

    return () => {
      canceled = true;
    };
  }, [value]);

  return qrState.value === value ? qrState.dataUrl : "";
}

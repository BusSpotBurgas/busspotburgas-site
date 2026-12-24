"use client";

import { useParams } from "next/navigation";
import { ViewTransition } from "react";
import { publicPhotoUrl, UUID_RE } from "@/lib/photo-shared";

/** Докато голямата снимка се зарежда: малката (вече изтеглена от списъка) прелита на мястото ѝ. */
export function PhotoWait() {
  const id = String(useParams().id ?? "");
  return (
    <div className="min-h-dvh">
      <div className="mx-auto aspect-video max-h-[78dvh] max-w-6xl bg-night">
        {UUID_RE.test(id) && (
          <ViewTransition name={`photo-${id}`} share="shot" default="none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={publicPhotoUrl(id, "thumb")} alt="" className="size-full object-contain" />
          </ViewTransition>
        )}
      </div>
    </div>
  );
}

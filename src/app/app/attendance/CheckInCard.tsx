"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { formatTime } from "@/lib/attendance";
import { checkIn, checkOut, type CheckState } from "./actions";

const initialCheckState: CheckState = { ok: false };

function CheckError({
  state,
  geoError,
}: {
  state: CheckState;
  geoError: string | null;
}) {
  const t = useTranslations("attendance");
  if (geoError) {
    return (
      <p role="alert" className="mt-2 text-sm text-danger">
        {t(`errors.${geoError}`)}
      </p>
    );
  }
  if (!state.error) return null;
  const message =
    state.error === "outsideRadius"
      ? t("errors.outsideRadius", {
          distance: state.distance ?? 0,
          radius: state.radius ?? 0,
        })
      : t(`errors.${state.error}`);
  return (
    <p role="alert" className="mt-2 text-sm text-danger">
      {message}
    </p>
  );
}

export default function CheckInCard({
  locale,
  timeZone,
  linked,
  openCheckedInAt,
  lastCheckedOutAt,
}: {
  locale: string;
  timeZone: string;
  linked: boolean;
  openCheckedInAt: string | null;
  lastCheckedOutAt: string | null;
}) {
  const t = useTranslations("attendance");
  const [inState, inAction, inPending] = useActionState(
    checkIn,
    initialCheckState,
  );
  const [outState, outAction, outPending] = useActionState(
    checkOut,
    initialCheckState,
  );
  const [geoError, setGeoError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  if (!linked) {
    return (
      <p className="rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-muted">
        {t("noRecord")}
      </p>
    );
  }

  const checkedIn = openCheckedInAt !== null;
  const state = checkedIn ? outState : inState;
  const action = checkedIn ? outAction : inAction;
  const pending = inPending || outPending || locating;

  function checkWithGps() {
    if (!("geolocation" in navigator)) {
      setGeoError("geoUnavailable");
      return;
    }
    setGeoError(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        const formData = new FormData();
        formData.set("method", "GPS");
        formData.set("lat", String(position.coords.latitude));
        formData.set("lng", String(position.coords.longitude));
        formData.set("accuracy", String(position.coords.accuracy));
        action(formData);
      },
      (error) => {
        setLocating(false);
        setGeoError(
          error.code === error.PERMISSION_DENIED
            ? "geoDenied"
            : error.code === error.TIMEOUT
              ? "geoTimeout"
              : "geoUnavailable",
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-surface px-4 py-4">
      {checkedIn ? (
        <p className="font-medium">
          {t("checkedInAt")}{" "}
          {formatTime(new Date(openCheckedInAt), locale, timeZone)}
        </p>
      ) : lastCheckedOutAt ? (
        <p className="font-medium">
          {t("checkedOutAt")}{" "}
          {formatTime(new Date(lastCheckedOutAt), locale, timeZone)}
        </p>
      ) : (
        <p className="font-medium">{t("notYet")}</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <form action={action}>
          <input type="hidden" name="method" value="WEB" />
          <button
            type="submit"
            disabled={pending}
            className="rounded-full bg-ergane-navy px-5 py-2.5 text-sm font-medium text-white hover:bg-ergane-navy/90 disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
          >
            {checkedIn ? t("checkOutWeb") : t("checkInWeb")}
          </button>
        </form>
        <button
          type="button"
          onClick={checkWithGps}
          disabled={pending}
          className="rounded-full border border-border px-5 py-2.5 text-sm font-medium hover:bg-surface-muted disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
        >
          {locating
            ? t("locating")
            : checkedIn
              ? t("checkOutGps")
              : t("checkInGps")}
        </button>
      </div>
      <CheckError state={state} geoError={geoError} />
    </div>
  );
}

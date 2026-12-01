"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { TIMEZONE_SUGGESTIONS } from "@/lib/settings";
import { parseMapsLink, isShortMapsLink } from "@/lib/maps-link";
import {
  type SettingsProfileFormValues,
} from "@/lib/settings-validation";
import {
  saveCompanyProfile,
  type SettingsProfileFormState,
} from "./actions";

function FieldError({ code }: { code: string | undefined }) {
  const t = useTranslations("settings");
  if (!code) return null;
  return (
    <p role="alert" className="text-sm text-danger">
      {t(`errors.${code}`)}
    </p>
  );
}

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 aria-invalid:border-danger";

export default function ProfileForm({
  initialValues,
}: {
  initialValues: SettingsProfileFormValues;
}) {
  const t = useTranslations("settings");
  const [state, formAction, isPending] = useActionState<
    SettingsProfileFormState,
    FormData
  >(saveCompanyProfile, { ok: false, errors: {}, values: initialValues });
  const [name, setName] = useState(initialValues.name);
  const [timezone, setTimezone] = useState(initialValues.timezone);
  const [prefix, setPrefix] = useState(initialValues.employeeCodePrefix);
  const [mapsLink, setMapsLink] = useState(initialValues.mapsLink);
  const [officeLat, setOfficeLat] = useState(initialValues.officeLat);
  const [officeLng, setOfficeLng] = useState(initialValues.officeLng);
  const [officeRadiusM, setOfficeRadiusM] = useState(
    initialValues.officeRadiusM,
  );
  // The fields follow the saved values after a save: the server
  // normalizes the prefix and consumes the Maps link, so the form
  // shows what was stored instead of what was typed.
  const [prevValues, setPrevValues] = useState(state.values);
  if (state.values !== prevValues) {
    setPrevValues(state.values);
    setName(state.values.name);
    setTimezone(state.values.timezone);
    setPrefix(state.values.employeeCodePrefix);
    setMapsLink(state.values.mapsLink);
    setOfficeLat(state.values.officeLat);
    setOfficeLng(state.values.officeLng);
    setOfficeRadiusM(state.values.officeRadiusM);
  }
  const values = state.values;
  const hasOffice = values.officeLat !== "" && values.officeLng !== "";
  const linkParsed = mapsLink.trim() ? parseMapsLink(mapsLink) : null;
  const linkIsShort = mapsLink.trim() ? isShortMapsLink(mapsLink) : false;
  function handleMapsLink(value: string) {
    setMapsLink(value);
    const parsed = parseMapsLink(value);
    if (parsed) {
      setOfficeLat(String(parsed.lat));
      setOfficeLng(String(parsed.lng));
    }
  }
  return (
    <form action={formAction} className="mt-6 flex max-w-xl flex-col gap-4">
      {state.ok && (
        <p role="status" className="text-sm text-muted">
          {t("saved")}
        </p>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="name">{t("companyName")}</label>
        <input
          id="name"
          name="name"
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={Boolean(state.errors.name)}
          className={inputClass}
        />
        <FieldError code={state.errors.name} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="timezone">{t("timezone")}</label>
        <input
          id="timezone"
          name="timezone"
          type="text"
          list="timezone-suggestions"
          value={timezone}
          onChange={(event) => setTimezone(event.target.value)}
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={Boolean(state.errors.timezone)}
          aria-describedby="timezone-hint"
          className={inputClass}
        />
        <datalist id="timezone-suggestions">
          {TIMEZONE_SUGGESTIONS.map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
        <p id="timezone-hint" className="text-sm text-muted">
          {t("timezoneHint")}
        </p>
        <FieldError code={state.errors.timezone} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="employeeCodePrefix">{t("employeeCodePrefix")}</label>
        <input
          id="employeeCodePrefix"
          name="employeeCodePrefix"
          type="text"
          value={prefix}
          onChange={(event) => setPrefix(event.target.value.toUpperCase())}
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={Boolean(state.errors.employeeCodePrefix)}
          aria-describedby="prefix-hint"
          className={inputClass}
        />
        <p id="prefix-hint" className="text-sm text-muted">
          {t("prefixHint")}
        </p>
        <FieldError code={state.errors.employeeCodePrefix} />
      </div>
      <fieldset className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4">
        <legend className="font-medium">{t("officeTitle")}</legend>
        <p className="text-sm text-muted">
          {hasOffice
            ? t("officeCurrent", {
                coords: `${values.officeLat}, ${values.officeLng}${
                  values.officeRadiusM
                    ? ` · ${values.officeRadiusM} m`
                    : ""
                }`,
              })
            : t("officeNotSet")}
        </p>
        <div className="flex flex-col gap-1">
          <label htmlFor="mapsLink">{t("mapsLink")}</label>
          <input
            id="mapsLink"
            name="mapsLink"
            type="text"
            value={mapsLink}
            onChange={(event) => handleMapsLink(event.target.value)}
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={Boolean(state.errors.mapsLink)}
            aria-describedby="maps-link-hint"
            className={inputClass}
          />
          <p id="maps-link-hint" className="text-sm text-muted">
            {t("mapsLinkHint")}
          </p>
          {linkParsed && (
            <p role="status" className="text-sm text-muted">
              {t("mapsLinkFound", {
                coords: `${linkParsed.lat}, ${linkParsed.lng}`,
              })}
            </p>
          )}
          {!linkParsed && linkIsShort && (
            <p className="text-sm text-muted">{t("mapsLinkShort")}</p>
          )}
          {!linkParsed && !linkIsShort && mapsLink.trim() !== "" && (
            <p className="text-sm text-muted">{t("mapsLinkNoCoords")}</p>
          )}
          <FieldError code={state.errors.mapsLink} />
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor="officeLat">{t("officeLat")}</label>
            <input
              id="officeLat"
              name="officeLat"
              type="text"
              inputMode="decimal"
              value={officeLat}
              onChange={(event) => setOfficeLat(event.target.value)}
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={Boolean(state.errors.officeLat)}
              className={inputClass}
            />
            <FieldError code={state.errors.officeLat} />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor="officeLng">{t("officeLng")}</label>
            <input
              id="officeLng"
              name="officeLng"
              type="text"
              inputMode="decimal"
              value={officeLng}
              onChange={(event) => setOfficeLng(event.target.value)}
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={Boolean(state.errors.officeLng)}
              className={inputClass}
            />
            <FieldError code={state.errors.officeLng} />
          </div>
          <div className="flex w-32 flex-col gap-1">
            <label htmlFor="officeRadiusM">{t("officeRadius")}</label>
            <input
              id="officeRadiusM"
              name="officeRadiusM"
              type="text"
              inputMode="numeric"
              value={officeRadiusM}
              onChange={(event) => setOfficeRadiusM(event.target.value)}
              aria-invalid={Boolean(state.errors.officeRadiusM)}
              className={inputClass}
            />
            <FieldError code={state.errors.officeRadiusM} />
          </div>
        </div>
        <p className="text-sm text-muted">{t("officeHint")}</p>
      </fieldset>
      {state.errors.form && <FieldError code={state.errors.form} />}
      <div>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-full bg-button-primary px-5 py-2.5 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover disabled:opacity-60 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
        >
          {isPending ? t("saving") : t("save")}
        </button>
      </div>
    </form>
  );
}

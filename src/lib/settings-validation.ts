// Pure validation for the company profile form. Errors are codes
// ("required", "invalid", ...); the form translates them, so this
// module stays free of any locale. The Maps link itself is not
// validated here: resolving a short link needs a fetch, so the
// action parses it after the shape check.
import {
  isValidEmployeeCodePrefix,
  isValidTimezone,
  normalizeEmployeeCodePrefix,
} from "./settings";

export type SettingsProfileFormValues = {
  name: string;
  timezone: string;
  employeeCodePrefix: string;
  mapsLink: string;
  officeLat: string;
  officeLng: string;
  officeRadiusM: string;
};

export type SettingsProfileFormErrors = Partial<
  Record<keyof SettingsProfileFormValues | "form", string>
>;

export const MAX_OFFICE_RADIUS_M = 100000;

function coordinateError(value: string): string | null {
  if (!value.trim()) return "required";
  const parsed = Number(value.trim());
  if (!Number.isFinite(parsed)) return "invalid";
  return null;
}

export function validateSettingsProfileForm(
  values: SettingsProfileFormValues,
): SettingsProfileFormErrors {
  const errors: SettingsProfileFormErrors = {};
  if (!values.name.trim()) errors.name = "required";
  if (values.timezone.trim() && !isValidTimezone(values.timezone)) {
    errors.timezone = "invalidTimezone";
  }
  if (!isValidEmployeeCodePrefix(values.employeeCodePrefix)) {
    errors.employeeCodePrefix = "invalidPrefix";
  }
  const link = values.mapsLink.trim();
  const lat = values.officeLat.trim();
  const lng = values.officeLng.trim();
  if (!link) {
    // No link: the coordinates are typed by hand, both or neither.
    // Both empty clears the stored office.
    if ((lat && !lng) || (!lat && lng)) {
      if (!lat) errors.officeLat = "required";
      if (!lng) errors.officeLng = "required";
    } else {
      const latError = lat ? coordinateError(lat) : null;
      if (latError) errors.officeLat = latError;
      else if (Number(lat) < -90 || Number(lat) > 90) {
        errors.officeLat = "invalid";
      }
      const lngError = lng ? coordinateError(lng) : null;
      if (lngError) errors.officeLng = lngError;
      else if (Number(lng) < -180 || Number(lng) > 180) {
        errors.officeLng = "invalid";
      }
    }
  }
  const radius = values.officeRadiusM.trim();
  if (radius) {
    if (!/^\d+$/.test(radius)) errors.officeRadiusM = "invalid";
    else if (
      Number(radius) <= 0 ||
      Number(radius) > MAX_OFFICE_RADIUS_M
    ) {
      errors.officeRadiusM = "invalid";
    }
  }
  return errors;
}

export function normalizedPrefix(values: SettingsProfileFormValues): string {
  return normalizeEmployeeCodePrefix(values.employeeCodePrefix);
}

/** Svaret fra en skjemahandling i admin: en feil eller en bekreftelse (ActionForm viser den). */
export interface FormState {
  error?: string;
  ok?: string;
}

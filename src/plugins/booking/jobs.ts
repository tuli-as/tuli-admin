import { runBookingJobs } from "./lib/jobs";
import { definePluginJobs } from "../define-jobs";

export default definePluginJobs({
  id: "booking",
  jobs: [
    // Five past every hour: expired holds give their time back, reminders go out the day before, and bookings
    // that are over are marked as attended (src/plugins/booking/lib/jobs.ts)
    { id: "booking", schedule: "5 * * * *", run: () => runBookingJobs(), log: "[booking] hourly jobs" },
  ],
});

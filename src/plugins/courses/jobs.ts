import { runCourseJobs } from "./lib/signup";
import { definePluginJobs } from "../define-jobs";

export default definePluginJobs({
  id: "courses",
  jobs: [
    // 25 past every hour: seats not paid for in time (held and offered) go to the next on the waitlist, and
    // reminders go out the day before (src/lib/courses, docs/kurs.md)
    { id: "kurs", schedule: "25 * * * *", run: () => runCourseJobs() },
  ],
});

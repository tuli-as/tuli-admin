import { sendNextBatch } from "@/lib/newsletter";
import { definePluginJobs } from "../define-jobs";

export default definePluginJobs({
  id: "newsletter",
  // The next batch of newsletters still pending, once a day
  daily: () => sendNextBatch(),
});

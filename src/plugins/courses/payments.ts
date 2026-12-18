import { definePluginPayments } from "../define-payments";

// A seat on a course, paid when signing up (src/plugins/courses/lib/signup.ts)
export default definePluginPayments({
  id: "courses",
  checkout: {
    course: {
      paid: async (session) => {
        const { markCoursePaid } = await import("./lib/signup");
        await markCoursePaid(session);
        return true;
      },
      failed: async (session) => {
        const { releaseCourseCheckout } = await import("./lib/signup");
        await releaseCourseCheckout(session);
      },
    },
  },
});
